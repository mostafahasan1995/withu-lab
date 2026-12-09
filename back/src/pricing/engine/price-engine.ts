import Decimal from 'decimal.js';
import { money } from '../../common/money';

export type RentKind = 'day' | 'hour';
export type DiscountKind = 'fixed' | 'percent';
export type ReservationSource = 'with_u' | 'reception';

export const NEW_PROPERTY_PROMOTION_PERCENT = 20;
export const TENANT_COMMISSION_PERCENT = 2;
export const OWNER_COMMISSION_PERCENT = 10;
export const VAT_PERCENT = 15;

/** A discount as the old code kept it: a fixed amount or a percent. */
export interface Discount {
  type: DiscountKind;
  value: Decimal.Value;
}

export interface OfferInput extends Discount {
  id: string;
}

export interface ServiceInput {
  name: string | null;
  price: Decimal.Value;
  required: boolean;
}

export interface LongStayTier {
  numDay: number;
  /** Percent taken off every night. */
  percent: Decimal.Value;
}

/** Everything the engine needs to know about one unit (loaded by the caller). */
export interface UnitPricingInput {
  unitId: string;
  title: string | null;
  /** Deposit percent of the unit. */
  deposit: Decimal.Value;
  /** Normal night price, or the hour price. */
  basePrice: Decimal.Value;
  /** Thursday, Friday and Saturday prices, keyed by lower-case day name. */
  weekendPrices: Partial<Record<string, Decimal.Value>>;
  /**
   * Prices of single dates (`Y-m-d`) from the business calendar. A date's price replaces the
   * weekend and base price of its night (day bookings) or of each of its hours (hour bookings);
   * the discounts below still apply on top. None (or empty): prices as before.
   */
  dayPrices?: Partial<Record<string, Decimal.Value>>;
  /** Active deal (day bookings only). */
  deal: { id: string; price: Decimal.Value } | null;
  /** The unit opted in to the new-property promotion and has at most 2 bookings. */
  newPropertyPromotion: boolean;
  /** Long-stay tiers (day bookings only). */
  longStay: LongStayTier[];
  offer: OfferInput | null;
  /** Required services plus the optional ones the guest chose. */
  services: ServiceInput[];
}

export interface PriceInput {
  rentType: RentKind;
  source: ReservationSource;
  /** `Y-m-d` for days, `Y-m-d H:i:s` for hours. */
  from: string;
  to: string;
  /** Reception bookings charge VAT only when true. */
  taxRate: boolean;
  units: UnitPricingInput[];
  coupon: Discount | null;
  ownerDiscount: Discount | null;
  insurance: Decimal.Value;
}

export interface DayGroup {
  beforePrice: Decimal;
  afterPrice: Decimal;
  count: number;
}

export interface UnitPriceResult {
  unitId: string;
  title: string | null;
  deposit: Decimal;
  dealId: string | null;
  promotionalOffer: Decimal;
  longTermOffer: Decimal;
  offer: { id: string; type: DiscountKind; value: Decimal } | null;
  first: { name: string | null; beforePrice: Decimal; afterPrice: Decimal };
  /** Number of nights or hours. */
  count: number;
  /**
   * Day bookings: price groups (`deal`, `thursday`, `friday`, `saturday`, `other_days`); a night
   * priced by a date price is a group of its own, keyed by its date (`Y-m-d`).
   */
  groups: Record<string, DayGroup>;
  totalBefore: Decimal;
  totalAfter: Decimal;
  services: { name: string | null; price: Decimal; required: boolean }[];
  totalUnitPrice: Decimal;
  afterCoupon: Decimal;
  afterOwnerDiscount: Decimal;
  discountAmount: Decimal;
}

export interface PriceResult {
  source: ReservationSource;
  rentType: RentKind;
  from: string;
  /** Last night (days) or last hour (hours): the old response returned `to` minus one unit. */
  to: string;
  units: UnitPriceResult[];
  /** The owner discount with a fixed amount already split across the units. */
  ownerDiscount: Discount | null;
  priceAfterCoupon: Decimal;
  /** Price after the owner discount, before commission and VAT. */
  totalPrice: Decimal;
  finalPrice: Decimal;
  insurance: Decimal;
  tenantCommission: number;
  ownerCommission: number;
  vat: number;
  tenantCommissionAmount: Decimal;
  ownerCommissionAmount: Decimal;
  vatAmount: Decimal;
  vatFromOwner: Decimal;
  vatFromWithU: Decimal;
  vatFromWithUTenant: Decimal;
  vatFromWithUOwner: Decimal;
  partialAmount: Decimal;
  balance: Decimal;
}

/** The dates give no night or hour to price (the old code failed with a 500). */
export class EmptyPeriodError extends Error {}

const ZERO = new Decimal(0);
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const DAY_NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];
const WEEKEND_GROUPS = ['thursday', 'friday', 'saturday'];

const pad = (n: number) => String(n).padStart(2, '0');
const utcMs = (text: string) => Date.parse(`${text.replace(' ', 'T')}Z`);
const dateText = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const dateTimeText = (ms: number) => {
  const d = new Date(ms);
  const time = [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()];
  return `${dateText(ms)} ${time.map(pad).join(':')}`;
};

const percentOff = (price: Decimal, rate: Decimal.Value): Decimal =>
  price.minus(price.times(rate).div(100));
const atLeastZero = (price: Decimal): Decimal =>
  price.isNegative() ? ZERO : price;

function applyDiscount(price: Decimal, discount: Discount): Decimal {
  return discount.type === 'fixed'
    ? price.minus(discount.value)
    : percentOff(price, discount.value);
}

/** A night (weekday name) or an hour (no name) to price, with its date (`Y-m-d`). */
interface Slot {
  name: string | null;
  date: string;
}

/** The nights from `from` to `to - 1 day`. */
function nightsOf(from: string, to: string): Slot[] {
  const start = utcMs(from);
  const count = Math.round((utcMs(to) - start) / DAY_MS);
  if (!(count >= 1)) {
    throw new EmptyPeriodError();
  }
  return Array.from({ length: count }, (_, i) => {
    const ms = start + i * DAY_MS;
    return { name: DAY_NAMES[new Date(ms).getUTCDay()], date: dateText(ms) };
  });
}

/** The hours from `from` to `to - 1 hour`, stepping one hour. */
function hoursOf(from: string, to: string): Slot[] {
  const start = utcMs(from);
  const span = utcMs(to) - HOUR_MS - start;
  if (!(span >= 0)) {
    throw new EmptyPeriodError();
  }
  return Array.from({ length: Math.floor(span / HOUR_MS) + 1 }, (_, i) => ({
    name: null,
    date: dateText(start + i * HOUR_MS),
  }));
}

/** The biggest long-stay tier that fits in the nights, or 0. */
function longStayPercent(tiers: LongStayTier[], nights: number): Decimal {
  const fitting = tiers
    .filter((tier) => tier.numDay !== 0 && tier.numDay <= nights)
    .sort((a, b) => b.numDay - a.numDay);
  return fitting.length ? money(fitting[0].percent) : ZERO;
}

interface Rates {
  promotional: boolean;
  longTerm: Decimal;
  offer: OfferInput | null;
}

/** Price of one night or hour: the first of promotion, long stay, offer. */
function discountedRate(rates: Rates, price: Decimal): Decimal {
  if (rates.promotional) {
    return atLeastZero(percentOff(price, NEW_PROPERTY_PROMOTION_PERCENT));
  }
  if (rates.longTerm.greaterThan(0)) {
    return atLeastZero(percentOff(price, rates.longTerm));
  }
  if (rates.offer) {
    return atLeastZero(applyDiscount(price, rates.offer));
  }
  return atLeastZero(price);
}

function groupDays(
  slots: Slot[],
  datePriced: boolean[],
  before: Decimal[],
  after: Decimal[],
  hasDeal: boolean,
): Record<string, DayGroup> {
  const groups: Record<string, DayGroup> = {};
  slots.forEach(({ name, date }, i) => {
    let key = WEEKEND_GROUPS.includes(name ?? '')
      ? (name as string)
      : 'other_days';
    if (datePriced[i]) {
      key = date;
    }
    if (i === 0 && hasDeal) {
      key = 'deal';
    }
    if (groups[key]) {
      groups[key].count += 1;
    } else {
      groups[key] = { beforePrice: before[i], afterPrice: after[i], count: 1 };
    }
  });
  return groups;
}

function priceUnit(
  input: UnitPricingInput,
  rentType: RentKind,
  from: string,
  to: string,
  coupon: Discount | null,
  ownerDiscount: Discount | null,
): UnitPriceResult {
  const base = money(input.basePrice);
  const day = rentType === 'day';
  const slots = day ? nightsOf(from, to) : hoursOf(from, to);
  const count = slots.length;
  // A date price first, then the weekend price of the night, then the base price.
  const datePrices = slots.map(({ date }) => input.dayPrices?.[date]);
  const before = slots.map(({ name }, i) => {
    const datePrice = datePrices[i];
    if (datePrice !== undefined) {
      return money(datePrice);
    }
    const weekend = name ? input.weekendPrices[name] : undefined;
    return weekend === undefined ? base : money(weekend);
  });

  const deal = day ? input.deal : null;
  const rates: Rates = {
    promotional: input.newPropertyPromotion,
    longTerm: day ? longStayPercent(input.longStay, count) : ZERO,
    offer: input.offer,
  };
  // Reported values: the old code zeroed the discounts that lost, but only
  // when at least one night went through the discount order.
  let promotionalOffer = rates.promotional
    ? new Decimal(NEW_PROPERTY_PROMOTION_PERCENT)
    : ZERO;
  let longTermOffer =
    day && input.longStay.some((t) => t.numDay !== 0) ? rates.longTerm : ZERO;
  let offer = input.offer;
  const discountedNights = deal ? count - 1 : count;
  if (discountedNights > 0) {
    if (rates.promotional) {
      longTermOffer = ZERO;
      offer = null;
    } else if (rates.longTerm.greaterThan(0)) {
      offer = null;
    }
  }
  promotionalOffer = rates.promotional ? promotionalOffer : ZERO;

  // A deal fixes the price of the first night only.
  const after = before.map((price, i) =>
    i === 0 && deal
      ? atLeastZero(money(deal.price))
      : discountedRate(rates, price),
  );

  const totalBefore = before.reduce((a, b) => a.plus(b), ZERO);
  const totalAfter = after.reduce((a, b) => a.plus(b), ZERO);
  const services = input.services.map((s) => ({
    name: s.name,
    price: money(s.price),
    required: s.required,
  }));
  const servicesTotal = services.reduce((a, s) => a.plus(s.price), ZERO);
  const totalUnitPrice = totalAfter.plus(servicesTotal);
  const afterCoupon = coupon
    ? atLeastZero(applyDiscount(totalUnitPrice, coupon))
    : totalUnitPrice;
  // A percent owner discount was never floored in the old code (it cannot go below 0 anyway).
  const afterOwner = ownerDiscount
    ? ownerDiscount.type === 'fixed'
      ? atLeastZero(applyDiscount(afterCoupon, ownerDiscount))
      : applyDiscount(afterCoupon, ownerDiscount)
    : afterCoupon;

  return {
    unitId: input.unitId,
    title: input.title,
    deposit: money(input.deposit),
    dealId: deal ? deal.id : null,
    promotionalOffer,
    longTermOffer,
    offer: offer
      ? { id: offer.id, type: offer.type, value: money(offer.value) }
      : null,
    first: {
      name: slots[0].name,
      beforePrice: before[0],
      afterPrice: after[0],
    },
    count,
    groups: day
      ? groupDays(
          slots,
          datePrices.map((price) => price !== undefined),
          before,
          after,
          !!deal,
        )
      : {},
    totalBefore,
    totalAfter,
    services,
    totalUnitPrice,
    afterCoupon,
    afterOwnerDiscount: afterOwner,
    discountAmount: totalBefore.plus(servicesTotal).minus(afterOwner),
  };
}

/** A fixed discount is split equally across the units; a percent applies to each. */
function perUnit(discount: Discount | null, units: number): Discount | null {
  return discount && discount.type === 'fixed'
    ? { type: 'fixed', value: money(discount.value).div(units) }
    : discount;
}

/**
 * The reservation price (port of the old `PriceCalculator`). Pure: all data comes in `input`.
 * Amounts stay exact decimals; only the response presenter truncates to 2 decimals.
 */
export function calculatePrice(input: PriceInput): PriceResult {
  const coupon = perUnit(input.coupon, input.units.length);
  const ownerDiscount = perUnit(input.ownerDiscount, input.units.length);
  const day = input.rentType === 'day';
  const lastTo = (day ? dateText : dateTimeText)(
    utcMs(input.to) - (day ? DAY_MS : HOUR_MS),
  );

  const units = input.units.map((unit) =>
    priceUnit(
      unit,
      input.rentType,
      input.from,
      input.to,
      coupon,
      ownerDiscount,
    ),
  );
  const sumOf = (pick: (u: UnitPriceResult) => Decimal) =>
    units.reduce((a, u) => a.plus(pick(u)), ZERO);
  const priceAfterCoupon = sumOf((u) => u.afterCoupon);
  const price = sumOf((u) => u.afterOwnerDiscount);

  const reception = input.source === 'reception';
  const tenantCommission = reception ? 0 : TENANT_COMMISSION_PERCENT;
  const ownerCommission = reception ? 0 : OWNER_COMMISSION_PERCENT;
  const vat = reception && !input.taxRate ? 0 : VAT_PERCENT;
  const vatOf = (amount: Decimal) => amount.times(vat).div(100);

  const tenantCommissionAmount = price.times(tenantCommission).div(100);
  // The owner commission is taken out of a price that already includes it.
  const ownerCommissionAmount = price.minus(
    price.div(new Decimal(ownerCommission).div(100).plus(1)),
  );
  const vatAmount = vatOf(price.plus(tenantCommissionAmount));
  const vatFromWithUTenant = vatOf(tenantCommissionAmount);
  const deposit = units.reduce((total, u) => {
    const withVat = u.afterOwnerDiscount.plus(vatOf(u.afterOwnerDiscount));
    return total.plus(withVat.times(u.deposit).div(100));
  }, ZERO);
  const partialAmount = deposit
    .plus(tenantCommissionAmount)
    .plus(vatFromWithUTenant);
  const finalPrice = price.plus(tenantCommissionAmount).plus(vatAmount);

  return {
    source: input.source,
    rentType: input.rentType,
    from: input.from,
    to: lastTo,
    units,
    ownerDiscount,
    priceAfterCoupon,
    totalPrice: price,
    finalPrice,
    insurance: money(input.insurance),
    tenantCommission,
    ownerCommission,
    vat,
    tenantCommissionAmount,
    ownerCommissionAmount,
    vatAmount,
    vatFromOwner: vatOf(price.minus(ownerCommissionAmount)),
    vatFromWithU: vatOf(tenantCommissionAmount.plus(ownerCommissionAmount)),
    vatFromWithUTenant,
    vatFromWithUOwner: vatOf(ownerCommissionAmount),
    partialAmount,
    balance: finalPrice.minus(partialAmount),
  };
}
