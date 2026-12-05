import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import { isUuid } from "./query";
import {
  cityOptionsOf,
  invoicesQuery,
  listPageOf,
  toWarehouseDetail,
  toWarehouseInvoice,
  toWarehouseRecord,
  warehousesQuery,
  type CityOption,
  type ListPage,
  type WarehouseDetail,
  type WarehouseFilters,
  type WarehouseInvoice,
  type WarehousesResult,
} from "./warehouses";

/** Reads of the warehouses pages (routes in ./warehouses.ts); writes are in ./warehouses-actions.ts. */

export const WAREHOUSES = "/api/v1/business/ERP/Inventory/wareHouse";

export async function getWarehouses(
  locale: Locale,
  f: WarehouseFilters,
): Promise<WarehousesResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, WAREHOUSES, warehousesQuery(f));
  const page = result.ok ? listPageOf(result.data, (raw) => toWarehouseRecord(raw, locale)) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

export type WarehouseDetailResult =
  { state: "ok"; warehouse: WarehouseDetail } | { state: "not_found" } | { state: "error" };

/** One warehouse with its products; `not_found` when it is not the owner's. Cached per request. */
export const getWarehouse = cache(
  async (locale: Locale, id: string): Promise<WarehouseDetailResult> => {
    if (!isUuid(id)) return { state: "not_found" };
    const client = await businessClient(locale);
    if (!client) return { state: "error" };
    const result = await getData(client, `${WAREHOUSES}/${id}`, "");
    if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
    const warehouse = toWarehouseDetail(result.data, locale);
    return warehouse ? { state: "ok", warehouse } : { state: "not_found" };
  },
);

export type WarehouseInvoicesResult =
  ({ state: "ok" } & ListPage<WarehouseInvoice>) | { state: "error" };

/** The sales e-invoices that sold products of the warehouse, one page. */
export async function getWarehouseInvoices(
  locale: Locale,
  id: string,
  page: number,
): Promise<WarehouseInvoicesResult> {
  const client = await businessClient(locale);
  if (!client || !isUuid(id)) return { state: "error" };
  const result = await getData(client, `${WAREHOUSES}/${id}/invoices`, invoicesQuery(page));
  const list = result.ok ? listPageOf(result.data, toWarehouseInvoice) : null;
  return list ? { state: "ok", ...list } : { state: "error" };
}

/** Cities for the city select (`translatedConfig`); empty when it fails. */
export const getCityOptions = cache(async (locale: Locale): Promise<CityOption[]> => {
  const client = await businessClient(locale);
  if (!client) return [];
  const result = await getData(client, "/api/v1/business/translatedConfig", "");
  return result.ok ? cityOptionsOf(result.data, locale) : [];
});

const TIMEOUT_MS = 8000;

/** DELETE a warehouse (soft delete): ok, or the status (0: no answer). */
export async function removeWarehouse(
  client: Client,
  id: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  try {
    const { response } = await client.DELETE("/api/v1/business/ERP/Inventory/wareHouse/{id}", {
      params: { path: { id } },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
