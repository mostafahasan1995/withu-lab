import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import {
  toCouponRow,
  toDealRow,
  toOfferRow,
  unitOptionsOf,
  type CouponRow,
  type DealRow,
  type OfferRow,
  type UnitOption,
} from "./promo-rows";
import { promoListQuery, promoPageOf, type PromoFilters, type PromoResult } from "./promos";

/**
 * The pricing lists, read with the signed-in owner's token (routes in ./promo-rows.ts). Writes
 * are the server actions in ./promos-actions.ts.
 */

export const PRICE_SECTION = "/api/v1/business/PriceInterfaceSection";
export const DEALS = "/api/v1/business/deal";

async function list<Row>(
  locale: Locale,
  path: string,
  query: string,
  toRow: (raw: unknown) => Row | null,
): Promise<PromoResult<Row>> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, path, query);
  const page = result.ok ? promoPageOf(result.data, toRow) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

export const getCoupons = (locale: Locale, f: PromoFilters): Promise<PromoResult<CouponRow>> =>
  list(
    locale,
    `${PRICE_SECTION}/indexCouponWithFiltersAndSearch`,
    promoListQuery(f, "code"),
    toCouponRow,
  );

export const getOffers = (locale: Locale, f: PromoFilters): Promise<PromoResult<OfferRow>> =>
  list(
    locale,
    `${PRICE_SECTION}/indexOfferWithFiltersAndSearch`,
    promoListQuery(f, "search"),
    toOfferRow,
  );

export const getDealUnits = (locale: Locale, f: PromoFilters): Promise<PromoResult<DealRow>> =>
  list(locale, `${DEALS}/units`, promoListQuery(f, "search"), toDealRow);

/** The owner's units for the offer form (`getUnitsForBusiness`); empty when it fails. */
export const getOfferUnits = cache(async (locale: Locale): Promise<UnitOption[]> => {
  const client = await businessClient(locale);
  if (!client) return [];
  const result = await getData(client, `${PRICE_SECTION}/getUnitsForBusiness`, "");
  return result.ok ? unitOptionsOf(result.data) : [];
});

const TIMEOUT_MS = 8000;

/** DELETE a deal (soft delete on the backend): ok, or the status (0: no answer). */
export async function removeDeal(
  client: Client,
  id: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  try {
    // Swagger types the optional `{id?}` path without parameters; the id is in the path here.
    const { response } = await client.DELETE(
      `${DEALS}/${encodeURIComponent(id)}` as "/api/v1/business/deal/{id}",
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
