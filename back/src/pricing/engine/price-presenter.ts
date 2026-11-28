import Decimal from 'decimal.js';
import type { PriceResult, UnitPriceResult } from './price-engine';

export type ApiPrice = Record<string, unknown>;

/**
 * The old `formatFloat`: values with cents are cut (not rounded) to 2 decimals.
 * The final sums were computed before cutting, so a total can be a cent above the sum of its cut parts.
 */
export const cut = (value: Decimal): number =>
  value.toDecimalPlaces(2, Decimal.ROUND_FLOOR).toNumber();

/** `first` was an object in the old code, so `formatArray` skipped it: its prices are not cut. */
const exact = (value: Decimal): number => value.toNumber();

const flag = (value: boolean): number => (value ? 1 : 0);

function presentUnit(unit: UnitPriceResult, hourly: boolean): ApiPrice {
  const head = {
    unit_id: unit.unitId,
    title: unit.title,
    deposit: cut(unit.deposit),
  };
  const offer = unit.offer && {
    id: unit.offer.id,
    type: unit.offer.type,
    value: cut(unit.offer.value),
  };
  const tail = {
    total_unit_price_before: cut(unit.totalBefore),
    total_unit_price_after: cut(unit.totalAfter),
    services: unit.services.map((s) => ({
      name: s.name,
      price: cut(s.price),
      required: flag(s.required),
    })),
    total_unit_price: cut(unit.totalUnitPrice),
    price_after_coupon: cut(unit.afterCoupon),
    price_after_lessor_discount: cut(unit.afterOwnerDiscount),
    discount_amount: cut(unit.discountAmount),
  };
  if (hourly) {
    return {
      ...head,
      promotional_offer: cut(unit.promotionalOffer),
      offer,
      first: {
        beforePrice: exact(unit.first.beforePrice),
        afterPrice: exact(unit.first.afterPrice),
      },
      num_hours: unit.count,
      hours: {
        beforePrice: cut(unit.first.beforePrice),
        afterPrice: cut(unit.first.afterPrice),
      },
      ...tail,
    };
  }
  return {
    ...head,
    deal_id: unit.dealId,
    promotional_offer: cut(unit.promotionalOffer),
    long_term_offer: cut(unit.longTermOffer),
    offer,
    first: {
      name: unit.first.name,
      beforePrice: exact(unit.first.beforePrice),
      afterPrice: exact(unit.first.afterPrice),
    },
    num_days: unit.count,
    days: Object.fromEntries(
      Object.entries(unit.groups).map(([key, group]) => [
        key,
        {
          beforePrice: cut(group.beforePrice),
          afterPrice: cut(group.afterPrice),
          count: group.count,
          total_price_before: cut(group.beforePrice.times(group.count)),
          total_price_after: cut(group.afterPrice.times(group.count)),
        },
      ]),
    ),
    ...tail,
  };
}

/** The old response of `CalculateTheReservationPrice` (without `reservation_price_id`). */
export function presentPrice(
  result: PriceResult,
  codeCoupon: string | null,
): ApiPrice {
  const hourly = result.rentType === 'hour';
  return {
    reservation_source: result.source,
    rent_type: result.rentType,
    from: result.from,
    to: result.to,
    details_unit_prices: result.units.map((unit) => presentUnit(unit, hourly)),
    code_coupon: codeCoupon,
    final_unit_price: cut(result.priceAfterCoupon),
    lessor_discount_details: result.ownerDiscount && {
      type: result.ownerDiscount.type,
      value: cut(new Decimal(result.ownerDiscount.value)),
    },
    total_price: cut(result.totalPrice),
    final_price: cut(result.finalPrice),
    insurance: cut(result.insurance),
    tenant_commission: result.tenantCommission,
    lessor_commission: result.ownerCommission,
    state_tax: result.vat,
    tenant_commission_amount: cut(result.tenantCommissionAmount),
    lessor_commission_amount: cut(result.ownerCommissionAmount),
    state_tax_amount: cut(result.vatAmount),
    state_tax_amount_from_lessor: cut(result.vatFromOwner),
    state_tax_amount_from_withU: cut(result.vatFromWithU),
    state_tax_amount_from_withU_tenant: cut(result.vatFromWithUTenant),
    state_tax_amount_from_withU_lessor: cut(result.vatFromWithUOwner),
    partial_amount: cut(result.partialAmount),
    balance: cut(result.balance),
  };
}
