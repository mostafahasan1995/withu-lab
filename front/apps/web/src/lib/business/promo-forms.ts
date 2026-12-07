import type { FormError } from "./properties-form";
import { isUuid, toDay } from "./query";

/**
 * The add / edit dialogs of coupons, offers and deals: the same checks as the backend DTOs
 * (withunew-back src/pricing/promotions/*.dto.ts) and the bodies sent.
 * - coupon: POST addCoupon `{ name, code, num_usage, type_coupon, value_coupon, from, to,
 *   status: active }`; POST updateCoupon/:id the same without `code` (the code cannot change).
 * - offer:  POST addOffer / updateOffer/:id `{ name, num_usage, unit_id, type_offer,
 *   value_offer, from, to }`. The backend refuses a period that overlaps another active offer
 *   of the unit (422 on `from`) and a fixed value above the unit price.
 * - deal:   POST deal/add `{ unit_id, price }` / deal/update/:id `{ price }`; the price must be
 *   lower than the unit price.
 * A percent value is 0..100 (a whole number on edit: the backend's update rule).
 */

export const PROMO_FIELD_CODES = [
  "required",
  "too_long",
  "integer",
  "number",
  "min",
  "too_big",
  "percent",
  "percent_integer",
  "date",
  "order",
  "below_price",
] as const;
export type PromoFieldCode = (typeof PROMO_FIELD_CODES)[number];
/** A message key of the dialog, or a backend text shown as is. */
export type PromoFieldError = { code: PromoFieldCode } | { text: string };

export type PromoFormState = {
  error?: FormError;
  /** Backend message (400 `{ message }`, already in the request language). */
  message?: string;
  fieldErrors?: Record<string, PromoFieldError>;
  values?: Record<string, string>;
  /** Changes on every answer, so the dialog is drawn again with the returned values. */
  seq?: number;
};

export type PromoValues = Record<string, string>;
type Checked<Body> =
  { ok: true; body: Body } | { ok: false; fieldErrors: Record<string, { code: PromoFieldCode }> };

const TEXT_MAX = 255;
/** Largest `Int` of the database. */
const USES_MAX = 2_147_483_647;
/** `Decimal(10, 2)` of the coupon and offer values. */
const VALUE_MAX = 99_999_999.99;
/** `Decimal(12, 2)` of the deal price. */
const PRICE_MAX = 9_999_999_999.99;
const AMOUNT = /^\d+(\.\d{1,2})?$/;

const get = (values: PromoValues, key: string) => (values[key] ?? "").trim();

function requiredText(value: string): PromoFieldCode | null {
  if (!value) return "required";
  return value.length > TEXT_MAX ? "too_long" : null;
}

function uses(value: string): PromoFieldCode | null {
  if (!value) return "required";
  if (!/^\d+$/.test(value)) return "integer";
  return Number(value) > USES_MAX ? "too_big" : null;
}

function amount(value: string, max: number): PromoFieldCode | null {
  if (!value) return "required";
  if (!AMOUNT.test(value)) return /^-/.test(value) ? "min" : "number";
  return Number(value) > max ? "too_big" : null;
}

function discount(type: string, value: string, editing: boolean): PromoFieldCode | null {
  const base = amount(value, VALUE_MAX);
  if (base || type !== "percent") return base;
  if (Number(value) > 100) return "percent";
  return editing && !/^\d+$/.test(value) ? "percent_integer" : null;
}

/** `from` / `to` days: both real days, `to` not before `from`. */
function period(values: PromoValues, errors: Record<string, { code: PromoFieldCode }>) {
  const rawFrom = get(values, "from");
  const rawTo = get(values, "to");
  const from = toDay(rawFrom);
  const to = toDay(rawTo);
  if (!from) errors.from = { code: rawFrom ? "date" : "required" };
  if (!to) errors.to = { code: rawTo ? "date" : "required" };
  if (from && to && to < from) errors.to = { code: "order" };
  return { from: from ?? "", to: to ?? "" };
}

const typeOf = (values: PromoValues) => (get(values, "type") === "percent" ? "percent" : "fixed");

function done<Body>(errors: Record<string, { code: PromoFieldCode }>, body: Body): Checked<Body> {
  return Object.keys(errors).length ? { ok: false, fieldErrors: errors } : { ok: true, body };
}

export type CouponBody = {
  name: string;
  code?: string;
  num_usage: number;
  type_coupon: "fixed" | "percent";
  value_coupon: number;
  from: string;
  to: string;
  status?: "active";
};

/** Coupon dialog values (`name, code, usage, from, to, type, value`) -> body. */
export function checkCoupon(values: PromoValues, editing: boolean): Checked<CouponBody> {
  const errors: Record<string, { code: PromoFieldCode }> = {};
  const set = (field: string, code: PromoFieldCode | null) => {
    if (code) errors[field] = { code };
  };
  const type = typeOf(values);
  set("name", requiredText(get(values, "name")));
  if (!editing) set("code", requiredText(get(values, "code")));
  set("usage", uses(get(values, "usage")));
  set("value", discount(type, get(values, "value"), editing));
  const { from, to } = period(values, errors);
  const body: CouponBody = {
    name: get(values, "name"),
    ...(editing ? {} : { code: get(values, "code") }),
    num_usage: Number(get(values, "usage")),
    type_coupon: type,
    value_coupon: Number(get(values, "value")),
    from,
    to,
    ...(editing ? {} : { status: "active" as const }),
  };
  return done(errors, body);
}

export type OfferBody = {
  name: string;
  num_usage: number;
  unit_id: string;
  type_offer: "fixed" | "percent";
  value_offer: number;
  from: string;
  to: string;
};

/** Offer dialog values (`name, usage, unitId, from, to, type, value`) -> body. */
export function checkOffer(values: PromoValues, editing: boolean): Checked<OfferBody> {
  const errors: Record<string, { code: PromoFieldCode }> = {};
  const set = (field: string, code: PromoFieldCode | null) => {
    if (code) errors[field] = { code };
  };
  const type = typeOf(values);
  const unitId = get(values, "unitId");
  set("name", requiredText(get(values, "name")));
  set("usage", uses(get(values, "usage")));
  if (!isUuid(unitId)) set("unitId", "required");
  set("value", discount(type, get(values, "value"), editing));
  const { from, to } = period(values, errors);
  return done(errors, {
    name: get(values, "name"),
    num_usage: Number(get(values, "usage")),
    unit_id: unitId,
    type_offer: type,
    value_offer: Number(get(values, "value")),
    from,
    to,
  });
}

/** Deal dialog value (`price`) -> `{ price }`; lower than the unit price when it is known. */
export function checkDeal(
  values: PromoValues,
  unitPrice: number | null,
): Checked<{ price: number }> {
  const errors: Record<string, { code: PromoFieldCode }> = {};
  const value = get(values, "price");
  const code = amount(value, PRICE_MAX);
  if (code) errors.price = { code };
  else if (unitPrice !== null && Number(value) >= unitPrice) errors.price = { code: "below_price" };
  return done(errors, { price: Number(value) });
}

/** Backend keys -> dialog fields. */
export const COUPON_FIELDS = {
  name: "name",
  code: "code",
  num_usage: "usage",
  type_coupon: "type",
  value_coupon: "value",
  from: "from",
  to: "to",
};
export const OFFER_FIELDS = {
  name: "name",
  num_usage: "usage",
  unit_id: "unitId",
  type_offer: "type",
  value_offer: "value",
  from: "from",
  to: "to",
};
export const DEAL_FIELDS = { price: "price", unit_id: "price" };
