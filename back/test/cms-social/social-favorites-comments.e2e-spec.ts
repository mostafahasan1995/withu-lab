import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';
import { Account, createLessor, createOrdinary } from './actors';

const PREFIX = 'E2E fav ';

describe('Favorites and comments (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let lessor: Account;
  let tenant: Account;
  let tenant2: Account;
  let unitA: string;
  let unitB: string;
  let experienceId: string;
  const server = () => app.getHttpServer();
  const asTenant = (a = tenant) => ({ ...a.headers, lang: 'en' });
  const add = (body: object, a = tenant) =>
    request(server())
      .post('/api/v1/ordinaries/favorite/add')
      .set(asTenant(a))
      .send(body);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    lessor = await createLessor(app);
    tenant = await createOrdinary(app, `${PREFIX}one`);
    tenant2 = await createOrdinary(app, `${PREFIX}two`);
    const property = await prisma.property.create({
      data: { name: `${PREFIX}prop`, userId: lessor.id },
    });
    const unit = (title: string) =>
      prisma.unit.create({
        data: {
          title,
          reservationType: 'auto',
          propertyId: property.id,
          price: { create: { price: 100 } },
        },
      });
    unitA = (await unit(`${PREFIX}A`)).id;
    unitB = (await unit(`${PREFIX}B`)).id;
    const category = await prisma.experiencesCategory.create({
      data: { name: `${PREFIX}cat` },
    });
    experienceId = (
      await prisma.excitingExperience.create({
        data: {
          title: `${PREFIX}exp`,
          mainPrice: 10,
          childPrice: 5,
          infantPrice: 0,
          cancelDescription: 'none',
          packagePrice: 'price',
          reservationType: 'auto',
          userId: lessor.id,
          experiencesCategoryId: category.id,
        },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.comment.deleteMany({
      where: { userOrdinaryId: { in: [tenant.id, tenant2.id] } },
    });
    await tenant.remove();
    await tenant2.remove();
    await lessor.remove();
    await prisma.experiencesCategory.deleteMany({
      where: { name: { startsWith: PREFIX } },
    });
    await app.close();
  });

  describe('favorites', () => {
    let listId: string;

    it('requires a tenant token', async () => {
      await request(server())
        .get('/api/v1/ordinaries/favorite/index')
        .expect(401);
      await request(server())
        .get('/api/v1/ordinaries/favorite/index')
        .set(lessor.headers)
        .expect(401);
    });

    it('validates the add request (400)', async () => {
      const res = await add({ group_name: 'x' }).expect(400);
      expect(res.body.message).toBe('The unit id field is required.');
      const unknown = await add({
        unit_id: '9d2e313c-0000-4000-8000-000000000000',
      }).expect(400);
      expect(unknown.body.message).toBe('The selected unit id is invalid.');
    });

    it('creates a list with a unit (201 "ok") and moves the unit between lists', async () => {
      const created = await add({ unit_id: unitA, group_name: 'Trips' }).expect(
        201,
      );
      expect(created.body.message).toBe('ok');
      expect(created.body.data).toMatchObject({
        group_name: 'Trips',
        status: false,
      });
      expect(created.body.data).not.toHaveProperty('created_at');
      listId = created.body.data.id as string;

      const second = await add({
        unit_id: unitA,
        group_name: 'Wishlist',
      }).expect(201);
      const unitLists = await prisma.unitFavorite.findMany({
        where: { unitId: unitA },
      });
      expect(unitLists.map((u) => u.favoriteId)).toEqual([second.body.data.id]);

      const back = await add({ unit_id: unitA, favorite_id: listId }).expect(
        201,
      );
      expect(back.body.data.id).toBe(listId);
      await add({ unit_id: unitB, favorite_id: listId }).expect(201);
      expect(
        await prisma.unitFavorite.count({ where: { favoriteId: listId } }),
      ).toBe(2);
    });

    it('does not let another tenant use the list (404)', async () => {
      const res = await add(
        { unit_id: unitA, favorite_id: listId },
        tenant2,
      ).expect(404);
      expect(res.body).toEqual({ success: false, message: 'not found data' });
      await request(server())
        .get(`/api/v1/ordinaries/favorite/show/${listId}`)
        .set(asTenant(tenant2))
        .expect(400);
    });

    it('lists the favorites with the newest unit and shows one with relations', async () => {
      const list = await request(server())
        .get('/api/v1/ordinaries/favorite/index')
        .set(asTenant())
        .expect(200);
      const trips = (
        list.body.data as {
          id: string;
          countUnit: number;
          latestUnit: { id: string; pivot: object; 'main-image': unknown };
        }[]
      ).find((f) => f.id === listId);
      expect(trips?.countUnit).toBe(2);
      expect(trips?.latestUnit.id).toBe(unitB);
      expect(trips?.latestUnit).toHaveProperty('main-image');
      expect(trips?.latestUnit.pivot).toHaveProperty('favorite_id', listId);

      const show = await request(server())
        .get(`/api/v1/ordinaries/favorite/show/${listId}`)
        .set(asTenant())
        .expect(200);
      expect(show.body.message).toBe('Data displayed successfully');
      expect(show.body.data.units).toHaveLength(2);
      expect(show.body.data.units[0]).toMatchObject({
        price: { price: '100' },
        price_last_week: [],
        images: [],
        active_offer: null,
      });
    });

    it('adds a note and renames the list (422 style on rename)', async () => {
      const note = await request(server())
        .post('/api/v1/ordinaries/favorite/addNote')
        .set(asTenant())
        .send({ unit_id: unitB, favorite_id: listId, note: 'sea view' })
        .expect(200);
      expect(note.body).toMatchObject({
        message: 'Data created successfully',
        data: { note: 'sea view' },
      });
      const missing = await request(server())
        .post('/api/v1/ordinaries/favorite/addNote')
        .set(asTenant())
        .send({ unit_id: unitB })
        .expect(400);
      expect(missing.body.message).toBe('The favorite id field is required.');

      const bad = await request(server())
        .post('/api/v1/ordinaries/favorite/updateFavorite')
        .set(asTenant())
        .send({ favorite_id: listId })
        .expect(422);
      expect(bad.body.errors).toEqual({
        group_name: ['The group name field is required.'],
      });
      const renamed = await request(server())
        .post('/api/v1/ordinaries/favorite/updateFavorite')
        .set(asTenant())
        .send({ favorite_id: listId, group_name: 'Summer' })
        .expect(200);
      expect(renamed.body.data.group_name).toBe('Summer');
    });

    it('removes a unit with the toggle form and deletes lists', async () => {
      const toggled = await add({ unit_id: unitB }).expect(201);
      expect(toggled.body.data.id).toBe(listId);
      expect(
        await prisma.unitFavorite.count({ where: { favoriteId: listId } }),
      ).toBe(1);
      await add({ unit_id: unitB }).expect(404);

      const recent = await prisma.favorite.create({
        data: {
          userOrdinaryId: tenant.id,
          groupName: 'recently viewed',
          status: true,
        },
      });
      await prisma.unitFavorite.create({
        data: { favoriteId: recent.id, unitId: unitB },
      });
      await request(server())
        .delete(`/api/v1/ordinaries/favorite/deleteUnit/${unitB}`)
        .set(asTenant())
        .expect(200);
      await request(server())
        .delete(`/api/v1/ordinaries/favorite/deleteUnit/${unitB}`)
        .set(asTenant())
        .expect(404);
      await request(server())
        .delete(`/api/v1/ordinaries/favorite/deleteFavorite/${recent.id}`)
        .set(asTenant())
        .expect(404);

      await request(server())
        .delete(`/api/v1/ordinaries/favorite/deleteFavorite/${listId}`)
        .set(asTenant())
        .expect(200);
      const gone = await request(server())
        .delete(`/api/v1/ordinaries/favorite/deleteFavorite/${listId}`)
        .set(asTenant())
        .expect(404);
      expect(gone.body.message).toBe('not found data');
    });
  });

  describe('comments', () => {
    it('validates and stores a unit comment (422 style, 201)', async () => {
      await request(server())
        .post('/api/v1/ordinaries/storeComment')
        .expect(401);
      const bad = await request(server())
        .post('/api/v1/ordinaries/storeComment')
        .set(asTenant())
        .send({})
        .expect(422);
      expect(bad.body.errors).toMatchObject({
        body: ['The body field is required.'],
        unit_id: ['The unit id field is required.'],
      });
      const res = await request(server())
        .post('/api/v1/ordinaries/storeComment')
        .set(asTenant())
        .send({ body: 'lovely', unit_id: unitA })
        .expect(201);
      expect(res.body.message).toBe('Data created successfully');
      expect(res.body.data).toMatchObject({ body: 'lovely' });
      expect(res.body.data).not.toHaveProperty('user_ordinary_id');
      expect(res.body.data).not.toHaveProperty('commentable_id');
    });

    it('comments on an experience and lists every comment', async () => {
      const bad = await request(server())
        .post('/api/v1/ordinaries/addCommentToExcitingExperience')
        .set(asTenant())
        .send({ body: 'hi' })
        .expect(400);
      expect(bad.body.message).toBe(
        'The exciting experience id field is required.',
      );
      const res = await request(server())
        .post('/api/v1/ordinaries/addCommentToExcitingExperience')
        .set(asTenant(tenant2))
        .send({ body: 'fun', exciting_experience_id: experienceId })
        .expect(201);
      expect(res.body.data).toBe(true);

      const all = await request(server())
        .get('/api/v1/ordinaries/getAllComments')
        .set(asTenant())
        .expect(200);
      expect(all.body.data).toEqual(
        expect.arrayContaining([
          {
            body: 'lovely',
            date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
            user_first_name: null,
          },
          {
            body: 'fun',
            date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
            user_first_name: null,
          },
        ]),
      );
    });
  });
});
