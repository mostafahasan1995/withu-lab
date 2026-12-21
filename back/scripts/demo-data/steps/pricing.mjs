// Coupons, offers and last-minute deals of the business's units.
import { dataOf } from '../client.mjs';
import { day, ensureEach, indexBy, norm } from '../context.mjs';
import { COUPONS, DEALS, OFFERS } from '../data.mjs';
import { loadUnits } from './catalog.mjs';

export async function promotions(ctx) {
  await loadUnits(ctx);

  const coupons = await ctx.list(
    'business/PriceInterfaceSection/indexCouponWithFiltersAndSearch',
  );
  await ensureEach(ctx, 'coupons', COUPONS, {
    keyOf: (coupon) => coupon.code,
    existing: indexBy(coupons, (row) => row.code),
    create: async (coupon) => {
      const row = dataOf(
        await ctx.post('business/PriceInterfaceSection/addCoupon', {
          ...coupon,
          from: day(coupon.from),
          to: day(coupon.to),
        }),
      );
      return { id: row?.id, code: coupon.code };
    },
  });

  const offers = await ctx.list(
    'business/PriceInterfaceSection/indexOfferWithFiltersAndSearch',
  );
  await ensureEach(ctx, 'offers', OFFERS, {
    keyOf: (offer) => offer.name,
    existing: indexBy(offers, (row) => row.name),
    create: async (offer) => {
      const unitId = ctx.refs.units[offer.unit];
      if (!unitId) throw new Error(`unit ${offer.unit} missing`);
      const { unit, ...fields } = offer;
      const row = dataOf(
        await ctx.post('business/PriceInterfaceSection/addOffer', {
          ...fields,
          unit_id: unitId,
          from: day(offer.from),
          to: day(offer.to),
        }),
      );
      return { id: row?.id, name: offer.name, unit };
    },
  });

  const deals = await ctx.list('business/deal');
  const dealOf = (unitId) =>
    deals.find((row) => (row.unit_id ?? row.unit?.id) === unitId)?.id;
  await ensureEach(ctx, 'deals', DEALS, {
    keyOf: (deal) => deal.unit,
    existing: new Map(
      DEALS.filter((d) => dealOf(ctx.refs.units[d.unit])).map((d) => [
        norm(d.unit),
        dealOf(ctx.refs.units[d.unit]),
      ]),
    ),
    create: async (deal) => {
      const unitId = ctx.refs.units[deal.unit];
      if (!unitId) throw new Error(`unit ${deal.unit} missing`);
      const row = dataOf(
        await ctx.post('business/deal/add', {
          unit_id: unitId,
          price: deal.price,
        }),
      );
      return { id: row?.id, unit: deal.unit, price: deal.price };
    },
  });
}
