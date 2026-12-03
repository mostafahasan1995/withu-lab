import request from 'supertest';
import {
  businessIdOf,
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

describe('Coupons (e2e)', () => {
  let ctx: CatalogApp;
  let world: PricingWorld;
  let stranger: TestActor;
  let strangerId: string;
  let STRANGER: Record<string, string>;
  const server = () => ctx.app.getHttpServer();
  const api = (path: string) => `/api/v1/${path}`;
  const base = 'business/PriceInterfaceSection';
  const coupon = (extra: object = {}) => ({
    name: 'Summer',
    code: 'SUMMER',
    num_usage: 3,
    type_coupon: 'percent',
    value_coupon: 15,
    from: dayFromNow(-1),
    to: dayFromNow(10),
    ...extra,
  });
  let couponId: string;

  beforeAll(async () => {
    ctx = await startCatalogApp();
    world = await createPricingWorld(ctx.app);
    stranger = await createActor(ctx.app, 'business');
    strangerId = await businessIdOf(ctx.prisma, stranger.headers);
    STRANGER = { ...stranger.headers, lang: 'en' };
  });

  afterAll(async () => {
    await ctx.prisma.coupon.deleteMany({
      where: { userId: { in: [world.ownerId, strangerId] } },
    });
    await world.remove();
    await stranger.remove();
    await ctx.close();
  });

  it('rejects calls without a business token', async () => {
    await request(server())
      .get(api(`${base}/activeCoupons`))
      .expect(401);
    await request(server())
      .post(api(`${base}/addCoupon`))
      .set(stranger.headers)
      .send({})
      .expect(400);
  });

  it('creates a coupon (201) with the old row shape', async () => {
    const res = await request(server())
      .post(api(`${base}/addCoupon`))
      .set(world.OWNER)
      .send(coupon())
      .expect(201);
    expect(res.body.message).toBe('Data created successfully');
    expect(res.body.data).toMatchObject({
      name: 'Summer',
      code: 'SUMMER',
      num_usage: 3,
      remaining_usage: 0,
      type_coupon: 'percent',
      value_coupon: '15',
      user_id: world.ownerId,
      from: dayFromNow(-1),
    });
    expect(res.body.data).not.toHaveProperty('created_at');
    couponId = res.body.data.id as string;
  });

  it('refuses a duplicate code of the same lessor but allows it for another', async () => {
    const dup = await request(server())
      .post(api(`${base}/addCoupon`))
      .set(world.OWNER)
      .send(coupon())
      .expect(400);
    expect(dup.body.message).toBe('The code has already been taken.');
    await request(server())
      .post(api(`${base}/addCoupon`))
      .set(STRANGER)
      .send(coupon())
      .expect(201);
  });

  it('validates the value and the dates', async () => {
    const percent = await request(server())
      .post(api(`${base}/addCoupon`))
      .set(world.OWNER)
      .send(coupon({ code: 'BIG', value_coupon: 150 }))
      .expect(400);
    expect(percent.body.message).toBe(
      'The percent coupon value must be between 0 and 100.',
    );
    const dates = await request(server())
      .post(api(`${base}/addCoupon`))
      .set(world.OWNER)
      .send(coupon({ code: 'DATES', from: dayFromNow(5), to: dayFromNow(1) }))
      .expect(400);
    expect(dates.body.message).toContain('must be a date');
  });

  it('lists own coupons, paged or all, and the active ones', async () => {
    const paged = await request(server())
      .get(api(`${base}/showCouponsForBusiness`))
      .set(world.OWNER)
      .expect(200);
    expect(paged.body.data).toMatchObject({ total: 1, per_page: 8 });
    const all = await request(server())
      .get(api(`${base}/showCouponsForBusiness/5?per_page=0`))
      .set(world.OWNER)
      .expect(200);
    expect(all.body.data).toHaveLength(1);
    const active = await request(server())
      .get(api(`${base}/activeCoupons`))
      .set(world.OWNER)
      .expect(200);
    expect(active.body.message).toBe('ok');
    expect(active.body.data.map((c: Body) => c.code)).toEqual(['SUMMER']);
  });

  it('filters and searches', async () => {
    const byName = await request(server())
      .get(
        api(`${base}/indexCouponWithFiltersAndSearch?name=summ&status=active`),
      )
      .set(world.OWNER)
      .expect(200);
    expect(byName.body.data.total).toBe(1);
    expect(byName.body.data.data[0]).toMatchObject({
      code: 'SUMMER',
      user: { id: world.ownerId },
    });
    const search = await request(server())
      .get(api(`${base}/indexCouponWithFiltersAndSearch?search=percent`))
      .set(world.OWNER)
      .expect(200);
    expect(search.body.data.total).toBe(1);
    const none = await request(server())
      .get(api(`${base}/indexCouponWithFiltersAndSearch?code=zzz`))
      .set(world.OWNER)
      .expect(200);
    expect(none.body.data.total).toBe(0);
  });

  it('sorts the filtered list newest first, or oldest first with sort=oldest', async () => {
    const later = await request(server())
      .post(api(`${base}/addCoupon`))
      .set(world.OWNER)
      .send(coupon({ name: 'Later', code: 'LATER' }))
      .expect(201);
    const list = (sort: string) =>
      request(server())
        .get(api(`${base}/indexCouponWithFiltersAndSearch${sort}`))
        .set(world.OWNER)
        .expect(200);
    const newest = await list('');
    expect(newest.body.data.data.map((c: Body) => c.code)).toEqual([
      'LATER',
      'SUMMER',
    ]);
    const oldest = await list('?sort=oldest');
    expect(oldest.body.data.data.map((c: Body) => c.code)).toEqual([
      'SUMMER',
      'LATER',
    ]);
    await ctx.prisma.coupon.delete({ where: { id: later.body.data.id } });
  });

  it('updates a coupon and hides it from other lessors', async () => {
    const res = await request(server())
      .post(api(`${base}/updateCoupon/${couponId}`))
      .set(world.OWNER)
      .send({ name: 'Winter', type_coupon: 'fixed', value_coupon: 20 })
      .expect(200);
    expect(res.body.message).toBe('Update data successfully');
    expect(res.body.data).toMatchObject({
      name: 'Winter',
      type_coupon: 'fixed',
      value_coupon: '20',
    });
    const other = await request(server())
      .post(api(`${base}/updateCoupon/${couponId}`))
      .set(STRANGER)
      .send({ name: 'Hijack' })
      .expect(404);
    expect(other.body.message).toBe('not found data');
    const half = await request(server())
      .post(api(`${base}/updateCoupon/${couponId}`))
      .set(world.OWNER)
      .send({ type_coupon: 'percent', value_coupon: 12.5 })
      .expect(400);
    expect(half.body.message).toContain('integer');
  });

  it('checks availability with the old messages, for business and public routes', async () => {
    const send = (path: string, code: string) =>
      request(server())
        .post(api(path))
        .set(world.OWNER)
        .send({ user_id: world.ownerId, code_coupon: code });
    const yes = await send('business/coupon/checkAvailable', 'SUMMER').expect(
      200,
    );
    expect(yes.body).toMatchObject({
      success: true,
      message: 'Available coupon',
      data: true,
    });
    await ctx.prisma.coupon.updateMany({
      where: { userId: world.ownerId },
      data: { status: 'inactive' },
    });
    const no = await request(server())
      .post(api('ordinaries/coupon/checkAvailable'))
      .send({ user_id: world.ownerId, code_coupon: 'SUMMER' })
      .expect(200);
    expect(no.body).toMatchObject({
      success: true,
      message: 'Not Available coupon',
      data: false,
    });
    const unknown = await request(server())
      .post(api('ordinaries/coupon/checkAvailable'))
      .set('lang', 'en')
      .send({ user_id: world.ownerId, code_coupon: 'NOPE' })
      .expect(400);
    expect(unknown.body.message).toBe('The selected code coupon is invalid.');
  });

  it('deletes one or many, only the own ones', async () => {
    const other = await ctx.prisma.coupon.findFirstOrThrow({
      where: { userId: strangerId },
    });
    const foreign = await request(server())
      .post(api(`${base}/deleteCoupons`))
      .set(world.OWNER)
      .send({ ids: [other.id] })
      .expect(404);
    expect(foreign.body.message).toBe('not found data');
    await request(server())
      .post(api(`${base}/deleteCoupons`))
      .set(world.OWNER)
      .send({})
      .expect(500);
    const extra = await ctx.prisma.coupon.create({
      data: {
        name: 'Extra',
        code: 'EXTRA',
        numUsage: 1,
        from: new Date(dayFromNow(0)),
        to: new Date(dayFromNow(1)),
        userId: world.ownerId,
      },
    });
    await request(server())
      .delete(api(`${base}/coupon/${extra.id}`))
      .set(world.OWNER)
      .expect(200)
      .expect(({ body }: { body: Body }) =>
        expect(body.data.code).toBe('EXTRA'),
      );
    const many = await request(server())
      .post(api(`${base}/deleteCoupons`))
      .set(world.OWNER)
      .send({ ids: [couponId] })
      .expect(200);
    expect(many.body.message).toBe('Data deleted successfully');
    expect(
      await ctx.prisma.coupon.count({ where: { userId: strangerId } }),
    ).toBe(1);
  });
});
