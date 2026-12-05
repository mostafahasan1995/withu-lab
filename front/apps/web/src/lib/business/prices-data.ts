import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData } from "./data";
import {
  pricesBackendQuery,
  toPriceList,
  toUnitPrices,
  type PriceFilters,
  type PriceListResult,
  type UnitPricesResult,
} from "./prices";
import { getWizardLookups } from "./properties-data";
import { isUuid } from "./query";

/** Routes of the unit prices (see ./prices.ts). */
export const PRICES_API = "/api/v1/business/PriceInterfaceSection";

export async function getPriceList(locale: Locale, f: PriceFilters): Promise<PriceListResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(
    client,
    `${PRICES_API}/displayAllUnitsWithPrice`,
    pricesBackendQuery(f),
  );
  return result.ok ? toPriceList(result.data, locale, f) : { state: "error" };
}

/**
 * One unit's prices and the promotions the owner can turn on. Not the owner's unit (or unknown):
 * 404 from the backend -> not found. Cached per request (the page and its metadata read it).
 */
export const getUnitPrices = cache(
  async (locale: Locale, unitId: string): Promise<UnitPricesResult> => {
    if (!isUuid(unitId)) return { state: "not_found" };
    const client = await businessClient(locale);
    if (!client) return { state: "error" };
    const [shown, lookups] = await Promise.all([
      getData(client, `${PRICES_API}/showUnitPrice/${unitId}`, ""),
      getWizardLookups(locale),
    ]);
    if (!shown.ok) return { state: shown.status === 404 ? "not_found" : "error" };
    // Without the lookups the off promotions are unknown, and saving would not list them.
    if (!lookups) return { state: "error" };
    const prices = toUnitPrices(unitId, shown.data, lookups.longPrices);
    return prices ? { state: "ok", prices } : { state: "error" };
  },
);
