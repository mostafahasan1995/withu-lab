import request from 'supertest';
import { UNIT_PRICE_QUOTER } from '../../src/catalog/common/unit-price-quoter';
import type { UnitPriceQuoter } from '../../src/catalog/common/unit-price-quoter';
import { ORDINARY_MORPH_TYPE } from '../../src/common/morph-types';
import { PriceSnapshotService } from '../../src/pricing/snapshot/price-snapshot.service';
import {
  CatalogApp,
  createOrdinary,
  startCatalogApp,
} from '../catalog/catalog-test-app';
import {
  dayFromNow,
  createPricingWorld,
  PricingWorld,
} from './pricing-fixture';

type Body = Record<string, ReturnType<typeof JSON.parse>>;

describe('Price calculation and availability (e2e)', () => {
  let ctx: CatalogApp;
  let world: PricingWorld;
  let tenant: Awaited<ReturnType<typeof createOrdinary>>;
  let otherTenant: Awaited<ReturnType<typeof createOrdinary>>;
  const server = () => ctx.app.getHttpServer();
  const calculate = (body: object, headers: Record<string, string> = {}) =>
    request(server())
      .post('/api/v1/reservation/CalculateTheReservationPrice')
      .set({ lang: 'en', ...headers })
      .send(body);
  const dayBody = (extra: object = {}) => ({
    reservation_source: 'with_u',
    status: 'day',
    unit_ids: [world.dayUnitId],
    from: '2030-01-07',
    to: '2030-01-10',
    ...extra,
  });

  beforeAll(async () => {
    ctx = await startCatalogApp();
    world = await createPricingWorld(ctx.app);
    tenant = await createOrdinary(ctx.app);
    otherTenant = await createOrdinary(ctx.app);
  });

  afterAll(async () => {
    await ctx.prisma.coupon.deleteMany({ where: { userId: world.ownerId } });
    await world.remove();
    await tenant.remove();
    await otherTenant.remove();
    await ctx.close();
  });

  it('prices three nights anonymously and saves an ownerless snapshot', async () => {
    const res = await calculate(dayBody()).expect(200);
    expect(res.body.message).toBe('operation completed successfully');
    const data = res.body.data as Body;
    expect(data).toMatchObject({
      rent_type: 'day',
      from: '2030-01-07',
      to: '2030-01-09',
      total_price: 300,
      final_unit_price: 300,
      tenant_commission_amount: 6,
      state_tax_amount: 45.9,
      final_price: 351.9,
      partial_amount: 75.9,
      balance: 276,
    });
    expect(data.details_unit_prices[0]).toMatchObject({
      unit_id: world.dayUnitId,
      deposit: 20,
      num_days: 3,
      days: { other_days: { count: 3, total_price_after: 300 } },
    });
    const snapshot = await ctx.prisma.reservationPrice.findUniqueOrThrow({
      where: { id: data.reservation_price_id },
    });
    expect(snapshot.ownerId).toBeNull();
    expect(snapshot.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('binds the snapshot to the logged-in tenant', async () => {
    const res = await calculate(dayBody(), tenant.headers).expect(200);
    const snapshot = await ctx.prisma.reservationPrice.findUniqueOrThrow({
      where: { id: res.body.data.reservation_price_id },
    });
    expect(snapshot).toMatchObject({
      ownerId: tenant.id,
      ownerType: ORDINARY_MORPH_TYPE,
    });
  });

  it('adds required and chosen services once, and takes a weekend price', async () => {
    await ctx.prisma.priceLastWeek.create({
      data: { unitId: world.serviceUnitId, day: 'thursday', price: 150 },
    });
    // 2030-01-10 is a Thursday: nights Wed 9 (100) and Thu 10 (150).
    const res = await calculate(
      dayBody({
        from: '2030-01-09',
        to: '2030-01-11',
        unit_ids: [world.serviceUnitId],
        additional_services: [world.optionalServiceId],
      }),
    ).expect(200);
    expect(res.body.data.total_price).toBe(300);
    expect(res.body.data.details_unit_prices[0].services).toEqual([
      { name: 'Cleaning', price: 30, required: 1 },
      { name: 'Breakfast', price: 20, required: 0 },
    ]);
    await ctx.prisma.priceLastWeek.deleteMany({
      where: { unitId: world.serviceUnitId },
    });
  });

  it('applies a lessor coupon, the owner discount and a reception booking', async () => {
    await ctx.prisma.coupon.create({
      data: {
        name: 'Ten',
        code: 'TEN',
        numUsage: 5,
        typeCoupon: 'percent',
        valueCoupon: 10,
        from: new Date(`${dayFromNow(-1)}T00:00:00Z`),
        to: new Date(`${dayFromNow(5)}T00:00:00Z`),
        userId: world.ownerId,
      },
    });
    const res = await calculate(
      dayBody({
        reservation_source: 'reception',
        tax_rate: true,
        code_coupon: 'TEN',
        rent_discount_type: 'fixed',
        rent_discount_value: 30,
      }),
    ).expect(200);
    expect(res.body.data).toMatchObject({
      code_coupon: 'TEN',
      final_unit_price: 270,
      total_price: 240,
      lessor_discount_details: { type: 'fixed', value: 30 },
      tenant_commission_amount: 0,
      state_tax_amount: 36,
      final_price: 276,
    });
  });

  it('rejects an unknown coupon code in the message style', async () => {
    const res = await calculate(dayBody({ code_coupon: 'NOPE' })).expect(400);
    expect(res.body).toEqual({
      success: false,
      message: 'The selected coupon is no longer available.',
    });
  });

  it('prices hours and returns the last hour as `to`', async () => {
    const res = await calculate({
      reservation_source: 'with_u',
      status: 'hour',
      unit_ids: [world.hourUnitId],
      from: '2030-01-07 10:00:00',
      to: '2030-01-07 13:00:00',
    }).expect(200);
    expect(res.body.data).toMatchObject({
      to: '2030-01-07 12:00:00',
      total_price: 150,
    });
    expect(res.body.data.details_unit_prices[0]).toMatchObject({
      num_hours: 3,
      hours: { beforePrice: 50, afterPrice: 50 },
    });
  });

  it('prices hour bookings of a day unit with its hour price, and the deposit as a percent', async () => {
    const hours = {
      reservation_source: 'with_u',
      status: 'hour',
      unit_ids: [world.dayUnitId],
      from: '2030-01-07 10:00:00',
      to: '2030-01-07 13:00:00',
    };
    // Without an hour price an hour costs the base price, as before.
    const before = await calculate(hours).expect(200);
    expect(before.body.data).toMatchObject({ total_price: 300 });

    await ctx.prisma.price.update({
      where: { unitId: world.dayUnitId },
      data: { hourPrice: 40 },
    });
    try {
      const res = await calculate(hours).expect(200);
      // 3 hours x 40 = 120; tenant commission 2% = 2.4; VAT 15% of 122.4 = 18.36.
      // Deposit 20% of (120 + VAT 18) = 27.6, plus commission and its VAT: 27.6 + 2.4 + 0.36.
      expect(res.body.data).toMatchObject({
        rent_type: 'hour',
        total_price: 120,
        final_price: 140.76,
        partial_amount: 30.36,
        balance: 110.4,
      });
      expect(res.body.data.details_unit_prices[0]).toMatchObject({
        deposit: 20,
        num_hours: 3,
        hours: { beforePrice: 40, afterPrice: 40 },
      });
      // Day bookings keep the day price.
      const days = await calculate(dayBody()).expect(200);
      expect(days.body.data).toMatchObject({ total_price: 300 });
    } finally {
      await ctx.prisma.price.update({
        where: { unitId: world.dayUnitId },
        data: { hourPrice: null },
      });
    }
  });

  it('reports invalid input as one message', async () => {
    const res = await calculate({ status: 'day', unit_ids: [] }).expect(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('reservation source field is required');
    await calculate(dayBody({ to: '2030-01-07' })).expect(400);
    await calculate(
      dayBody({ unit_ids: ['11111111-1111-4111-8111-111111111111'] }),
    )
      .expect(400)
      .expect(({ body }: { body: Body }) =>
        expect(body.message).toBe('One or more unit IDs are invalid.'),
      );
  });

  it('lets the first logged-in booker claim an ownerless snapshot, and only that booker', async () => {
    const snapshots = ctx.app.get(PriceSnapshotService);
    const made = await calculate(dayBody()).expect(200);
    const id = made.body.data.reservation_price_id as string;
    const mine = { id: tenant.id, type: ORDINARY_MORPH_TYPE };
    const theirs = { id: otherTenant.id, type: ORDINARY_MORPH_TYPE };
    await expect(snapshots.consume(id, mine)).resolves.toMatchObject({
      total_price: 300,
    });
    await expect(snapshots.consume(id, mine)).resolves.toBeDefined();
    await expect(snapshots.consume(id, theirs)).rejects.toMatchObject({
      issues: [{ path: 'reservationPrice_id' }],
    });
  });

  it('rejects another account, an expired snapshot and an unknown id', async () => {
    const snapshots = ctx.app.get(PriceSnapshotService);
    const mine = { id: tenant.id, type: ORDINARY_MORPH_TYPE };
    const theirs = { id: otherTenant.id, type: ORDINARY_MORPH_TYPE };
    const made = await calculate(dayBody(), tenant.headers).expect(200);
    const id = made.body.data.reservation_price_id as string;
    await expect(snapshots.consume(id, theirs)).rejects.toMatchObject({
      issues: [
        {
          rule: 'custom',
          fallback: 'The price is no longer valid. Please try again.',
        },
      ],
    });
    await expect(
      snapshots.consume(
        id,
        mine,
        'reservationPrice_id',
        new Date(Date.now() + 31 * 60_000),
      ),
    ).rejects.toMatchObject({ issues: [{ rule: 'custom' }] });
    await expect(
      snapshots.consume('11111111-1111-4111-8111-111111111111', mine),
    ).rejects.toMatchObject({ issues: [{ rule: 'exists' }] });
  });

  it('deletes expired snapshots except those a chat uses', async () => {
    const snapshots = ctx.app.get(PriceSnapshotService);
    await ctx.prisma.reservationPrice.deleteMany({});
    const old = new Date(Date.now() - 3_600_000);
    const [free, used] = await Promise.all(
      [0, 1].map(() =>
        ctx.prisma.reservationPrice.create({
          data: { priceDetails: {}, expiresAt: old },
        }),
      ),
    );
    await ctx.prisma.unitsChat.create({
      data: { reservationPriceId: used.id },
    });
    expect(await snapshots.purgeExpired()).toBe(1);
    expect(
      await ctx.prisma.reservationPrice.findUnique({ where: { id: free.id } }),
    ).toBeNull();
    expect(
      await ctx.prisma.reservationPrice.findUnique({ where: { id: used.id } }),
    ).not.toBeNull();
    await ctx.prisma.unitsChat.deleteMany({
      where: { reservationPriceId: used.id },
    });
  });

  it('lists blocked days of the units without auth, and answers 500 without units', async () => {
    await ctx.prisma.blockedDate.create({
      data: { unitId: world.dayUnitId, blockedDate: new Date('2030-02-01') },
    });
    const res = await request(server())
      .post('/api/v1/reservation/getOverlappingDaysWithHours')
      .send({ units_id: [world.dayUnitId] })
      .expect(200);
    expect(res.body.message).toBe('Data displayed successfully');
    expect(res.body.data).toEqual([
      { day: '2030-02-01', hours: [], is_blocked: true, reservation_ids: [] },
    ]);
    await request(server())
      .post('/api/v1/reservation/getOverlappingDaysWithHours')
      .send({})
      .expect(500);
  });

  it('quotes the list price of a unit through the real quoter', async () => {
    const quoter = ctx.app.get<UnitPriceQuoter>(UNIT_PRICE_QUOTER);
    const quote = await quoter.quote({
      unitId: world.dayUnitId,
      price: 100,
      rentType: 'day',
      from: null,
      to: null,
    });
    expect(quote).toMatchObject({
      promotional_offer: 0,
      price_before_discount: 100,
      price_after_discount: 100,
      total: 117.3,
      monthly_price: null,
      info_total: { withu_commission: 2 },
    });
  });
});
