import request from 'supertest';
import { PromotionExpiryService } from '../../src/pricing/jobs/promotion-expiry.service';
import {
  PromotionUnavailableError,
  PromotionUsageService,
} from '../../src/pricing/promotions/promotion-usage.service';
import { CatalogApp, startCatalogApp } from '../catalog/catalog-test-app';
import {
  dayFromNow,
  createPricingWorld,
  PricingWorld,
} from './pricing-fixture';

const date = (days: number) => new Date(`${dayFromNow(days)}T00:00:00Z`);

describe('Promotion usage, expiry jobs and stored discounts (e2e)', () => {
  let ctx: CatalogApp;
  let world: PricingWorld;
  let usage: PromotionUsageService;
  let expiry: PromotionExpiryService;
  const server = () => ctx.app.getHttpServer();
  const makeOffer = (extra: object = {}) =>
    ctx.prisma.offer.create({
      data: {
        name: 'O',
        numUsage: 2,
        typeOffer: 'percent',
        valueOffer: 10,
        from: date(-1),
        to: date(5),
        unitId: world.dayUnitId,
        ...extra,
      },
    });
  const makeCoupon = (extra: object = {}) =>
    ctx.prisma.coupon.create({
      data: {
        name: 'C',
        code: `C${Math.random().toString(36).slice(2, 8)}`,
        numUsage: 1,
        from: date(-1),
        to: date(5),
        userId: world.ownerId,
        ...extra,
      },
    });
  const calculate = (body: object) =>
    request(server())
      .post('/api/v1/reservation/CalculateTheReservationPrice')
      .send({
        reservation_source: 'with_u',
        status: 'day',
        unit_ids: [world.dayUnitId],
        from: '2030-03-01',
        to: '2030-03-04',
        ...body,
      });

  beforeAll(async () => {
    ctx = await startCatalogApp();
    world = await createPricingWorld(ctx.app);
    usage = ctx.app.get(PromotionUsageService);
    expiry = ctx.app.get(PromotionExpiryService);
  });

  afterAll(async () => {
    await ctx.prisma.coupon.deleteMany({ where: { userId: world.ownerId } });
    await world.remove();
    await ctx.close();
  });

  beforeEach(async () => {
    await ctx.prisma.offer.deleteMany({ where: { unitId: world.dayUnitId } });
    await ctx.prisma.coupon.deleteMany({ where: { userId: world.ownerId } });
    await ctx.prisma.deal.deleteMany({ where: { userId: world.ownerId } });
  });

  it('takes the last use of an offer once, even for two bookings at the same time', async () => {
    const offer = await makeOffer({ numUsage: 1 });
    const results = await Promise.allSettled([
      usage.reserve({ offerIds: [offer.id] }),
      usage.reserve({ offerIds: [offer.id] }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failed = results.find((r) => r.status === 'rejected');
    expect(failed).toMatchObject({
      reason: expect.any(PromotionUnavailableError),
    });
    expect(
      await ctx.prisma.offer.findUniqueOrThrow({ where: { id: offer.id } }),
    ).toMatchObject({ remainingUsage: 1, status: 'inactive' });
  });

  it('counts a coupon use, switches deals off and gives the use back on release', async () => {
    const coupon = await makeCoupon({ numUsage: 2 });
    const deal = await ctx.prisma.deal.create({
      data: {
        price: 50,
        userId: world.ownerId,
        unitId: world.dayUnitId,
        expireAt: new Date(Date.now() + 3_600_000),
      },
    });
    await usage.reserve({ couponId: coupon.id, dealIds: [deal.id] });
    await usage.reserve({ couponId: coupon.id });
    expect(
      await ctx.prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } }),
    ).toMatchObject({ remainingUsage: 2, status: 'inactive' });
    expect(
      (await ctx.prisma.deal.findUniqueOrThrow({ where: { id: deal.id } }))
        .status,
    ).toBe('inactive');
    await expect(usage.reserve({ couponId: coupon.id })).rejects.toBeInstanceOf(
      PromotionUnavailableError,
    );
    await usage.release({ couponId: coupon.id });
    expect(
      await ctx.prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } }),
    ).toMatchObject({ remainingUsage: 1, status: 'active' });
  });

  it('rolls the use back when the booking transaction fails', async () => {
    const offer = await makeOffer();
    await expect(
      ctx.prisma.$transaction(async (tx) => {
        await usage.reserve({ offerIds: [offer.id] }, tx);
        throw new Error('booking failed');
      }),
    ).rejects.toThrow('booking failed');
    expect(
      (await ctx.prisma.offer.findUniqueOrThrow({ where: { id: offer.id } }))
        .remainingUsage,
    ).toBe(0);
  });

  it('switches off expired and used-up offers and coupons, and is safe to repeat', async () => {
    const [expired, usedUp, live] = await Promise.all([
      makeOffer({ from: date(-9), to: date(-2) }),
      makeOffer({
        numUsage: 1,
        remainingUsage: 1,
        from: date(10),
        to: date(12),
      }),
      makeOffer({ from: date(0), to: date(0) }),
    ]);
    const coupon = await makeCoupon({ to: date(-1) });
    expect(await expiry.deactivateExpired()).toBe(3);
    expect(await expiry.deactivateExpired()).toBe(0);
    const statuses = await Promise.all(
      [expired, usedUp, live].map(
        async (o) =>
          (await ctx.prisma.offer.findUniqueOrThrow({ where: { id: o.id } }))
            .status,
      ),
    );
    expect(statuses).toEqual(['inactive', 'inactive', 'active']);
    expect(
      (await ctx.prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } }))
        .status,
    ).toBe('inactive');
  });

  it('prices with a stored offer, and not once it is inactive', async () => {
    await makeOffer({ typeOffer: 'fixed', valueOffer: 20 });
    const res = await calculate({}).expect(200);
    expect(res.body.data.total_price).toBe(240);
    expect(res.body.data.details_unit_prices[0].offer).toMatchObject({
      type: 'fixed',
      value: 20,
    });
    await ctx.prisma.offer.updateMany({ data: { status: 'inactive' } });
    expect((await calculate({}).expect(200)).body.data.total_price).toBe(300);
  });

  it('prices with a stored deal on the first night, and the 20% new-property promotion', async () => {
    await ctx.prisma.deal.create({
      data: {
        price: 40,
        userId: world.ownerId,
        unitId: world.dayUnitId,
        expireAt: new Date(Date.now() + 3_600_000),
      },
    });
    const deal = await calculate({}).expect(200);
    expect(deal.body.data.total_price).toBe(240);
    expect(deal.body.data.details_unit_prices[0].deal_id).toEqual(
      expect.any(String),
    );
    await ctx.prisma.deal.deleteMany({ where: { userId: world.ownerId } });

    const promotion = await ctx.prisma.longPrice.create({
      data: {
        key: 'NEW_PROPERTY_PROMOTION',
        name: 'New',
        description: 'new property',
        longPrice: 20,
        numDay: 0,
        type: 'day',
      },
    });
    await ctx.prisma.longPriceUnitPivot.create({
      data: { unitId: world.dayUnitId, longPriceId: promotion.id, price: 20 },
    });
    const promo = await calculate({}).expect(200);
    expect(promo.body.data.total_price).toBe(240);
    expect(promo.body.data.details_unit_prices[0].promotional_offer).toBe(20);
    await ctx.prisma.longPrice.delete({ where: { id: promotion.id } });
  });

  it('applies the biggest long-stay tier of the unit', async () => {
    const tier = await ctx.prisma.longPrice.create({
      data: {
        key: `E2E-TIER-${Date.now()}`,
        name: 'Week',
        description: 'week',
        longPrice: 10,
        numDay: 3,
        type: 'day',
      },
    });
    await ctx.prisma.longPriceUnitPivot.create({
      data: { unitId: world.dayUnitId, longPriceId: tier.id, price: 10 },
    });
    const res = await calculate({}).expect(200);
    expect(res.body.data.total_price).toBe(270);
    expect(res.body.data.details_unit_prices[0].long_term_offer).toBe(10);
    await ctx.prisma.longPrice.delete({ where: { id: tier.id } });
  });
});
