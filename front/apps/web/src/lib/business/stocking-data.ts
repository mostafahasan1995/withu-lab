import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import { getAccountOptions } from "./hr-records-data";
import type { AccountOption } from "./hr-records-rows";
import { isUuid } from "./query";
import {
  STOCKING_API,
  stockingProductsOf,
  stockingsPageOf,
  toStockingDetails,
  warehouseOptionsOf,
  type Option,
  type StockingDetails,
  type StockingFilters,
  type StockingProduct,
  type StockingResult,
} from "./stocking";

/** Reads of the stock-count pages (routes in ./stocking.ts); writes are in ./stocking-actions.ts. */

const WAREHOUSES = "/api/v1/business/ERP/Inventory/wareHouse";
const PRODUCTS = "/api/v1/business/ERP/Inventory/product";
/** Most warehouses the select lists (the backend's largest page). */
const WAREHOUSES_MAX = 100;
const TIMEOUT_MS = 8000;

/** The owner's counts (all at once); the search and status filter are applied in memory. */
export async function getStockings(
  locale: Locale,
  f: StockingFilters,
): Promise<StockingResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, STOCKING_API, "");
  return result.ok ? { state: "ok", ...stockingsPageOf(result.data, f) } : { state: "error" };
}

export type StockingDetailResult =
  { state: "ok"; stocking: StockingDetails } | { state: "not_found" } | { state: "error" };

/** One count with its lines; `not_found` when it is not the owner's. Cached per request. */
export const getStocking = cache(
  async (locale: Locale, id: string): Promise<StockingDetailResult> => {
    if (!isUuid(id)) return { state: "not_found" };
    const client = await businessClient(locale);
    if (!client) return { state: "error" };
    const result = await getData(client, `${STOCKING_API}/${id}`, "");
    if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
    const stocking = result.data === null ? null : toStockingDetails(result.data);
    return stocking ? { state: "ok", stocking } : { state: "not_found" };
  },
);

export type StockingLookups = {
  warehouses: Option[];
  accounts: AccountOption[];
  products: StockingProduct[];
};

/** Everything the create form picks from; null when a list cannot be read. */
export const getStockingLookups = cache(
  async (locale: Locale): Promise<StockingLookups | null> => {
    const client = await businessClient(locale);
    if (!client) return null;
    // Without `per_page` the products answer every row; warehouses need a big page.
    const [warehouses, products, accounts] = await Promise.all([
      getData(client, WAREHOUSES, `per_page=${WAREHOUSES_MAX}`),
      getData(client, PRODUCTS, ""),
      getAccountOptions(locale),
    ]);
    if (!warehouses.ok || !products.ok) return null;
    return {
      warehouses: warehouseOptionsOf(warehouses.data),
      accounts,
      products: stockingProductsOf(products.data),
    };
  },
);

/** POST a stock count as multipart (the image and the product lines); the body is built by the form. */
export async function createStocking(
  client: Client,
  body: FormData,
): Promise<{ ok: true } | { ok: false; status: number; body: unknown }> {
  try {
    // openapi-fetch sends FormData as-is with its multipart boundary.
    const { error, response } = await client.POST(STOCKING_API as "/api/v1/business/property/add", {
      body: body as never,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? { ok: true } : { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/** PATCH `stocking/:id/approve`: ok, or the status (0: no answer; 400: already approved). */
export async function approveStocking(
  client: Client,
  id: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  // Swagger has no schema for this action route; call PATCH with the id in the path.
  const patch = client.PATCH as unknown as (
    path: string,
    init: { signal: AbortSignal },
  ) => Promise<{ response: Response }>;
  try {
    const { response } = await patch(`${STOCKING_API}/${encodeURIComponent(id)}/approve`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

/** DELETE a count: ok, or the status (0: no answer). */
export async function removeStocking(
  client: Client,
  id: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  try {
    const { response } = await client.DELETE(
      `${STOCKING_API}/${encodeURIComponent(id)}` as "/api/v1/business/deal/{id}",
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
