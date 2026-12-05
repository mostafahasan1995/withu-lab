import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import { getAccountOptions } from "./hr-records-data";
import {
  INVOICES_API,
  invoicesPageOf,
  invoicesQuery,
  parentOptionsOf,
  paymentTermOptionsOf,
  productOptionsOf,
  taxOptionsOf,
  toInvoiceDetails,
  type InvoiceDetails,
  type InvoiceFilters,
  type InvoiceKind,
  type InvoicesResult,
  type ParentOption,
  type ProductOption,
  type PurchaseLookups,
  type TaxOption,
} from "./purchases";
import { isUuid } from "./query";
import { getSupplierOptions } from "./suppliers-data";

/**
 * Purchase and returned invoices, read with the signed-in owner's token (routes in
 * ./purchases.ts). Writes are the server actions in ./purchases-actions.ts.
 */

const PRODUCTS = "/api/v1/business/ERP/Inventory/product";
const TAXES = "/api/v1/business/taxes";

export async function getInvoices(
  locale: Locale,
  kind: InvoiceKind,
  f: InvoiceFilters,
): Promise<InvoicesResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${INVOICES_API}/${kind}`, invoicesQuery(f));
  const page = result.ok ? invoicesPageOf(result.data) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

export type InvoiceResult =
  { state: "ok"; invoice: InvoiceDetails } | { state: "not_found" } | { state: "error" };

/** One invoice of the owner (purchase or returned); `data: null` means not the owner's. */
export const getInvoice = cache(async (locale: Locale, id: string): Promise<InvoiceResult> => {
  if (!isUuid(id)) return { state: "not_found" };
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${INVOICES_API}/purchases/${id}`, "");
  if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
  const invoice = toInvoiceDetails(result.data);
  return invoice ? { state: "ok", invoice } : { state: "not_found" };
});

/** The shared tax rates (the VAT percent sent with each line comes from here). */
export const getTaxes = cache(async (locale: Locale): Promise<TaxOption[]> => {
  const client = await businessClient(locale);
  if (!client) return [];
  const result = await getData(client, TAXES, "");
  return result.ok ? taxOptionsOf(result.data) : [];
});

/** The owner's products (every row: no `per_page`); null when the list cannot be read. */
export const getProductOptions = cache(async (locale: Locale): Promise<ProductOption[] | null> => {
  const client = await businessClient(locale);
  if (!client) return null;
  const result = await getData(client, PRODUCTS, "");
  return result.ok ? productOptionsOf(result.data) : null;
});

/** Everything the add page and the returned dialog pick from; null when one list fails. */
export const getPurchaseLookups = cache(async (locale: Locale): Promise<PurchaseLookups | null> => {
  const client = await businessClient(locale);
  if (!client) return null;
  // Without `per_page` these lists answer every row.
  const [suppliers, products, terms, taxes, accounts] = await Promise.all([
    getSupplierOptions(locale),
    getProductOptions(locale),
    getData(client, `${INVOICES_API}/payment-terms`, ""),
    getData(client, TAXES, ""),
    getAccountOptions(locale),
  ]);
  if (!products || !terms.ok || !taxes.ok) return null;
  return {
    suppliers: suppliers.map((row) => ({
      id: row.id,
      label: row.companyName ? `${row.name} - ${row.companyName}` : row.name,
    })),
    products,
    paymentTerms: paymentTermOptionsOf(terms.data),
    taxes: taxOptionsOf(taxes.data),
    accounts,
  };
});

/** The owner's purchase invoices with a balance left (the returned dialog's original invoice). */
export const getParentOptions = cache(async (locale: Locale): Promise<ParentOption[]> => {
  const client = await businessClient(locale);
  if (!client) return [];
  const result = await getData(client, `${INVOICES_API}/purchases`, "");
  const page = result.ok ? invoicesPageOf(result.data) : null;
  return page ? parentOptionsOf(page.rows) : [];
});

/** DELETE `purchases/:id`: ok, or the status (0: no answer; 400: a payment was made on it). */
export async function removeInvoice(
  client: Client,
  id: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  try {
    // Swagger types the path with its parameters; the id is in the path here.
    const { response } = await client.DELETE(
      `${INVOICES_API}/purchases/${encodeURIComponent(id)}` as "/api/v1/business/deal/{id}",
      { signal: AbortSignal.timeout(8000) },
    );
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
