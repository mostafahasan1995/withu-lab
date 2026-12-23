import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { InMemoryJobQueue } from '../../src/infra/queue/in-memory-job-queue';
import { JOB_QUEUE } from '../../src/infra/queue/job-queue';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';
import {
  Account,
  createActor,
  createLessor,
  createOrdinary,
  TestActor,
} from './actors';

const PREFIX = 'E2E social ';
const scores = (n: number) => ({
  cleanliness: n,
  accuracy: n,
  check_in: n,
  communication: n,
  value: n,
});

describe('Reviews and complaints (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let queue: InMemoryJobQueue;
  let admin: TestActor;
  let lessor: Account;
  let other: Account;
  let tenant: Account;
  let tenant2: Account;
  let unitId: string;
  let reasonId: string;
  const server = () => app.getHttpServer();
  const asTenant = (a = tenant) => ({ ...a.headers, lang: 'en' });
  const asLessor = () => ({ ...lessor.headers, lang: 'en' });
  const asAdmin = () => ({ ...admin.headers, lang: 'en' });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    queue = app.get(JOB_QUEUE);
    admin = await createActor(app, 'admin');
    lessor = await createLessor(app);
    other = await createLessor(app);
    tenant = await createOrdinary(app, `${PREFIX}ahmad`);
    tenant2 = await createOrdinary(app, `${PREFIX}sara`);
    const unit = await prisma.unit.create({
      data: {
        title: `${PREFIX}unit`,
        reservationType: 'auto',
        ratingDetails: { overall_rating_1: 0, current_badge_code: 0 },
        property: { create: { name: `${PREFIX}prop`, userId: lessor.id } },
      },
    });
    unitId = unit.id;
    reasonId = (
      await prisma.reasonComplaint.create({ data: { name: `${PREFIX}reason` } })
    ).id;
  });

  afterAll(async () => {
    await prisma.reasonComplaint.deleteMany({
      where: { name: { startsWith: PREFIX } },
    });
    await tenant.remove();
    await tenant2.remove();
    await lessor.remove();
    await other.remove();
    await admin.remove();
    await app.close();
  });

  describe('unit reviews', () => {
    it('protects every route with the right actor', async () => {
      await request(server()).post('/api/v1/ordinaries/review/add').expect(401);
      await request(server())
        .get('/api/v1/ordinaries/review')
        .set(lessor.headers)
        .expect(401);
      await request(server())
        .get('/api/v1/business/my_reviews')
        .set(tenant.headers)
        .expect(401);
      await request(server()).get('/api/v1/unitReviews').expect(200);
    });

    it('answers 422 with errors for an invalid review', async () => {
      const res = await request(server())
        .post('/api/v1/ordinaries/review/add')
        .set(asTenant())
        .send({ unit_id: unitId, cleanliness: 9, accuracy: 'x' })
        .expect(422);
      expect(res.body.errors).toMatchObject({
        cleanliness: ['The cleanliness must be between 1 and 5.'],
        accuracy: ['The accuracy must be a number.'],
        check_in: ['The check in field is required.'],
      });
      const unknown = await request(server())
        .post('/api/v1/ordinaries/review/add')
        .set(asTenant())
        .send({ ...scores(5), unit_id: '9d2e313c-0000-4000-8000-000000000000' })
        .expect(422);
      expect(unknown.body.errors).toHaveProperty('unit_id');
    });

    it('adds a review, keeps the unit rating details and queues the translation', async () => {
      queue.jobs.length = 0;
      const res = await request(server())
        .post('/api/v1/ordinaries/review/add')
        .set(asTenant())
        .send({ unit_id: unitId, ...scores(4), cleanliness: 5, reason: 'nice' })
        .expect(201);
      expect(res.body.message).toBe('Data created successfully');
      expect(res.body.data).toMatchObject({
        rating: '4.2',
        reason: 'nice',
        unit_id: unitId,
      });
      expect(res.body.data).not.toHaveProperty('updated_at');
      expect(queue.jobs).toEqual([
        {
          queue: 'translation',
          name: 'content',
          data: { key: 'UnitReviews', id: res.body.data.id },
        },
      ]);

      const unit = await prisma.unit.findUniqueOrThrow({
        where: { id: unitId },
      });
      expect(unit.ratingDetails).toMatchObject({
        overall_rating_4: 1,
        total_reviewers: 1,
        current_overall_rating: 4.2,
        cleanliness: 5,
        current_badge_code: 0,
      });
    });

    it('replaces the tenant review instead of adding a second one', async () => {
      await request(server())
        .post('/api/v1/ordinaries/review/add')
        .set(asTenant())
        .send({ unit_id: unitId, ...scores(2) })
        .expect(201);
      const second = await request(server())
        .post('/api/v1/ordinaries/review/add')
        .set(asTenant(tenant2))
        .send({ unit_id: unitId, ...scores(5), reason: 'great' })
        .expect(201);
      expect(second.body.data.rating).toBe('5');

      expect(await prisma.unitReview.count({ where: { unitId } })).toBe(2);
      const unit = await prisma.unit.findUniqueOrThrow({
        where: { id: unitId },
      });
      expect(unit.ratingDetails).toMatchObject({
        overall_rating_2: 1,
        overall_rating_4: 0,
        overall_rating_5: 1,
        total_reviewers: 2,
        current_overall_rating: 3.5,
      });
    });

    it('lists the reviews for the public, the lessor and the tenant', async () => {
      const publicList = await request(server())
        .get('/api/v1/unitReviews')
        .query({ unit_id: unitId })
        .expect(200);
      expect(publicList.body.data.total).toBe(2);
      expect(publicList.body.data.data[0]).toHaveProperty(
        'user_ordinary.username',
      );
      const none = await request(server())
        .get('/api/v1/unitReviews')
        .expect(200);
      expect(none.body.data.total).toBe(0);

      const owner = await request(server())
        .get('/api/v1/business/review/unitWithFiltersAndSearch')
        .set(asLessor())
        .query({ search: 'sara' })
        .expect(200);
      expect(owner.body.data.total).toBe(1);
      expect(owner.body.data.data[0]).toMatchObject({
        reason: 'great',
        unit: { id: unitId, title: `${PREFIX}unit` },
        user_ordinary: { username: `${PREFIX}sara` },
      });
      expect(owner.body.data.data[0].unit.property_id).toEqual(
        expect.any(String),
      );
      // By readable number, and by unit (a unit of another owner gives nothing).
      const sara = owner.body.data.data[0] as { unique_id: string };
      const byNumber = await request(server())
        .get('/api/v1/business/review/unitWithFiltersAndSearch')
        .set(asLessor())
        .query({ search: sara.unique_id })
        .expect(200);
      expect(
        byNumber.body.data.data.map((row: { id: string }) => row.id),
      ).toContain(owner.body.data.data[0].id);
      const byUnit = await request(server())
        .get('/api/v1/business/review/unitWithFiltersAndSearch')
        .set(asLessor())
        .query({ unit_id: unitId })
        .expect(200);
      expect(byUnit.body.data.total).toBe(2);
      const otherUnit = await request(server())
        .get('/api/v1/business/review/unitWithFiltersAndSearch')
        .set(asLessor())
        .query({ unit_id: randomUUID() })
        .expect(200);
      expect(otherUnit.body.data.total).toBe(0);
      const byRating = await request(server())
        .get('/api/v1/business/review/unitWithFiltersAndSearch')
        .set(asLessor())
        .query({ rating: '2.0', asc: '1' })
        .expect(200);
      expect(byRating.body.data.total).toBe(1);
      const foreign = await request(server())
        .get('/api/v1/business/review/unitWithFiltersAndSearch')
        .set(other.headers)
        .expect(200);
      expect(foreign.body.data.total).toBe(0);

      const mine = await request(server())
        .get('/api/v1/ordinaries/review')
        .set(asTenant())
        .expect(200);
      expect(mine.body.data.total).toBe(1);
      expect(mine.body.data.data[0].unit.id).toBe(unitId);

      // The tenant's own list can be searched (unit title, text, number, rating).
      const mineByUnit = await request(server())
        .get('/api/v1/ordinaries/review')
        .set(asTenant())
        .query({ search: `${PREFIX}UNIT` })
        .expect(200);
      expect(mineByUnit.body.data.total).toBe(1);
      const mineNone = await request(server())
        .get('/api/v1/ordinaries/review')
        .set(asTenant())
        .query({ search: 'no such review text' })
        .expect(200);
      expect(mineNone.body.data.total).toBe(0);
      // Another tenant's review never shows, even when the search matches it.
      const others = await request(server())
        .get('/api/v1/ordinaries/review')
        .set(asTenant(tenant2))
        .query({ search: 'nice' })
        .expect(200);
      expect(
        others.body.data.data.every(
          (row: { user_ordinary_id: string }) =>
            row.user_ordinary_id === tenant2.id,
        ),
      ).toBe(true);
    });

    it('deletes only the own review and refreshes the unit rating', async () => {
      const review = await prisma.unitReview.findFirstOrThrow({
        where: { unitId, userOrdinaryId: tenant2.id },
      });
      const foreign = await request(server())
        .delete(`/api/v1/ordinaries/review/${review.id}`)
        .set(asTenant())
        .expect(404);
      expect(foreign.body).toEqual({
        success: false,
        message: 'not found data',
      });
      const res = await request(server())
        .delete(`/api/v1/ordinaries/review/${review.id}`)
        .set(asTenant(tenant2))
        .expect(200);
      expect(res.body.message).toBe('Data deleted successfully');
      const unit = await prisma.unit.findUniqueOrThrow({
        where: { id: unitId },
      });
      expect(unit.ratingDetails).toMatchObject({
        total_reviewers: 1,
        overall_rating_5: 0,
        current_overall_rating: 2,
      });
    });
  });

  describe('business reviews', () => {
    it('upserts one review per tenant and lessor and summarises them', async () => {
      const bad = await request(server())
        .post('/api/v1/ordinaries/business_review')
        .set(asTenant())
        .send({ user_id: lessor.id, rating: 7 })
        .expect(400);
      expect(bad.body.message).toBe(
        'The rating must be between 1 and 5. \n The reason field is required.',
      );

      await request(server())
        .post('/api/v1/ordinaries/business_review')
        .set(asTenant())
        .send({ user_id: lessor.id, rating: 3, reason: 'ok' })
        .expect(201);
      const again = await request(server())
        .post('/api/v1/ordinaries/business_review')
        .set(asTenant())
        .send({ user_id: lessor.id, rating: 5, reason: 'better' })
        .expect(201);
      expect(again.body.data).toMatchObject({ rating: '5', reason: 'better' });

      const mine = await request(server())
        .get('/api/v1/business/my_reviews')
        .set(asLessor())
        .expect(200);
      expect(mine.body.message).toBe('ok');
      expect(mine.body.data).toMatchObject({
        average_rating: 5,
        review_count: 1,
        reviews: [
          { rating: '5', UserOrdinary: { user_name: `${PREFIX}ahmad` } },
        ],
      });
      // The facility-reviews page needs the readable id and the date per row.
      const [first] = mine.body.data.reviews as Array<Record<string, unknown>>;
      expect(typeof first.unique_id).toBe('string');
      expect(typeof first.created_at).toBe('string');
    });
  });

  describe('complaints', () => {
    const body = () => ({
      unit_id: unitId,
      user_id: lessor.id,
      reason_complaint_id: reasonId,
      complaint: 'noisy',
    });

    it('files one complaint per tenant and unit', async () => {
      const bad = await request(server())
        .post('/api/v1/ordinaries/complaint/add')
        .set(asTenant())
        .send({})
        .expect(400);
      expect(bad.body.message).toContain('The unit id field is required.');
      const res = await request(server())
        .post('/api/v1/ordinaries/complaint/add')
        .set(asTenant())
        .send(body())
        .expect(201);
      expect(res.body.message).toBe('Data created successfully');
      expect(res.body.data).toMatchObject({
        complaint: 'noisy',
        user_id: lessor.id,
      });
      expect(res.body.data).not.toHaveProperty('created_at');

      const duplicate = await request(server())
        .post('/api/v1/ordinaries/complaint/add')
        .set(asTenant())
        .send(body())
        .expect(400);
      expect(duplicate.body).toEqual({
        success: false,
        message: 'cannot add new complaint for this unit',
      });
      await request(server())
        .post('/api/v1/ordinaries/complaint/add')
        .set({ ...tenant2.headers, lang: 'ar' })
        .send(body())
        .expect(201);
    });

    it('lists complaints for the lessor and the admin', async () => {
      const owner = await request(server())
        .get('/api/v1/business/complaint/FiltersAndSearch')
        .set(asLessor())
        .query({ complaint: 'nois', search: 'sara' })
        .expect(200);
      expect(owner.body.data.total).toBe(1);
      expect(owner.body.data.data[0]).toMatchObject({
        unit: { title: `${PREFIX}unit` },
        user_ordinary: { username: `${PREFIX}sara` },
      });
      const foreign = await request(server())
        .get('/api/v1/business/complaint/FiltersAndSearch')
        .set(other.headers)
        .expect(200);
      expect(foreign.body.data.total).toBe(0);
      const all = await request(server())
        .get('/api/v1/admin/ReasonComplaint/allComplaint')
        .set(asAdmin())
        .expect(200);
      expect(all.body.data.total).toBeGreaterThanOrEqual(2);
    });

    it('lets the admin delete a complaint', async () => {
      const complaint = await prisma.unitComplaint.findFirstOrThrow({
        where: { unitId, userOrdinaryId: tenant.id },
      });
      await request(server())
        .delete(`/api/v1/admin/PropertySection/complaint/${complaint.id}`)
        .set(asAdmin())
        .expect(200);
      const again = await request(server())
        .delete(`/api/v1/admin/PropertySection/complaint/${complaint.id}`)
        .set(asAdmin())
        .expect(404);
      expect(again.body.message).toBe('not found data');
      await request(server())
        .post('/api/v1/ordinaries/complaint/add')
        .set(asTenant())
        .send(body())
        .expect(201);
    });

    it('manages the complaint reasons', async () => {
      const created = await request(server())
        .post('/api/v1/admin/ReasonComplaint/add')
        .set(asAdmin())
        .send({ name: `${PREFIX}new reason` })
        .expect(201);
      const id = created.body.data.id as string;
      const updated = await request(server())
        .post(`/api/v1/admin/ReasonComplaint/update/${id}`)
        .set(asAdmin())
        .send({ name: `${PREFIX}renamed` })
        .expect(200);
      expect(updated.body.data.name).toBe(`${PREFIX}renamed`);
      const list = await request(server())
        .get('/api/v1/ordinaries/ReasonComplaint')
        .set(asTenant())
        .expect(200);
      expect(list.body.data.map((r: { id: string }) => r.id)).toContain(id);
      const adminList = await request(server())
        .get('/api/v1/admin/ReasonComplaint')
        .set(asAdmin())
        .expect(200);
      expect(adminList.body.data[0]).not.toHaveProperty('created_at');
      const noName = await request(server())
        .post('/api/v1/admin/ReasonComplaint/add')
        .set(asAdmin())
        .send({})
        .expect(500);
      expect(noName.body.message).toBe('Some problem please try again');
      await request(server())
        .delete(`/api/v1/admin/ReasonComplaint/${id}`)
        .set(asAdmin())
        .expect(200);
      await request(server())
        .delete(`/api/v1/admin/ReasonComplaint/${id}`)
        .set(asAdmin())
        .expect(404);
    });
  });
});
