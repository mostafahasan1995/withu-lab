import { isRow, str } from "./map";
import { amountOf, discountTypeOf, readableNumber, wholeOf, type DiscountType } from "./promos";

/**
 * Rows of the pricing lists, from the backend (withunew-back, every route scoped to the
 * signed-in owner):
 * - coupons: `GET business/PriceInterfaceSection/indexCouponWithFiltersAndSearch`
 *   (`code`, `status`, `sort`, pages). `num_usage` is the number of uses allowed and
 *   `remaining_usage` the number already taken (see the backend's PromotionUsageService), so
 *   the uses left are `num_usage - remaining_usage`.
 * - offers: `GET business/PriceInterfaceSection/indexOfferWithFiltersAndSearch`
 *   (`search` = offer number or name, `status`, `sort`, pages), each with its unit and property.
 * - deals: `GET business/deal/units` (`search`, `status`, `sort`, pages): the owner's day-rented
 *   units that can get a deal, each with its running deal (`latest_deal`, until noon).
 */

export type CouponRow = {
  id: string;
  /** `unique_id`: the readable number (`#12`), or null for old rows. */
  number: string | null;
  name: string;
  code: string;
  /** Uses allowed (`num_usage`). */
  usage: number;
  /** Uses left: allowed minus taken. */
  remaining: number;
  type: DiscountType;
  value: number;
  /** `YYYY-MM-DD`. */
  from: string | null;
  to: string | null;
  active: boolean;
};

export type OfferRow = Omit<CouponRow, "code"> & {
  unitId: string | null;
  unitName: string | null;
  propertyName: string | null;
};

export type RunningDeal = {
  id: string;
  number: string | null;
  price: number | null;
  /** End of the deal, app time (`YYYY-MM-DD HH:MM:SS`, Asia/Riyadh). */
  expireAt: string | null;
  active: boolean;
};

/** A unit that can get a deal, with its running deal (if any). */
export type DealRow = {
  unitId: string;
  unitNumber: string | null;
  unitName: string;
  /** The unit's night price. */
  price: number | null;
  deal: RunningDeal | null;
};

const text = (v: unknown) => (typeof v === "string" ? v : "");
const day = (v: unknown) => {
  const value = str(v);
  return value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
};

export function toCouponRow(raw: unknown): CouponRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const usage = wholeOf(raw.num_usage);
  return {
    id,
    number: readableNumber(raw.unique_id),
    name: text(raw.name),
    code: text(raw.code),
    usage,
    remaining: Math.max(usage - wholeOf(raw.remaining_usage), 0),
    type: discountTypeOf(raw.type_coupon),
    value: amountOf(raw.value_coupon) ?? 0,
    from: day(raw.from),
    to: day(raw.to),
    active: raw.status === "active",
  };
}

export function toOfferRow(raw: unknown): OfferRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const usage = wholeOf(raw.num_usage);
  const unit = isRow(raw.unit) ? raw.unit : null;
  const property = unit && isRow(unit.property) ? unit.property : null;
  return {
    id,
    number: readableNumber(raw.unique_id),
    name: text(raw.name),
    usage,
    remaining: Math.max(usage - wholeOf(raw.remaining_usage), 0),
    type: discountTypeOf(raw.type_offer),
    value: amountOf(raw.value_offer) ?? 0,
    from: day(raw.from),
    to: day(raw.to),
    active: raw.status === "active",
    unitId: str(raw.unit_id) ?? (unit ? str(unit.id) : null),
    unitName: unit ? str(unit.title) : null,
    propertyName: property ? str(property.name) : null,
  };
}

function toRunningDeal(raw: unknown): RunningDeal | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  return {
    id,
    number: readableNumber(raw.unique_id),
    price: amountOf(raw.price),
    expireAt: str(raw.expire_at),
    active: raw.status === "active",
  };
}

export function toDealRow(raw: unknown): DealRow | null {
  if (!isRow(raw)) return null;
  const unitId = str(raw.id);
  if (!unitId) return null;
  return {
    unitId,
    unitNumber: readableNumber(raw.unique_id),
    unitName: text(raw.title),
    price: isRow(raw.price) ? amountOf(raw.price.price) : null,
    deal: toRunningDeal(raw.latest_deal),
  };
}

/** `{ id, title }` of `getUnitsForBusiness` (the offer form's unit list). */
export type UnitOption = { id: string; title: string };

export function unitOptionsOf(data: unknown): UnitOption[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((raw) => {
    if (!isRow(raw)) return [];
    const id = str(raw.id);
    return id ? [{ id, title: str(raw.title) ?? id }] : [];
  });
}

/** `YYYY-MM-DD HH:MM:SS` in app time (UTC+3, no daylight saving) -> epoch ms, or null. */
export function appTimeMs(value: string | null): number | null {
  const match = value ? /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(value) : null;
  if (!match) return null;
  const ms = Date.parse(`${match[1]}T${match[2]}+03:00`);
  return Number.isNaN(ms) ? null : ms;
}

/** Time left until `end` as `HH:MM:SS` (hours may pass 24); `00:00:00` once it is over. */
export function countdown(endMs: number | null, nowMs: number): string {
  const left = endMs === null ? 0 : Math.max(0, Math.floor((endMs - nowMs) / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(left / 3600))}:${pad(Math.floor((left % 3600) / 60))}:${pad(left % 60)}`;
}
