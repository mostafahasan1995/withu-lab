import request from 'supertest';
import {
  CatalogApp,
  createActor,
  startCatalogApp,
  TestActor,
} from '../catalog/catalog-test-app';
import {
  dayFromNow,
  createPricingWorld,
  PricingWorld,
} from './pricing-fixture';

type Body = Record<string, ReturnType<typeof JSON.parse>>;

describe('Offers (e2e)', () => {
  let ctx: CatalogApp;
  let world: PricingWorld;
  let admin: TestActor;
  let stranger: TestActor;
  let STRANGER: Record<string, string>;
  let ADMIN: Record<string, string>;
  let offerId: string;
  const server = () => ctx.app.getHttpServer();
  const api = (path: string) => `/api/v1/${path}`;
  const base = 'business/PriceInterfaceSection';
  const offer = (extra: object = {}) => ({
    name: 'Spring',
    num_usage: 4,
    type_offer: 'percent',
    value_offer: 10,
    from: dayFromNow(1),
    to: dayFromNow(5),
    unit_id: world.dayUnitId,
    ...extra,
  });
  const add = (body: object, headers = world.OWNER) =>
    request(server())
      .post(api(`${base}/addOffer`))
      .set(headers)
      .send(body);

  beforeAll(async () => {
    ctx = await startCatalogApp();
    world = await createPricingWorld(ctx.app);
    stranger = await createActor(ctx.app, 'business');
    admin = await createActor(ctx.app, 'admin');
    STRANGER = { ...stranger.headers, lang: 'en' };
    ADMIN = { ...admin.headers, lang: 'en' };
  });

  afterAll(async () => {
    await ctx.prisma.deal.deleteMany({ where: { userId: world.ownerId } });
    await world.remove();
    await stranger.remove();
    await admin.remove();
    await ctx.close();
  });

  it('creates an offer (201) and rejects another actor', async () => {
    const res = await add(offer()).expect(201);
    expect(res.body.message).toBe('Data created successfully');
    expect(res.body.data).toMatchObject({
      name: 'Spring',
      type_offer: 'percent',
      value_offer: '10',
      unit_id: world.dayUnitId,
      from: dayFromNow(1),
    });
    offerId = res.body.data.id as string;
    await request(server())
      .post(api(`${base}/addOffer`))
      .set(ADMIN)
      .send(offer())
      .expect(401);
  });

  it('reports validation errors in the 422 style', async () => {
    const res = await add({ name: 'x' }).expect(422);
    expect(res.body).toMatchObject({ success: false });
    expect(res.body.errors).toHaveProperty('type_offer');
    const range = await add(
      offer({ type_offer: 'percent', value_offer: 120 }),
    ).expect(422);
    expect(range.body.errors.value_offer).toEqual([
      'The percent offer value must be between 0 and 100.',
    ]);
  });

  it('refuses overlapping dates, a fixed value above the price, and a foreign unit', async () => {
    const clash = await add(
      offer({ from: dayFromNow(3), to: dayFromNow(8) }),
    ).expect(422);
    expect(clash.body.errors.from[0]).toContain('Offer dates conflict');
    // The dashboard asks in Arabic: the same refusal in Arabic.
    const arabic = await add(
      offer({ from: dayFromNow(3), to: dayFromNow(8) }),
      {
        ...world.OWNER,
        lang: 'ar',
      },
    ).expect(422);
    expect(arabic.body.errors.from).toEqual([
      'تواريخ العرض تتعارض مع عرض آخر لنفس الوحدة. اختر فترة أخرى.',
    ]);
    const high = await add(
      offer({
        type_offer: 'fixed',
        value_offer: 150,
        from: dayFromNow(20),
        to: dayFromNow(22),
      }),
    ).expect(422);
    expect(high.body.errors.value_offer[0]).toContain(
      'must not exceed the unit price(100)',
    );
    const foreign = await add(offer(), STRANGER).expect(422);
    expect(foreign.body.errors).toHaveProperty('unit_id');
  });

  it('refuses an offer while a deal of the unit ends inside its period (400)', async () => {
    await ctx.prisma.deal.create({
      data: {
        price: 50,
        userId: world.ownerId,
        unitId: world.dayUnitId,
        expireAt: new Date(`${dayFromNow(31)}T09:00:00Z`),
      },
    });
    const res = await add(
      offer({ from: dayFromNow(30), to: dayFromNow(33) }),
    ).expect(400);
    expect(res.body).toEqual({
      success: false,
      message: 'cannot add offer there are deal',
    });
  });

  it('lists the offers with their unit, all or paged', async () => {
    const all = await request(server())
      .get(api(`${base}/indexOffers`))
      .set(world.OWNER)
      .expect(200);
    expect(all.body.data).toHaveLength(1);
    expect(all.body.data[0]).toMatchObject({
      id: offerId,
      unit: {
        id: world.dayUnitId,
        title: 'Pricing day unit',
        property: { id: world.propertyId },
      },
    });
    const paged = await request(server())
      .get(api(`${base}/indexOffers/5`))
      .set(world.OWNER)
      .expect(200);
    expect(paged.body.data).toMatchObject({ per_page: 5, total: 1 });
    const strangerList = await request(server())
      .get(api(`${base}/indexOffers`))
      .set(STRANGER)
      .expect(200);
    expect(strangerList.body.data).toEqual([]);
  });

  it('filters and searches', async () => {
    const res = await request(server())
      .get(
        api(
          `${base}/indexOfferWithFiltersAndSearch?type_offer=percent&unit_id=${world.dayUnitId}&search=spr`,
        ),
      )
      .set(world.OWNER)
      .expect(200);
    expect(res.body.message).toBe('ok');
    expect(res.body.data.total).toBe(1);
    const none = await request(server())
      .get(api(`${base}/indexOfferWithFiltersAndSearch?status=inactive`))
      .set(world.OWNER)
      .expect(200);
    expect(none.body.data.total).toBe(0);
  });

  it('searches by the offer number and sorts with sort=oldest', async () => {
    const row = await ctx.prisma.offer.findUniqueOrThrow({
      where: { id: offerId },
    });
    const byNumber = await request(server())
      .get(
        api(
          `${base}/indexOfferWithFiltersAndSearch?search=${row.uniqueId ?? ''}`,
        ),
      )
      .set(world.OWNER)
      .expect(200);
    expect(byNumber.body.data.data.map((o: Body) => o.id)).toContain(offerId);
    const other = await add(
      offer({ name: 'Other', from: dayFromNow(40), to: dayFromNow(42) }),
    ).expect(201);
    const list = (sort: string) =>
      request(server())
        .get(api(`${base}/indexOfferWithFiltersAndSearch${sort}`))
        .set(world.OWNER)
        .expect(200);
    const newest = await list('');
    expect(newest.body.data.data.map((o: Body) => o.id)).toEqual([
      other.body.data.id,
      offerId,
    ]);
    const oldest = await list('?sort=oldest');
    expect(oldest.body.data.data.map((o: Body) => o.id)).toEqual([
      offerId,
      other.body.data.id,
    ]);
    await ctx.prisma.offer.delete({ where: { id: other.body.data.id } });
  });

  it('checks the period again when an offer is switched back on', async () => {
    const update = (id: string, body: object) =>
      request(server())
        .post(api(`${base}/updateOffer/${id}`))
        .set(world.OWNER)
        .send(body);
    // Switched off, its period is free for another active offer of the unit.
    await update(offerId, { status: 'inactive' }).expect(200);
    const other = await add(
      offer({ name: 'Other', from: dayFromNow(2), to: dayFromNow(4) }),
    ).expect(201);
    const otherId = other.body.data.id as string;
    const on = await update(offerId, { status: 'active' }).expect(422);
    expect(on.body.errors.from[0]).toContain('Offer dates conflict');
    expect(
      (await ctx.prisma.offer.findUniqueOrThrow({ where: { id: offerId } }))
        .status,
    ).toBe('inactive');
    await update(otherId, { from: dayFromNow(50), to: dayFromNow(52) }).expect(
      200,
    );
    await update(offerId, { status: 'active' }).expect(200);
    const back = await update(otherId, { from: dayFromNow(3) }).expect(422);
    expect(back.body.errors.from[0]).toContain('Offer dates conflict');
    await ctx.prisma.offer.delete({ where: { id: otherId } });
  });

  it('updates an offer, and answers 404 for another lessor', async () => {
    const res = await request(server())
      .post(api(`${base}/updateOffer/${offerId}`))
      .set(world.OWNER)
      .send({ name: 'Autumn', type_offer: 'percent', value_offer: 25 })
      .expect(200);
    expect(res.body.message).toBe('Update data successfully');
    expect(res.body.data).toMatchObject({ name: 'Autumn', value_offer: '25' });
    const other = await request(server())
      .post(api(`${base}/updateOffer/${offerId}`))
      .set(STRANGER)
      .send({ name: 'Hijack' })
      .expect(404);
    expect(other.body.message).toBe('not found data');
    await request(server())
      .post(api(`${base}/updateOffer/${offerId}`))
      .set(world.OWNER)
      .send({ value_offer: 5 })
      .expect(422);
  });

  it('lists the units of a business user for the business and the admin', async () => {
    const own = await request(server())
      .get(api(`${base}/getUnitsForBusiness`))
      .set(world.OWNER)
      .expect(200);
    expect(own.body.data.map((u: Body) => u.title).sort()).toEqual([
      'Pricing day unit',
      'Pricing hour unit',
      'Pricing service unit',
    ]);
    const byAdmin = await request(server())
      .get(
        api(`admin/PriceInterfaceSection/getUnitsForBusiness/${world.ownerId}`),
      )
      .set(ADMIN)
      .expect(200);
    expect(byAdmin.body.data).toHaveLength(3);
    await request(server())
      .get(api('admin/PriceInterfaceSection/getUnitsForBusiness'))
      .set(ADMIN)
      .expect(404);
    await request(server())
      .get(
        api(`admin/PriceInterfaceSection/getUnitsForBusiness/${world.ownerId}`),
      )
      .set(world.OWNER)
      .expect(401);
  });

  it('deletes only the own offers', async () => {
    const foreign = await request(server())
      .post(api(`${base}/deleteOffers`))
      .set(STRANGER)
      .send({ ids: [offerId] })
      .expect(404);
    expect(foreign.body.message).toBe('not found data');
    const res = await request(server())
      .post(api(`${base}/deleteOffers`))
      .set(world.OWNER)
      .send({ ids: [offerId] })
      .expect(200);
    expect(res.body.message).toBe('Data deleted successfully');
    expect(
      await ctx.prisma.offer.count({ where: { unitId: world.dayUnitId } }),
    ).toBe(0);
  });
});
