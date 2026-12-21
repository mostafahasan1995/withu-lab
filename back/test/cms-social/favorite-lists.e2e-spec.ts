import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';
import { Account, createLessor, createOrdinary } from './actors';

const PREFIX = 'E2E favlists ';
const UNKNOWN = '9d2e313c-0000-4000-8000-000000000000';

type List = {
  id: string;
  name: string;
  units_count: number;
  cover_image: string | null;
  has_unit?: boolean;
};

describe('Favourite lists, notes and recent views of the web (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let lessor: Account;
  let tenant: Account;
  let other: Account;
  // Its own account for the views: each account has 60 requests a minute.
  let viewer: Account;
  let propertyId: string;
  let units: string[]; // 22 listed units, «U01» .. «U22»
  let hidden: string; // listed at first, switched off later
  let waiting: string; // never listed (status wait)
  const server = () => app.getHttpServer();
  const as = (a: Account, lang: 'ar' | 'en' = 'en') => ({ ...a.headers, lang });
  const call = (
    method: 'get' | 'post' | 'put' | 'delete',
    path: string,
    a: Account = tenant,
    lang: 'ar' | 'en' = 'en',
  ) => request(server())[method](`/api/v1/ordinaries/${path}`).set(as(a, lang));
  const lists = async (a: Account = tenant, query = '') =>
    (await call('get', `favorite-lists${query}`, a).expect(200)).body
      .data as List[];

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    lessor = await createLessor(app);
    tenant = await createOrdinary(app, `${PREFIX}one`);
    other = await createOrdinary(app, `${PREFIX}two`);
    viewer = await createOrdinary(app, `${PREFIX}viewer`);
    propertyId = (
      await prisma.property.create({
        data: {
          name: `${PREFIX}prop`,
          userId: lessor.id,
          isComplete: true,
          location: { create: { city: 'الرياض', neighborhood: 'العليا' } },
        },
      })
    ).id;
    const unit = (title: string, extra: object = {}) =>
      prisma.unit.create({
        data: {
          title,
          propertyId,
          status: 'active',
          acceptByAdmin: 'accepted',
          isComplete: true,
          reservationType: 'auto',
          mainImage: `images/PropertySection/Unit/${title}.jpg`,
          price: { create: { price: 150, type: 'day' } },
          ...extra,
        },
      });
    units = [];
    for (let i = 1; i <= 22; i += 1) {
      units.push((await unit(`U${String(i).padStart(2, '0')}`)).id);
    }
    hidden = (await unit('Hidden')).id;
    waiting = (await unit('Waiting', { status: 'wait' })).id;
  });

  afterAll(async () => {
    await tenant.remove();
    await other.remove();
    await viewer.remove();
    await prisma.unit.deleteMany({ where: { propertyId } });
    await prisma.property.delete({ where: { id: propertyId } });
    await lessor.remove();
    await app.close();
  });

  it('needs a tenant token', async () => {
    await request(server())
      .get('/api/v1/ordinaries/favorite-lists')
      .expect(401);
    await request(server())
      .get('/api/v1/ordinaries/recent-views')
      .set(lessor.headers)
      .expect(401);
    await request(server())
      .get('/api/v1/ordinaries/favorite-units')
      .expect(401);
  });

  describe('lists', () => {
    let summer: List;
    let weekend: List;

    it('starts with no list', async () => {
      expect(await lists()).toEqual([]);
      const ids = await call('get', 'favorite-units').expect(200);
      expect(ids.body.data).toEqual({ unit_ids: [] });
    });

    it('checks the name: required, 50 characters at most (422, translated)', async () => {
      const empty = await call('post', 'favorite-lists').send({ name: '  ' });
      expect(empty.status).toBe(422);
      expect(empty.body.errors).toEqual({
        name: ['The name field is required.'],
      });
      const long = await call('post', 'favorite-lists', tenant, 'ar').send({
        name: 'ق'.repeat(51),
      });
      expect(long.status).toBe(422);
      expect(long.body.errors.name[0]).toContain('50');
      expect(long.body.errors.name[0]).toContain('الاسم');
    });

    it('creates a list, and with a unit puts the unit in it (201)', async () => {
      const created = await call('post', 'favorite-lists')
        .send({ name: ' رحلة الصيف ' })
        .expect(201);
      expect(created.body.message).toBe('Data created successfully');
      summer = created.body.data as List;
      expect(summer).toMatchObject({
        name: 'رحلة الصيف',
        units_count: 0,
        cover_image: null,
      });
      expect(summer).not.toHaveProperty('has_unit');

      const withUnit = await call('post', 'favorite-lists')
        .send({ name: 'عطلة نهاية الأسبوع', unit_id: units[0] })
        .expect(201);
      weekend = withUnit.body.data as List;
      expect(weekend).toMatchObject({
        units_count: 1,
        cover_image: 'images/PropertySection/Unit/U01.jpg',
      });
      expect(
        await prisma.unitFavorite.count({ where: { favoriteId: weekend.id } }),
      ).toBe(1);
    });

    it('refuses a name the tenant already uses, case ignored (422 ar / en)', async () => {
      const ar = await call('post', 'favorite-lists', tenant, 'ar').send({
        name: 'رحلة الصيف',
      });
      expect(ar.status).toBe(422);
      expect(ar.body.errors).toEqual({
        name: ['لديك قائمة بهذا الاسم. اختر اسمًا آخر.'],
      });
      await call('post', 'favorite-lists').send({ name: 'Family' }).expect(201);
      const en = await call('post', 'favorite-lists').send({ name: 'FAMILY' });
      expect(en.status).toBe(422);
      expect(en.body.message).toBe(
        'You already have a list with this name. Choose another name.',
      );
      // Another tenant may use the same name.
      await call('post', 'favorite-lists', other)
        .send({ name: 'رحلة الصيف' })
        .expect(201);
    });

    it('refuses a unit the public search does not list (422 unit_id)', async () => {
      for (const unitId of [waiting, UNKNOWN, 'not-an-id']) {
        const res = await call('post', 'favorite-lists').send({
          name: `Bad ${unitId}`,
          unit_id: unitId,
        });
        expect(res.status).toBe(422);
        expect(Object.keys(res.body.errors)).toEqual(['unit_id']);
      }
      const add = await call('post', `favorite-lists/${summer.id}/units`).send({
        unit_id: waiting,
      });
      expect(add.status).toBe(422);
    });

    it('puts one unit in several lists and says which lists hold it', async () => {
      const added = await call('post', `favorite-lists/${summer.id}/units`)
        .send({ unit_id: units[0] })
        .expect(201);
      expect(added.body.data).toMatchObject({ id: summer.id, units_count: 1 });
      // Again: no change.
      await call('post', `favorite-lists/${summer.id}/units`)
        .send({ unit_id: units[0] })
        .expect(201);
      await call('post', `favorite-lists/${summer.id}/units`)
        .send({ unit_id: units[1] })
        .expect(201);
      expect(
        await prisma.unitFavorite.count({ where: { unitId: units[0] } }),
      ).toBe(2);

      const all = await lists(tenant, `?unit_id=${units[0]}`);
      expect(all.map((l) => [l.name, l.units_count, l.has_unit])).toEqual([
        ['رحلة الصيف', 2, true],
        ['عطلة نهاية الأسبوع', 1, true],
        ['Family', 0, false],
      ]);
      // The newest unit of the list is its cover.
      expect(all[0]?.cover_image).toBe('images/PropertySection/Unit/U02.jpg');
      const ids = await call('get', 'favorite-units').expect(200);
      expect((ids.body.data.unit_ids as string[]).sort()).toEqual(
        [units[0], units[1]].sort(),
      );
    });

    it('answers a list with its units as stay cards, newest first, with their notes', async () => {
      await call('put', `favorite-lists/${summer.id}/units/${units[0]}`)
        .send({ note: '  قريب من البحر ' })
        .expect(200);
      const res = await call('get', `favorite-lists/${summer.id}`).expect(200);
      const data = res.body.data as List & { units: Record<string, unknown>[] };
      expect(data).toMatchObject({ name: 'رحلة الصيف', units_count: 2 });
      expect(data.units.map((u) => [u.title, u.note])).toEqual([
        ['U02', null],
        ['U01', 'قريب من البحر'],
      ]);
      // The same card data as the stays grid.
      expect(data.units[0]).toMatchObject({
        id: units[1],
        'main-image': 'images/PropertySection/Unit/U02.jpg',
        favorite_status: true,
        price: expect.objectContaining({ price: '150', type: 'day' }),
        discount_price: expect.objectContaining({ total: expect.anything() }),
        property: expect.objectContaining({
          location: expect.objectContaining({ city: 'الرياض' }),
        }),
      });
      expect(typeof data.units[0]?.added_at).toBe('string');
    });

    it('edits and clears a note (200 characters at most)', async () => {
      const path = `favorite-lists/${summer.id}/units/${units[0]}`;
      const edited = await call('put', path)
        .send({ note: 'إطلالة جميلة' })
        .expect(200);
      expect(edited.body.data).toEqual({
        list_id: summer.id,
        unit_id: units[0],
        note: 'إطلالة جميلة',
      });
      const long = await call('put', path, tenant, 'ar').send({
        note: 'ن'.repeat(201),
      });
      expect(long.status).toBe(422);
      expect(long.body.errors.note[0]).toContain('الملاحظة');
      await call('put', path).send({ note: '' }).expect(200);
      const row = await prisma.unitFavorite.findFirstOrThrow({
        where: { favoriteId: summer.id, unitId: units[0] },
      });
      expect(row.note).toBeNull();
      // A unit that is not in the list.
      await call('put', `favorite-lists/${summer.id}/units/${units[5]}`)
        .send({ note: 'x' })
        .expect(404);
    });

    it('hides a unit that is no longer listed but keeps it in the list', async () => {
      await call('post', `favorite-lists/${weekend.id}/units`)
        .send({ unit_id: hidden })
        .expect(201);
      expect((await lists()).find((l) => l.id === weekend.id)).toMatchObject({
        units_count: 2,
        cover_image: 'images/PropertySection/Unit/Hidden.jpg',
      });
      await prisma.unit.update({
        where: { id: hidden },
        data: { status: 'inactive' },
      });
      const after = await call('get', `favorite-lists/${weekend.id}`).expect(
        200,
      );
      expect(after.body.data.units_count).toBe(1);
      expect(
        (after.body.data.units as { id: string }[]).map((u) => u.id),
      ).toEqual([units[0]]);
      expect(after.body.data.cover_image).toBe(
        'images/PropertySection/Unit/U01.jpg',
      );
      expect(
        await prisma.unitFavorite.count({
          where: { favoriteId: weekend.id, unitId: hidden },
        }),
      ).toBe(1);
    });

    it('removes a unit from one list only', async () => {
      const res = await call(
        'delete',
        `favorite-lists/${weekend.id}/units/${units[0]}`,
      ).expect(200);
      expect(res.body.data).toMatchObject({ id: weekend.id, units_count: 0 });
      await call(
        'delete',
        `favorite-lists/${weekend.id}/units/${units[0]}`,
      ).expect(404);
      const all = await lists(tenant, `?unit_id=${units[0]}`);
      expect(all.map((l) => l.has_unit)).toEqual([true, false, false]);
    });

    it('renames a list (its own name again is fine; another list name is not)', async () => {
      await call('put', `favorite-lists/${summer.id}`)
        .send({ name: 'رحلة الصيف' })
        .expect(200);
      const taken = await call('put', `favorite-lists/${summer.id}`).send({
        name: 'family',
      });
      expect(taken.status).toBe(422);
      expect(Object.keys(taken.body.errors)).toEqual(['name']);
      const res = await call('put', `favorite-lists/${summer.id}`)
        .send({ name: 'رحلة الشتاء' })
        .expect(200);
      expect(res.body.data).toMatchObject({
        id: summer.id,
        name: 'رحلة الشتاء',
        units_count: 2,
      });
    });

    it("never shows or changes another tenant's list (404)", async () => {
      const theirs = (await lists(other))[0] as List;
      expect((await lists()).map((l) => l.id)).not.toContain(theirs.id);
      const attempts = [
        call('get', `favorite-lists/${theirs.id}`),
        call('put', `favorite-lists/${theirs.id}`).send({ name: 'x' }),
        call('delete', `favorite-lists/${theirs.id}`),
        call('post', `favorite-lists/${theirs.id}/units`).send({
          unit_id: units[2],
        }),
        call('put', `favorite-lists/${theirs.id}/units/${units[2]}`).send({
          note: 'x',
        }),
        call('delete', `favorite-lists/${theirs.id}/units/${units[2]}`),
        call('get', `favorite-lists/${summer.id}`, other),
        call('delete', `favorite-lists/${summer.id}`, other),
        call('get', 'favorite-lists/not-an-id'),
      ];
      for (const res of await Promise.all(attempts)) {
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ success: false, message: 'not found data' });
      }
      expect(await prisma.favorite.count({ where: { id: summer.id } })).toBe(1);
    });

    it('keeps the old routes of the apps working on the same lists', async () => {
      const old = await call('get', 'favorite/index').expect(200);
      expect(
        (old.body.data as { group_name: string; countUnit: number }[]).map(
          (l) => [l.group_name, l.countUnit],
        ),
      ).toEqual([
        ['رحلة الشتاء', 2],
        ['عطلة نهاية الأسبوع', 1],
        ['Family', 0],
      ]);
    });

    it('deletes a list with its rows, never the units', async () => {
      await call('delete', `favorite-lists/${summer.id}`).expect(200);
      expect(await prisma.favorite.count({ where: { id: summer.id } })).toBe(0);
      expect(
        await prisma.unitFavorite.count({ where: { favoriteId: summer.id } }),
      ).toBe(0);
      expect(
        await prisma.unit.count({
          where: { id: { in: [units[0] as string, units[1] as string] } },
        }),
      ).toBe(2);
      await call('delete', `favorite-lists/${summer.id}`).expect(404);
    });
  });

  describe('recent views', () => {
    const view = (unitId: string, a: Account = viewer) =>
      call('post', 'recent-views', a).send({ unit_id: unitId }).expect(201);
    const show = (unitId: string, a?: Account) => {
      const req = request(server())
        .get(`/api/v1/showUnitById/${unitId}`)
        .set('lang', 'en');
      return (a ? req.set(a.headers) : req).expect(200);
    };
    const recent = async (a: Account = viewer) =>
      (await call('get', 'recent-views', a).expect(200)).body.data as {
        id: string;
        title: string;
        viewed_at: string;
      }[];

    it('stores nothing for a guest or for showUnitById (link prefetches), and starts empty', async () => {
      await request(server())
        .post('/api/v1/ordinaries/recent-views')
        .send({ unit_id: units[0] })
        .expect(401);
      await show(units[0] as string);
      await show(units[0] as string, viewer);
      expect(await prisma.unitView.count({ where: { unitId: units[0] } })).toBe(
        0,
      );
      expect(await recent()).toEqual([]);
    });

    it('refuses an unknown unit (422 unit_id)', async () => {
      for (const unitId of [UNKNOWN, 'not-an-id']) {
        const res = await call('post', 'recent-views', viewer).send({
          unit_id: unitId,
        });
        expect(res.status).toBe(422);
        expect(Object.keys(res.body.errors)).toEqual(['unit_id']);
      }
    });

    it('lists the units the tenant opened, newest first, once each', async () => {
      const first = await view(units[0] as string);
      expect(first.body.data).toEqual({
        unit_id: units[0],
        viewed_at: expect.any(String),
      });
      await view(units[1] as string);
      await view(units[2] as string);
      await view(units[0] as string);
      const rows = await recent();
      expect(rows.map((r) => r.title)).toEqual(['U01', 'U03', 'U02']);
      // The same card data as the stays grid.
      expect(rows[0]).toMatchObject({
        id: units[0],
        'main-image': 'images/PropertySection/Unit/U01.jpg',
        favorite_status: false,
        price: expect.objectContaining({ price: '150', type: 'day' }),
      });
      expect(rows[0]?.viewed_at >= (rows[1]?.viewed_at ?? '')).toBe(true);
      // Only the tenant's own views.
      expect(await recent(other)).toEqual([]);
      expect(
        await prisma.unitView.count({ where: { userOrdinaryId: viewer.id } }),
      ).toBe(3);
    });

    it('keeps the newest 20 units: the 21st drops the oldest', async () => {
      for (const unitId of units.slice(3, 20)) {
        await view(unitId);
      }
      // 20 now: U01..U20, the oldest is U02.
      expect(
        await prisma.unitView.count({ where: { userOrdinaryId: viewer.id } }),
      ).toBe(20);
      await view(units[20] as string);
      const rows = await recent();
      expect(rows).toHaveLength(20);
      expect(rows[0]?.title).toBe('U21');
      expect(rows.map((r) => r.title)).not.toContain('U02');
      expect(rows.at(-1)?.title).toBe('U03');
      expect(
        await prisma.unitView.count({ where: { userOrdinaryId: viewer.id } }),
      ).toBe(20);
    });

    it('hides a unit that is no longer listed', async () => {
      await prisma.unit.update({
        where: { id: units[20] },
        data: { status: 'inactive' },
      });
      const rows = await recent();
      expect(rows).toHaveLength(19);
      expect(rows[0]?.title).toBe('U20');
      expect(
        await prisma.unitView.count({ where: { unitId: units[20] } }),
      ).toBe(1);
      await prisma.unit.update({
        where: { id: units[20] },
        data: { status: 'active' },
      });
    });
  });
});
