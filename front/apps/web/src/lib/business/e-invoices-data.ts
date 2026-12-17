import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData } from "./data";
import {
  customerChoicesOf,
  invoiceQuery,
  invoicesPageOf,
  payDetailsOf,
  productChoicesOf,
  taxChoicesOf,
  toInvoiceRecord,
  type CustomerChoice,
  type InvoiceFilters,
  type InvoiceRecord,
  type InvoicesResult,
  type PayDetails,
  type ProductChoice,
  type TaxChoice,
} from "./e-invoices";
import { isUuid } from "./query";

/** Reads of the e-invoice pages (routes in ./e-invoices.ts); writes: ./e-invoices-actions.ts. */

export const E_INVOICES = "/api/v1/business/ERP/electronicInvoices";
/** Choices of the form: the first 100 customers and every product of the owner. */
const CUSTOMERS = "/api/v1/business/CustomerList/FiltersAndSearch";
const PRODUCTS = "/api/v1/business/ERP/Inventory/product";
const TAXES = "/api/v1/business/taxes";

export async function getInvoices(locale: Locale, f: InvoiceFilters): Promise<InvoicesResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, E_INVOICES, invoiceQuery(f));
  const page = result.ok ? invoicesPageOf(result.data) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

export type InvoiceResult =
  { state: "ok"; invoice: InvoiceRecord } | { state: "not_found" } | { state: "error" };

/** One of the owner's invoices; `not_found` when the backend answers null (unknown or not yours). */
export const getInvoice = cache(async (locale: Locale, id: string): Promise<InvoiceResult> => {
  if (!isUuid(id)) return { state: "not_found" };
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${E_INVOICES}/${id}`, "");
  if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
  const invoice = toInvoiceRecord(result.data);
  return invoice ? { state: "ok", invoice } : { state: "not_found" };
});

export type PayResult =
  { state: "ok"; details: PayDetails } | { state: "not_found" } | { state: "error" };

/** Remaining balance and receiving accounts; a 400 means the invoice is unknown or not yours. */
export async function getPayDetails(locale: Locale, id: string): Promise<PayResult> {
  if (!isUuid(id)) return { state: "not_found" };
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${E_INVOICES}/payment-details/${id}`, "");
  if (!result.ok) return { state: result.status === 400 ? "not_found" : "error" };
  const details = payDetailsOf(result.data);
  return details ? { state: "ok", details } : { state: "error" };
}

export type InvoiceChoices =
  | { state: "ok"; customers: CustomerChoice[]; products: ProductChoice[]; taxes: TaxChoice[] }
  | { state: "error" };

/** Everything the add form offers. */
export async function getInvoiceChoices(locale: Locale): Promise<InvoiceChoices> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const [customers, products, taxes] = await Promise.all([
    getData(client, CUSTOMERS, "per_page=100"),
    getData(client, PRODUCTS, ""),
    getData(client, TAXES, ""),
  ]);
  if (!customers.ok || !products.ok || !taxes.ok) return { state: "error" };
  return {
    state: "ok",
    customers: customerChoicesOf(customers.data),
    products: productChoicesOf(products.data),
    taxes: taxChoicesOf(taxes.data),
  };
}
