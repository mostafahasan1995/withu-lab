import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { InMemoryJobQueue } from '../../src/infra/queue/in-memory-job-queue';
import { JOB_QUEUE } from '../../src/infra/queue/job-queue';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';
import { Account, createLessor, createOrdinary } from './actors';

const PREFIX = 'E2E stay review ';
const HOUR = 3_600_000;
const route = (id: string) => `/api/v1/ordinaries/reservation/${id}/review`;

/** The design's example: 4, 2, 1, 4, 3 -> 2.8; the host 4 stars with a reason. */
const REVIEW = {
  cleanliness: 4,
  accuracy: 2,
  check_in: 1,
  communication: 4,
  value: 3,
  reason: 'Clean and quiet',
  host_rating: 4,
  host_reason: 'Answered fast',
};

/**
 * «قيّم إقامتك» (`POST ordinaries/reservation/:id/review`): one review per finished booking, the
 * unit review linked to its booking and the host review replaced per guest and host, in one
 * transaction; the guest's booking answers say `reviewed` / `can_review`.
 */
describe('Stay reviews (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let queue: InMemoryJobQueue;
  let host: Account;
  let host2: Account;
  let guest: Account;
  let other: Account;
  let unitId: string;
  let unit2Id: string;
  let propertyId: string;
  const server = () => app.getHttpServer();
  const as = (a: Account, lang: 'en' | 'ar' = 'en') => ({
    ...a.headers,
    lang,
  });

  /** A booking of `unit` by `tenant`, with its check-out `endsIn` hours from now. */
  async function booking(
    tenant: Account,
    unit: string,
    endsIn: number,
    status: 'accept' | 'pending' | 'payment_pending' | 'cancel' = 'accept',
    lessor = host,
  ) {
    const to = new Date(Date.now() + endsIn * HOUR);
    const from = new Date(to.getTime() - 48 * HOUR);
    const row = await prisma.reservation.create({
      data: {
        userId: lessor.id,
        userOrdinaryId: tenant.id,
        propertyId,
        status,
        rentType: 'day',
        reservationSource: 'with_u',
        numDays: 2,
        finalPrice: 200,
        from,
        to,
        reservedUnits: { create: { unitId: unit, from, to } },
      },
    });
    return row.id;
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    queue = app.get(JOB_QUEUE);
    host = await createLessor(app);
    host2 = await createLessor(app);
    guest = await createOrdinary(app, `${PREFIX}guest`);
    other = await createOrdinary(app, `${PREFIX}other`);
    const property = await prisma.property.create({
      data: { name: `${PREFIX}prop`, userId: host.id },
    });
    propertyId = property.id;
    const unit = (title: string) =>
      prisma.unit.create({
        data: {
          title: `${PREFIX}${title}`,
          reservationType: 'auto',
          ratingDetails: { current_badge_code: 0 },
          propertyId,
        },
      });
    unitId = (await unit('flat')).id;
    unit2Id = (await unit('studio')).id;
  });

  afterAll(async () => {
    await guest.remove();
    await other.remove();
    await host.remove();
    await host2.remove();
    await app.close();
  });

  it('is for signed-in guests only', async () => {
    const id = await booking(guest, unitId, -2);
    await request(server()).post(route(id)).send(REVIEW).expect(401);
    await request(server())
      .post(route(id))
      .set(host.headers)
      .send(REVIEW)
      .expect(401);
  });

  it('answers 404 for an unknown, malformed or another guest’s booking', async () => {
    const theirs = await booking(other, unitId, -2);
    for (const id of [
      theirs,
      'not-a-uuid',
      '9d2e313c-0000-4000-8000-000000000000',
    ]) {
      const res = await request(server())
        .post(route(id))
        .set(as(guest))
        .send(REVIEW)
        .expect(404);
      expect(res.body).toEqual({ success: false, message: 'not found data' });
    }
    expect(
      await prisma.unitReview.count({ where: { reservationId: theirs } }),
    ).toBe(0);
  });

  it('answers 422 (translated) while the booking is not finished', async () => {
    const upcoming = await booking(guest, unitId, 24);
    const pending = await booking(guest, unitId, -2, 'pending');
    const cancelled = await booking(guest, unitId, -2, 'cancel');
    for (const id of [upcoming, pending, cancelled]) {
      const res = await request(server())
        .post(route(id))
        .set(as(guest))
        .send(REVIEW)
        .expect(422);
      expect(res.body.message).toBe('You can rate your stay after it ends.');
    }
    const ar = await request(server())
      .post(route(upcoming))
      .set(as(guest, 'ar'))
      .send(REVIEW)
      .expect(422);
    expect(ar.body.message).toBe('يمكنك تقييم إقامتك بعد انتهائها.');
    expect(await prisma.unitReview.count({ where: { unitId } })).toBe(0);
  });

  it('requires the five scores (whole stars 1-5), the host rating and its reason', async () => {
    const id = await booking(guest, unitId, -2);
    const res = await request(server())
      .post(route(id))
      .set(as(guest))
      .send({ cleanliness: 6, accuracy: 2.5, host_reason: '   ' })
      .expect(422);
    expect(res.body.errors).toMatchObject({
      cleanliness: ['The cleanliness must be between 1 and 5.'],
      accuracy: ['The accuracy must be an integer.'],
      check_in: ['The check in field is required.'],
      communication: ['The communication field is required.'],
      value: ['The value field is required.'],
      host_rating: ['The host rating field is required.'],
      host_reason: ['The host reason field is required.'],
    });
    expect(res.body.errors).not.toHaveProperty('reason');
    const ar = await request(server())
      .post(route(id))
      .set(as(guest, 'ar'))
      .send({ ...REVIEW, host_rating: undefined, host_reason: '' })
      .expect(422);
    expect(ar.body.errors).toEqual({
      host_rating: ['تقييم المضيف مطلوب.'],
      host_reason: ['سبب التقييم مطلوب.'],
    });
  });

  it('saves the unit review (linked to the booking) and the host review together', async () => {
    const id = await booking(guest, unitId, -2);
    const before = await request(server())
      .get(`/api/v1/ordinaries/reservation/${id}`)
      .set(as(guest))
      .expect(200);
    expect(before.body.data).toMatchObject({
      reviewed: false,
      can_review: true,
    });

    queue.jobs.length = 0;
    const res = await request(server())
      .post(route(id))
      .set(as(guest))
      .send(REVIEW)
      .expect(201);
    expect(res.body.message).toBe('Data created successfully');
    expect(res.body.data.unit_review).toMatchObject({
      unit_id: unitId,
      user_ordinary_id: guest.id,
      reservation_id: id,
      rating: '2.8',
      cleanliness: '4',
      accuracy: '2',
      check_in: '1',
      communication: '4',
      value: '3',
      reason: 'Clean and quiet',
    });
    expect(res.body.data.business_review).toMatchObject({
      user_id: host.id,
      user_ordinary_id: guest.id,
      rating: '4',
      reason: 'Answered fast',
    });
    expect(queue.jobs).toEqual([
      {
        queue: 'translation',
        name: 'content',
        data: { key: 'UnitReviews', id: res.body.data.unit_review.id },
      },
    ]);

    const saved = await prisma.unitReview.findUniqueOrThrow({
      where: { reservationId: id },
    });
    expect(saved.rating.toString()).toBe('2.8');
    const unit = await prisma.unit.findUniqueOrThrow({ where: { id: unitId } });
    expect(unit.ratingDetails).toMatchObject({
      overall_rating_3: 1,
      total_reviewers: 1,
      current_overall_rating: 2.8,
      check_in: 1,
      current_badge_code: 0,
    });
    const hostReviews = await prisma.businessReview.findMany({
      where: { userId: host.id, userOrdinaryId: guest.id },
    });
    expect(hostReviews).toHaveLength(1);
    expect(hostReviews[0]).toMatchObject({ reason: 'Answered fast' });

    const after = await request(server())
      .get(`/api/v1/ordinaries/reservation/${id}`)
      .set(as(guest))
      .expect(200);
    expect(after.body.data).toMatchObject({
      reviewed: true,
      can_review: false,
    });
    const list = await request(server())
      .get('/api/v1/ordinaries/reservation?per_page=50')
      .set(as(guest))
      .expect(200);
    const row = (list.body.data.data as Record<string, unknown>[]).find(
      (r) => r.id === id,
    );
    expect(row).toMatchObject({ reviewed: true, can_review: false });
    expect(row).not.toHaveProperty('unit_review');
  });

  it('answers 409 (translated) for a second review of the same booking', async () => {
    const id = await booking(guest, unitId, -3);
    await request(server())
      .post(route(id))
      .set(as(guest))
      .send(REVIEW)
      .expect(201);
    const again = await request(server())
      .post(route(id))
      .set(as(guest))
      .send({ ...REVIEW, cleanliness: 5 })
      .expect(409);
    expect(again.body).toEqual({
      success: false,
      message: 'This booking has already been reviewed.',
    });
    const ar = await request(server())
      .post(route(id))
      .set(as(guest, 'ar'))
      .send(REVIEW)
      .expect(409);
    expect(ar.body.message).toBe('تم تقييم هذا الحجز من قبل.');
    expect(
      await prisma.unitReview.count({ where: { reservationId: id } }),
    ).toBe(1);
  });

  it('keeps one review when the same booking is sent twice at once', async () => {
    const id = await booking(guest, unit2Id, -4);
    const answers = await Promise.all(
      [1, 2].map(() =>
        request(server()).post(route(id)).set(as(guest)).send(REVIEW),
      ),
    );
    expect(answers.map((a) => a.status).sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);
    expect(
      await prisma.unitReview.count({ where: { reservationId: id } }),
    ).toBe(1);
  });

  it('replaces the guest’s review of the same host from a second booking', async () => {
    const first = await booking(guest, unit2Id, -30);
    const second = await booking(guest, unit2Id, -1);
    await request(server())
      .post(route(first))
      .set(as(guest))
      .send({ ...REVIEW, host_rating: 2, host_reason: 'Slow' })
      .expect(201);
    await request(server())
      .post(route(second))
      .set(as(guest))
      .send({ ...REVIEW, host_rating: 5, host_reason: 'Much better' })
      .expect(201);
    const hostReviews = await prisma.businessReview.findMany({
      where: { userId: host.id, userOrdinaryId: guest.id },
    });
    expect(hostReviews).toHaveLength(1);
    expect(hostReviews[0].rating.toString()).toBe('5');
    expect(hostReviews[0].reason).toBe('Much better');
    // Each booking keeps its own unit review.
    expect(
      await prisma.unitReview.count({
        where: { reservationId: { in: [first, second] } },
      }),
    ).toBe(2);
  });

  it('a booking of another host adds that host’s review', async () => {
    const id = await booking(guest, unitId, -5, 'accept', host2);
    await request(server())
      .post(route(id))
      .set(as(guest))
      .send({ ...REVIEW, host_rating: 3, host_reason: 'OK' })
      .expect(201);
    expect(
      await prisma.businessReview.count({
        where: { userOrdinaryId: guest.id },
      }),
    ).toBe(2);
    const mine = await request(server())
      .get('/api/v1/business/my_reviews')
      .set({ ...host2.headers, lang: 'en' })
      .expect(200);
    expect(mine.body.data).toMatchObject({
      review_count: 1,
      average_rating: 3,
    });
  });

  it('flags only the finished, unreviewed bookings; the lessor list is unchanged', async () => {
    const finished = await booking(other, unitId, -1);
    const upcoming = await booking(other, unitId, 48);
    const waiting = await booking(other, unitId, -1, 'payment_pending');
    const list = await request(server())
      .get('/api/v1/ordinaries/reservation?per_page=50')
      .set(as(other))
      .expect(200);
    const flags = new Map(
      (list.body.data.data as Record<string, unknown>[]).map((r) => [
        r.id,
        [r.reviewed, r.can_review],
      ]),
    );
    expect(flags.get(finished)).toEqual([false, true]);
    expect(flags.get(upcoming)).toEqual([false, false]);
    expect(flags.get(waiting)).toEqual([false, false]);

    const lessorList = await request(server())
      .get('/api/v1/business/reservation?per_page=50')
      .set({ ...host.headers, lang: 'en' })
      .expect(200);
    const lessorRow = (
      lessorList.body.data.data as Record<string, unknown>[]
    )[0];
    expect(lessorRow).not.toHaveProperty('can_review');
    expect(lessorRow).not.toHaveProperty('reviewed');
  });

  it('keeps the old review routes working (no booking link)', async () => {
    const res = await request(server())
      .post('/api/v1/ordinaries/review/add')
      .set(as(other))
      .send({
        unit_id: unit2Id,
        cleanliness: 5,
        accuracy: 5,
        check_in: 5,
        communication: 5,
        value: 5,
      })
      .expect(201);
    expect(res.body.data).toMatchObject({ reservation_id: null, rating: '5' });
  });
});
