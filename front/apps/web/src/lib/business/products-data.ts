import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import { getAccountOptions } from "./hr-records-data";
import { isRow, totalOf } from "./map";
import { LOOKUP_API, lookupPageOf } from "./product-settings";
import {
  PRODUCTS_API,
  PRODUCTS_IMPORT_API,
  isProductId,
  productPageOf,
  productsQuery,
  toProductRow,
  type ProductChoices,
  type ProductFilters,
  type ProductOption,
  type ProductResult,
  type ProductRow,
} from "./products";
import type { Sent } from "./properties-data";
import { taxOptionsOf } from "./purchases";
import { WAREHOUSES } from "./warehouses-data";

/**
 * The owner's products, read with the signed-in owner's token (routes in ./products.ts). Writes
 * are the server actions in ./products-actions.ts.
 */

const TIMEOUT_MS = 8000;
/** Most rows the backend returns per page: the dialog's selects list up to 100 of each. */
const MAX_PER_PAGE = 100;
const TAXES = "/api/v1/business/taxes";

export async function getProducts(locale: Locale, f: ProductFilters): Promise<ProductResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  // The products page, plus the owner's warehouse count for the card header ("N مستودعات").
  const [result, warehouses] = await Promise.all([
    getData(client, PRODUCTS_API, productsQuery(f)),
    getData(client, WAREHOUSES, "page=1&per_page=1"),
  ]);
  const page = result.ok ? productPageOf(result.data) : null;
  if (!page) return { state: "error" };
  const warehousesCount = warehouses.ok ? (totalOf(warehouses.data) ?? 0) : 0;
  return { state: "ok", ...page, warehousesCount };
}

/** One product of the owner (`GET product/:id` answers `null` for another owner's or a deleted one). */
export const getProduct = cache(async (locale: Locale, id: string): Promise<ProductRow | null> => {
  if (!isProductId(id)) return null;
  const client = await businessClient(locale);
  if (!client) return null;
  const result = await getData(client, `${PRODUCTS_API}/${id}`, "");
  return result.ok ? toProductRow(result.data) : null;
});

const rowsOf = (body: unknown): unknown[] =>
  isRow(body) && Array.isArray(body.data) ? body.data : Array.isArray(body) ? body : [];

const named = (body: unknown): ProductOption[] =>
  rowsOf(body).flatMap((raw) => {
    if (!isRow(raw) || typeof raw.id !== "string") return [];
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    return [{ value: raw.id, label: name || raw.id }];
  });

/**
 * Everything the add / edit dialog picks from: the owner's units, categories, brands and
 * warehouses (first 100 of each), the shared taxes and the chart of accounts; null when a list
 * cannot be read.
 */
export const getProductChoices = cache(async (locale: Locale): Promise<ProductChoices | null> => {
  const client = await businessClient(locale);
  if (!client) return null;
  const page = `page=1&per_page=${MAX_PER_PAGE}`;
  const [units, categories, brands, warehouses, taxes, accounts, products] = await Promise.all([
    getData(client, LOOKUP_API.units, page),
    getData(client, LOOKUP_API.categories, page),
    getData(client, LOOKUP_API.brands, page),
    getData(client, WAREHOUSES, page),
    getData(client, TAXES, ""),
    getAccountOptions(locale),
    getData(client, PRODUCTS_API, page),
  ]);
  if (!units.ok || !categories.ok || !brands.ok || !warehouses.ok || !taxes.ok) return null;
  const lookups = (body: unknown) => lookupPageOf(body)?.rows ?? [];
  return {
    units: lookups(units.data).map((row) => ({
      value: row.id,
      label: row.symbol && row.symbol !== row.name ? `${row.name} (${row.symbol})` : row.name,
    })),
    categories: lookups(categories.data).map((row) => ({ value: row.id, label: row.name })),
    brands: lookups(brands.data).map((row) => ({ value: row.id, label: row.name || row.id })),
    warehouses: named(warehouses.data),
    taxes: taxOptionsOf(taxes.data).map((tax) => ({
      value: tax.id,
      label: `${tax.label} (${Number(tax.rate)}%)`,
    })),
    accounts: accounts.map((account) => ({ value: account.id, label: account.label })),
    // The owner's products, to pick the components of a combined product (best-effort: an empty
    // list just means the combined-components dropdown has no options yet).
    products: products.ok
      ? (productPageOf(products.data)?.rows ?? []).map((row) => ({
          value: row.id,
          label: row.name || row.id,
        }))
      : [],
  };
});

/**
 * POST `importProduct` with the picked `.xlsx` as multipart field `file` (openapi-fetch sends
 * FormData as it is). The envelope's `data`, or the status and error body (0: no answer).
 */
export async function importProducts(client: Client, file: File): Promise<Sent> {
  const body = new FormData();
  body.set("file", file, file.name || "products.xlsx");
  try {
    const { data, error, response } = await client.POST(
      PRODUCTS_IMPORT_API as "/api/v1/business/property/add",
      { body: body as never, signal: AbortSignal.timeout(30_000) },
    );
    const ok: unknown = data;
    if (response.ok) return { ok: true, data: isRow(ok) ? ok.data : null };
    return { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/** DELETE `product/:id`: ok, or the status and error body (0: no answer). */
export async function removeProduct(client: Client, id: string): Promise<Sent> {
  try {
    // Swagger types the path with its parameters; the id is in the path here.
    const { error, response } = await client.DELETE(
      `${PRODUCTS_API}/${encodeURIComponent(id)}` as "/api/v1/business/deal/{id}",
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    return response.ok
      ? { ok: true, data: null }
      : { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}
