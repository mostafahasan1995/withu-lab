"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient } from "./data";
import {
  checkCoupon,
  checkDeal,
  checkOffer,
  COUPON_FIELDS,
  DEAL_FIELDS,
  OFFER_FIELDS,
  type PromoFieldError,
  type PromoFormState,
  type PromoValues,
} from "./promo-forms";
import { DEALS, PRICE_SECTION, removeDeal } from "./promos-data";
import {
  filtersOfPromoHref,
  MAX_BULK,
  promoHref,
  type PromoKind,
  type PromoNotice,
} from "./promos";
import { sendData, type Sent } from "./properties-data";
import { backendFailure } from "./properties-form";
import { isUuid } from "./query";

/**
 * Server actions of the pricing lists (they work without JavaScript). The backend only touches
 * the owner's own coupons, offers and deals (404 / 400 otherwise):
 * - save:   coupon addCoupon | updateCoupon/:id; offer addOffer | updateOffer/:id;
 *           deal deal/add | deal/update/:id (bodies in ./promo-forms.ts)
 * - status: updateCoupon/:id | updateOffer/:id | deal/update/:id `{ status }` (the switches)
 * - delete: POST deleteCoupons | deleteOffers `{ ids }` (one row or the selected rows);
 *           DELETE deal/:id
 * After a write the list comes back with the same filters and a notice.
 */

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const kindOf = (value: string): PromoKind | null =>
  value === "coupons" || value === "offers" || value === "deals" ? value : null;

const next = (prev: PromoFormState) => (prev.seq ?? 0) + 1;

const FORM_KEYS = ["name", "code", "usage", "unitId", "from", "to", "type", "value", "price"];

/** Back to the list the form was posted from, with a notice. */
function back(kind: PromoKind, form: FormData, locale: Locale, notice?: PromoNotice): never {
  const filters = filtersOfPromoHref(kind, form.get("back"));
  redirect(`/${locale}${promoHref(kind, filters, notice ? { notice } : {})}`);
}

/** Only the backend's texts are kept as field errors (its codes belong to other forms). */
function failureOf(sent: Extract<Sent, { ok: false }>, fields: Record<string, string>) {
  const failure = backendFailure(sent.status, sent.body, fields);
  const fieldErrors: Record<string, PromoFieldError> = {};
  for (const [field, error] of Object.entries(failure.fieldErrors ?? {})) {
    if ("text" in error) fieldErrors[field] = { text: error.text };
  }
  return { error: failure.error, message: failure.message, fieldErrors };
}

/**
 * The add / edit dialog of a list. Hidden fields: `kind`, `locale`, `back` (the list href),
 * `id` (edit: the coupon / offer id, or the running deal id), `unitId` (deal: the unit) and
 * `unitPrice` (deal: the unit price, checked again by the backend).
 */
export async function savePromoAction(
  prev: PromoFormState,
  form: FormData,
): Promise<PromoFormState> {
  const locale = localeOf(form.get("locale"));
  const kind = kindOf(text(form, "kind"));
  const id = text(form, "id") || null;
  const values: PromoValues = Object.fromEntries(
    FORM_KEYS.filter((key) => form.has(key)).map((key) => [key, text(form, key)]),
  );
  if (!kind) return { error: "invalid", values, seq: next(prev) };
  const editing = id !== null;

  let path: string;
  let body: Record<string, unknown>;
  let fields: Record<string, string>;
  if (kind === "coupons") {
    const checked = checkCoupon(values, editing);
    if (!checked.ok)
      return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq: next(prev) };
    path = editing ? `${PRICE_SECTION}/updateCoupon/${id}` : `${PRICE_SECTION}/addCoupon`;
    body = checked.body;
    fields = COUPON_FIELDS;
  } else if (kind === "offers") {
    const checked = checkOffer(values, editing);
    if (!checked.ok)
      return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq: next(prev) };
    path = editing ? `${PRICE_SECTION}/updateOffer/${id}` : `${PRICE_SECTION}/addOffer`;
    body = checked.body;
    fields = OFFER_FIELDS;
  } else {
    const unitPrice = Number.parseFloat(text(form, "unitPrice"));
    const checked = checkDeal(values, Number.isFinite(unitPrice) ? unitPrice : null);
    if (!checked.ok)
      return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq: next(prev) };
    const unitId = text(form, "unitId");
    if (!editing && !isUuid(unitId)) return { error: "not_found", values, seq: next(prev) };
    path = editing ? `${DEALS}/update/${id}` : `${DEALS}/add`;
    body = editing ? checked.body : { ...checked.body, unit_id: unitId };
    fields = DEAL_FIELDS;
  }

  if (id !== null && !isUuid(id)) return { error: "not_found", values, seq: next(prev) };
  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq: next(prev) };
  const sent = await sendData(client, "POST", path, body);
  if (!sent.ok) return { ...failureOf(sent, fields), values, seq: next(prev) };
  back(kind, form, locale, editing ? "updated" : "created");
}

/** A row's switch: `active` is the new state ("1" or "0"); `id` the coupon, offer or deal. */
export async function togglePromoAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const kind = kindOf(text(form, "kind"));
  if (!kind) redirect(`/${locale}`);
  const id = text(form, "id");
  const active = text(form, "active");
  const client = await businessClient(locale);
  if (!client || !isUuid(id) || (active !== "1" && active !== "0")) {
    back(kind, form, locale, "update_failed");
  }
  const path =
    kind === "coupons"
      ? `${PRICE_SECTION}/updateCoupon/${id}`
      : kind === "offers"
        ? `${PRICE_SECTION}/updateOffer/${id}`
        : `${DEALS}/update/${id}`;
  const sent = await sendData(client, "POST", path, {
    status: active === "1" ? "active" : "inactive",
  });
  if (sent.ok) back(kind, form, locale);
  // An offer switched back on over another active offer's period of the same unit.
  back(kind, form, locale, kind === "offers" && sent.status === 422 ? "conflict" : "update_failed");
}

/** The delete dialog's confirm button: `ids` is one id or the selected rows, comma separated. */
export async function deletePromoAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const kind = kindOf(text(form, "kind"));
  if (!kind) redirect(`/${locale}`);
  const ids = text(form, "ids")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .slice(0, MAX_BULK);
  const client = await businessClient(locale);
  if (!client || ids.length === 0 || !ids.every(isUuid)) back(kind, form, locale, "delete_failed");
  if (kind === "deals") {
    const results = await Promise.all(ids.map((id) => removeDeal(client, id)));
    back(kind, form, locale, results.every((r) => r.ok) ? "deleted" : "delete_failed");
  }
  const path = `${PRICE_SECTION}/${kind === "coupons" ? "deleteCoupons" : "deleteOffers"}`;
  const sent = await sendData(client, "POST", path, { ids });
  back(kind, form, locale, sent.ok ? "deleted" : "delete_failed");
}
