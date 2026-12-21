import request from 'supertest';
import {
  businessIdOf,
  CatalogApp,
  createActor,
  createFixture,
  removeBusiness,
  startCatalogApp,
  TestActor,
} from './catalog-test-app';

type Fixture = Awaited<ReturnType<typeof createFixture>>;

describe('Properties, prices and blocked dates (e2e)', () => {
  let ctx: CatalogApp;
  let fx: Fixture;
  let admin: TestActor;
  let owner: TestActor;
  let stranger: TestActor;
  let ownerId: string;
  let strangerId: string;
  let OWNER: Record<string, string>;
  let STRANGER: Record<string, string>;
  let ADMIN: Record<string, string>;
  let propertyId: string;
  let unitId: string;
  let draftId: string;
  const server = () => ctx.app.getHttpServer();
  const api = (path: string) => `/api/v1/${path}`;

  beforeAll(async () => {
    ctx = await startCatalogApp();
    fx = await createFixture(ctx.prisma);
    admin = await createActor(ctx.app, 'admin');
    owner = await createActor(ctx.app, 'business');
    stranger = await createActor(ctx.app, 'business');
    ownerId = await businessIdOf(ctx.prisma, owner.headers);
    strangerId = await businessIdOf(ctx.prisma, stranger.headers);
    OWNER = { ...owner.headers, lang: 'en' };
    STRANGER = { ...stranger.headers, lang: 'en' };
    ADMIN = { ...admin.headers, lang: 'en' };

    const property = await ctx.prisma.property.create({
      data: {
        userId: ownerId,
        name: `E2E prop ${fx.tag}`,
        isComplete: true,
        location: { create: { lat: '24.7', lng: '46.7', city: 'Riyadh' } },
      },
    });
    propertyId = property.id;
    unitId = (
      await ctx.prisma.unit.create({
        data: {
          propertyId,
          title: 'E2E priced unit',
          status: 'active',
          // The public property list shows only units an admin accepted.
          acceptByAdmin: 'accepted',
          isComplete: true,
          reservationType: 'auto',
          deposit: 20,
          price: { create: { price: 100, type: 'day' } },
          longTimePrices: {
            create: { longPriceId: fx.longPriceId, price: 10 },
          },
        },
      })
    ).id;
    draftId = (
      await ctx.prisma.unit.create({
        data: { propertyId, title: 'E2E draft', reservationType: 'auto' },
      })
    ).id;
  });

  afterAll(async () => {
    await ctx.prisma.reservation.deleteMany({ where: { userId: ownerId } });
    await removeBusiness(ctx.prisma, ownerId);
    await removeBusiness(ctx.prisma, strangerId);
    await admin.remove();
    await fx.remove();
    await ctx.close();
  });

  describe('property lists', () => {
    it("lists a business user's complete properties publicly, with complete units only", async () => {
      const res = await request(server())
        .get(api(`property/${ownerId}`))
        .expect(200);
      expect(res.body.message).toBe('ok');
      const [property] = res.body.data.data as Record<string, unknown>[];
      expect(property).toMatchObject({
        id: propertyId,
        is_complete: 1,
        user_id: ownerId,
        location: { city: 'Riyadh' },
      });
      const units = property.units as Record<string, unknown>[];
      expect(units.map((u) => u.id)).toEqual([unitId]);
      expect(units[0]).toMatchObject({
        price: { price: '100' },
        long_time_prices: [
          {
            name: fx.name,
            price: { long_price_id: fx.longPriceId, price: 10 },
          },
        ],
        images: [],
        features: [],
      });
      expect(units[0]).toHaveProperty('discount_price.total', 117.3);

      const none = await request(server()).get(api('property')).expect(200);
      expect(none.body.data.data).toEqual([]);
      const byName = await request(server())
        .get(api(`property/${ownerId}`))
        .query({ search: 'nothing like this' })
        .expect(200);
      expect(byName.body.data.total).toBe(0);
      const byStatus = await request(server())
        .get(api(`property/${ownerId}`))
        .query({ status: 'inactive' })
        .expect(200);
      expect(byStatus.body.data.data[0].units).toEqual([]);
      await request(server()).get(api('business/property')).expect(401);
      const mine = await request(server())
        .get(api('business/property'))
        .set(OWNER)
        .expect(200);
      expect(mine.body.data.data).toHaveLength(1);
    });

    it('shows a property to its owner only', async () => {
      const show = await request(server())
        .get(api(`business/property/show/${propertyId}`))
        .set(OWNER)
        .expect(200);
      expect(show.body.data.units).toHaveLength(2);
      await request(server())
        .get(api(`business/property/show/${propertyId}`))
        .set(STRANGER)
        .expect(404);

      const all = await request(server())
        .get(api('business/property/getAllPropertyDataUnits'))
        .set(OWNER)
        .expect(200);
      expect(all.body.data[0].units.map((u: { id: string }) => u.id)).toEqual([
        unitId,
      ]);
      await request(server())
        .get(api(`admin/property/getAllPropertyDataUnits/${ownerId}`))
        .set(ADMIN)
        .expect(200);
      await request(server())
        .get(api('admin/property/getAllPropertyDataUnits'))
        .set(ADMIN)
        .expect(404);
      await request(server())
        .get(
          api(
            'admin/property/getAllPropertyDataUnits/9d2e313c-0000-4000-8000-000000000000',
          ),
        )
        .set(ADMIN)
        .expect(404);
    });

    it('lets the admin list with the old filters', async () => {
      const exact = await request(server())
        .get(api('admin/property'))
        .query({ name: `E2E prop ${fx.tag}` })
        .set(ADMIN)
        .expect(200);
      expect(exact.body.data.total).toBe(1);
      expect(exact.body.data.data[0].user.id).toBe(ownerId);
      expect(exact.body.data.data[0].units).toHaveLength(2);
      const partial = await request(server())
        .get(api('admin/property'))
        .query({ name: 'E2E prop' })
        .set(ADMIN)
        .expect(200);
      expect(partial.body.data.total).toBe(0); // `name` is an exact match
      const status = await request(server())
        .get(api('admin/property'))
        .query({ name: `E2E prop ${fx.tag}`, status: 'wait' })
        .set(ADMIN)
        .expect(200);
      expect(status.body.data.total).toBe(0); // the only complete unit is active
      await request(server()).get(api('admin/property')).set(OWNER).expect(401);
    });
  });

  describe('property updates and delete', () => {
    it('updates the property and its location, and tells the owner when an admin does it', async () => {
      ctx.queue.jobs.length = 0;
      const res = await request(server())
        .put(api(`business/property/update/${propertyId}`))
        .set(OWNER)
        .send({
          nameProperty: 'E2E renamed',
          location: { city: 'Jeddah', street: 'Main' },
        })
        .expect(200);
      expect(res.body.data.property.name).toBe('E2E renamed');
      expect(res.body.data.location).toMatchObject({
        city: 'Jeddah',
        street: 'Main',
        lat: '24.7',
      });
      expect(ctx.queue.jobs.map((j) => j.data)).toEqual(
        expect.arrayContaining([
          { key: 'Properties', id: propertyId },
          { key: 'PropertyLocations', id: res.body.data.location.id },
        ]),
      );
      await request(server())
        .put(api(`business/property/update/${propertyId}`))
        .set(STRANGER)
        .send({})
        .expect(404);

      await request(server())
        .put(api(`admin/property/update/${propertyId}`))
        .set(ADMIN)
        .send({ descriptionProperty: 'Edited by admin' })
        .expect(200);
      const notes = await ctx.prisma.notification.findMany({
        where: { userId: ownerId },
      });
      expect(notes).toHaveLength(1);
      expect(notes[0].data).toMatchObject({
        type: 'Property',
        target_id: propertyId,
        data: { title: 'تعديل عقار' },
      });

      const unknown = await request(server())
        .put(api('admin/property/update/9d2e313c-0000-4000-8000-000000000000'))
        .set(ADMIN)
        .send({})
        .expect(500);
      expect(unknown.body.message).toBe('Some problem please try again');
    });

    it('removes the units and what hangs under them when a property is deleted', async () => {
      await ctx.prisma.deal.create({ data: { unitId, userId: ownerId } });
      const reservation = await ctx.prisma.reservation.create({
        data: { userId: ownerId, reservedUnits: { create: { unitId } } },
      });
      await ctx.prisma.image.create({
        data: {
          url: 'images/PropertySection/Unit/x.webp',
          imageableId: unitId,
          imageableType: 'App\\Models\\PropertySection\\Unit\\Unit',
        },
      });

      await request(server())
        .delete(api(`business/property/${propertyId}`))
        .set(STRANGER)
        .expect(404);
      const res = await request(server())
        .delete(api(`business/property/${propertyId}`))
        .set(OWNER)
        .expect(200);
      expect(res.body.message).toBe('Data deleted successfully');
      expect(res.body.data.deleted_at).not.toBeNull();

      expect(
        (await ctx.prisma.unit.findUniqueOrThrow({ where: { id: unitId } }))
          .deletedAt,
      ).not.toBeNull();
      expect(
        (await ctx.prisma.unit.findUniqueOrThrow({ where: { id: draftId } }))
          .deletedAt,
      ).not.toBeNull();
      expect(
        (await ctx.prisma.deal.findFirstOrThrow({ where: { unitId } }))
          .deletedAt,
      ).not.toBeNull();
      expect(
        (
          await ctx.prisma.reservation.findUniqueOrThrow({
            where: { id: reservation.id },
          })
        ).deletedAt,
      ).not.toBeNull();
      expect(
        await ctx.prisma.image.count({ where: { imageableId: unitId } }),
      ).toBe(0);
      await request(server())
        .delete(api(`admin/property/${propertyId}`))
        .set(ADMIN)
        .expect(404);
    });
  });

  describe('unit prices', () => {
    let priced: string;

    beforeAll(async () => {
      const property = await ctx.prisma.property.create({
        data: {
          userId: ownerId,
          name: `E2E prices ${fx.tag}`,
          isComplete: true,
        },
      });
      priced = (
        await ctx.prisma.unit.create({
          data: {
            propertyId: property.id,
            title: 'E2E price unit',
            isComplete: true,
            reservationType: 'auto',
            price: { create: { price: 80, type: 'day' } },
            priceLastWeek: {
              create: [
                { day: 'thursday', price: 90 },
                { day: 'friday', price: 95 },
              ],
            },
          },
        })
      ).id;
    });

    it('shows the prices of a unit', async () => {
      const res = await request(server())
        .get(api(`business/PriceInterfaceSection/showUnitPrice/${priced}`))
        .set(OWNER)
        .expect(200);
      expect(res.body.data).toMatchObject({
        title: 'E2E price unit',
        type: 'day',
        unit_price: '80',
        hour_price: null,
        long_time_prices: [],
        less_time_reservation: 0,
      });
      expect(res.body.data.last_week_price).toHaveLength(2);
      await request(server())
        .get(
          api(
            'admin/PriceInterfaceSection/showUnitPrice/9d2e313c-0000-4000-8000-000000000000',
          ),
        )
        .set(ADMIN)
        .expect(404);
    });

    it('saves prices, discounts and booking limits together', async () => {
      const res = await request(server())
        .post(api(`business/PriceInterfaceSection/updateUnitPrice/${priced}`))
        .set(OWNER)
        .send({
          type: 'hour',
          price: 12.5,
          deposit: 30,
          long_time_prices: [{ id: fx.longPriceId, price: 8, status: 1 }],
          last_week_price: [{ day: 'saturday', price: 99 }],
          less_time_reservation: 1,
          more_time_reservation: 6,
        })
        .expect(200);
      expect(res.body.message).toBe('Update data successfully');
      expect(res.body.data).toMatchObject({ type: 'hour', price: 12.5 });

      const unit = await ctx.prisma.unit.findUniqueOrThrow({
        where: { id: priced },
        include: { price: true, priceLastWeek: true, longTimePrices: true },
      });
      expect(unit.price).toMatchObject({ type: 'hour' });
      expect(Number(unit.price?.price)).toBe(12.5);
      expect(Number(unit.deposit)).toBe(30);
      expect(unit).toMatchObject({
        lessTimeReservation: 1,
        moreTimeReservation: 6,
      });
      expect(unit.priceLastWeek.map((row) => row.day)).toEqual(['saturday']); // others are removed
      expect(unit.longTimePrices).toHaveLength(1);

      await request(server())
        .post(api(`admin/PriceInterfaceSection/updateUnitPrice/${priced}`))
        .set(ADMIN)
        .send({
          type: 'hour',
          long_time_prices: [{ id: fx.longPriceId, status: 0 }],
          less_time_reservation: 0,
          more_time_reservation: 3,
        })
        .expect(200);
      expect(
        await ctx.prisma.longPriceUnitPivot.count({
          where: { unitId: priced },
        }),
      ).toBe(0);
      expect(
        await ctx.prisma.priceLastWeek.count({ where: { unitId: priced } }),
      ).toBe(0);
    });

    it('keeps an hour price next to the day price, and clears it with null', async () => {
      const save = (body: object) =>
        request(server())
          .post(api(`business/PriceInterfaceSection/updateUnitPrice/${priced}`))
          .set(OWNER)
          .send({
            type: 'day',
            price: 80,
            less_time_reservation: 0,
            more_time_reservation: 3,
            ...body,
          });
      await save({ hour_price: 15 }).expect(200);
      const shown = await request(server())
        .get(api(`business/PriceInterfaceSection/showUnitPrice/${priced}`))
        .set(OWNER)
        .expect(200);
      expect(shown.body.data).toMatchObject({
        type: 'day',
        unit_price: '80',
        hour_price: '15',
      });

      // Not sent: kept. Null: cleared. Not a number: rejected.
      await save({}).expect(200);
      const kept = await ctx.prisma.price.findUniqueOrThrow({
        where: { unitId: priced },
      });
      expect(Number(kept.hourPrice)).toBe(15);
      await save({ hour_price: null }).expect(200);
      const cleared = await ctx.prisma.price.findUniqueOrThrow({
        where: { unitId: priced },
      });
      expect(cleared.hourPrice).toBeNull();
      const invalid = await save({ hour_price: 'cheap' }).expect(400);
      expect(invalid.body.message).toContain('hour price');

      // Back to the hour price the next tests expect.
      await save({ type: 'hour', price: 12.5 }).expect(200);
    });

    it('validates the price request', async () => {
      const res = await request(server())
        .post(api(`business/PriceInterfaceSection/updateUnitPrice/${priced}`))
        .set(OWNER)
        .send({ type: 'week', price: 1.234, more_time_reservation: 2 })
        .expect(400);
      expect(res.body.message.split(' \n ')).toEqual([
        'The selected type is invalid.',
        'The price format is invalid.',
        'The less time reservation field is required.',
      ]);
      const limits = await request(server())
        .post(api(`business/PriceInterfaceSection/updateUnitPrice/${priced}`))
        .set(OWNER)
        .send({
          type: 'day',
          less_time_reservation: 5,
          more_time_reservation: 5,
        })
        .expect(400);
      expect(limits.body.message).toBe(
        'The more time reservation must be greater than 5.',
      );
    });

    it('saves 0 and 0 as "no booking limits"', async () => {
      await request(server())
        .post(api(`business/PriceInterfaceSection/updateUnitPrice/${priced}`))
        .set(OWNER)
        .send({
          type: 'hour',
          less_time_reservation: 0,
          more_time_reservation: 0,
        })
        .expect(200);
      const unit = await ctx.prisma.unit.findUniqueOrThrow({
        where: { id: priced },
      });
      expect(unit).toMatchObject({
        lessTimeReservation: 0,
        moreTimeReservation: 0,
      });
      await request(server())
        .post(api(`business/PriceInterfaceSection/updateUnitPrice/${priced}`))
        .set(OWNER)
        .send({
          type: 'hour',
          less_time_reservation: 2,
          more_time_reservation: 0,
        })
        .expect(400);
    });

    it("answers 404 for another owner's unit prices and keeps them", async () => {
      await request(server())
        .get(api(`business/PriceInterfaceSection/showUnitPrice/${priced}`))
        .set(STRANGER)
        .expect(404);
      await request(server())
        .post(api(`business/PriceInterfaceSection/updateUnitPrice/${priced}`))
        .set(STRANGER)
        .send({
          type: 'day',
          price: 1,
          less_time_reservation: 0,
          more_time_reservation: 2,
        })
        .expect(404);
      const price = await ctx.prisma.price.findUniqueOrThrow({
        where: { unitId: priced },
      });
      expect(price.type).toBe('hour');
      expect(Number(price.price)).toBe(12.5);
    });

    it('lists priced units for the owner and the admin', async () => {
      const mine = await request(server())
        .get(api('business/PriceInterfaceSection/displayAllUnitsWithPrice'))
        .set(OWNER)
        .expect(200);
      expect(mine.body.data.per_page).toBe(8);
      const row = (mine.body.data.data as { units: { id: string }[] }[])
        .flatMap((p) => p.units)
        .find((u) => u.id === priced);
      expect(row).toMatchObject({
        title: 'E2E price unit',
        translated_data: null,
        status: 'wait',
        price: { type: 'hour' },
      });

      // Search by property name, newest or oldest first; units carry their status and
      // long-stay rows their days.
      const listTag = `E2E list ${fx.tag}`;
      const older = await ctx.prisma.property.create({
        data: {
          userId: ownerId,
          name: `${listTag} A`,
          isComplete: true,
          createdAt: new Date(Date.now() - 60_000),
        },
      });
      await ctx.prisma.property.create({
        data: { userId: ownerId, name: `${listTag} B`, isComplete: true },
      });
      const shown = (
        await ctx.prisma.unit.create({
          data: {
            propertyId: older.id,
            title: 'E2E shown unit',
            status: 'active',
            isComplete: true,
            reservationType: 'auto',
            price: { create: { price: 300, type: 'day' } },
            longTimePrices: {
              create: { longPriceId: fx.longPriceId, price: 10 },
            },
          },
        })
      ).id;
      const list = async (query: Record<string, string>, as = OWNER) =>
        (
          await request(server())
            .get(api('business/PriceInterfaceSection/displayAllUnitsWithPrice'))
            .query(query)
            .set(as)
            .expect(200)
        ).body.data.data as {
          name: string;
          units: { id: string; status: string; long_time_prices: object[] }[];
        }[];
      const found = await list({ search: `${listTag} a` });
      expect(found.map((p) => p.name)).toEqual([`${listTag} A`]);
      expect(found[0].units).toEqual([
        expect.objectContaining({
          id: shown,
          status: 'active',
          long_time_prices: [
            expect.objectContaining({
              id: fx.longPriceId,
              num_day: 7,
              price: 10,
            }),
          ],
        }),
      ]);
      expect((await list({ search: listTag })).map((p) => p.name)).toEqual([
        `${listTag} B`,
        `${listTag} A`,
      ]);
      expect(
        (await list({ search: listTag, sort: 'oldest' })).map((p) => p.name),
      ).toEqual([`${listTag} A`, `${listTag} B`]);
      expect(await list({ search: listTag }, STRANGER)).toEqual([]);

      const all = await request(server())
        .get(api('admin/PriceInterfaceSection/indexUnitPrices'))
        .query({ name: `E2E prices ${fx.tag}`, per_page: 0 })
        .set(ADMIN)
        .expect(200);
      expect(Array.isArray(all.body.data)).toBe(true);
      expect(all.body.data[0].units[0].long_time_prices).toEqual([]);
      await request(server())
        .get(api('admin/PriceInterfaceSection/indexUnitPrices'))
        .set(OWNER)
        .expect(401);
    });
  });

  describe('blocked dates', () => {
    let target: string;

    beforeAll(async () => {
      const property = await ctx.prisma.property.create({
        data: { userId: ownerId, name: `E2E blocked ${fx.tag}` },
      });
      target = (
        await ctx.prisma.unit.create({
          data: { propertyId: property.id, reservationType: 'auto' },
        })
      ).id;
    });

    it('blocks days and hours, replacing the hours of a day that is blocked again', async () => {
      const res = await request(server())
        .post(api(`business/addBlockedDate/${target}`))
        .set(OWNER)
        .send({
          blocked_dates: [
            { date: '2030-02-01' },
            { date: '2030-02-02', hours: ['14:00', '09:00'] },
          ],
        })
        .expect(201);
      expect(res.body.message).toBe('Data created successfully');
      expect(res.body.data).toMatchObject([
        { blocked_date: '2030-02-01', hours: null, unit_id: target },
        { blocked_date: '2030-02-02', hours: '["09:00","14:00"]' },
      ]);

      await request(server())
        .post(api(`business/addBlockedDate/${target}`))
        .set(OWNER)
        .send({ blocked_dates: [{ date: '2030-02-02', hours: ['10:00'] }] })
        .expect(201);
      const rows = await ctx.prisma.blockedDate.findMany({
        where: { unitId: target },
        orderBy: { blockedDate: 'asc' },
      });
      expect(rows).toHaveLength(2);
      expect(rows[1].hours).toEqual(['10:00']);
    });

    it('lists and deletes blocked days', async () => {
      const list = await request(server())
        .get(api(`business/indexBlockedDate/${target}`))
        .set(OWNER)
        .expect(200);
      expect(
        list.body.data.map((row: { blocked_date: string }) => row.blocked_date),
      ).toEqual(['2030-02-01', '2030-02-02']);
      expect(Object.keys(list.body.data[0]).sort()).toEqual([
        'blocked_date',
        'id',
      ]);

      const removed = await request(server())
        .post(api(`business/deleteBlockedDate/${target}`))
        .set(OWNER)
        .send({ blocked_date: ['2030-02-01', '2031-01-01'] })
        .expect(200);
      expect(removed.body.data).toHaveLength(1);
      await request(server())
        .post(api(`business/deleteBlockedDate/${target}`))
        .set(OWNER)
        .send({ blocked_date: ['2031-01-01'] })
        .expect(404);
      await request(server())
        .post(api(`business/deleteBlockedDate/${target}`))
        .set(OWNER)
        .send({})
        .expect(500);
    });

    it("validates input and protects other owners' units", async () => {
      const invalid = await request(server())
        .post(api(`business/addBlockedDate/${target}`))
        .set(OWNER)
        .send({ blocked_dates: [{ date: '01-02-2030' }] })
        .expect(400);
      expect(invalid.body.message).toBe(
        'The blocked dates.0.date does not match the format Y-m-d.',
      );
      const missing = await request(server())
        .post(api(`business/addBlockedDate/${target}`))
        .set(OWNER)
        .send({})
        .expect(400);
      expect(missing.body.message).toBe('The blocked dates field is required.');
      const foreign = await request(server())
        .post(api(`business/addBlockedDate/${target}`))
        .set(STRANGER)
        .send({ blocked_dates: [{ date: '2030-03-01' }] })
        .expect(400);
      expect(foreign.body.message).toBe(
        'cant execute this operation unit not your',
      );
      const hidden = await request(server())
        .get(api(`business/indexBlockedDate/${target}`))
        .set(STRANGER)
        .expect(400);
      expect(hidden.body.message).toBe(
        'cant execute this operation unit not your',
      );
      await request(server())
        .get(api(`business/indexBlockedDate/${target}`))
        .expect(401);
    });
  });
});
