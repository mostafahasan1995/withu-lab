import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import {
  customersPageOf,
  customersQuery,
  toCustomerDetail,
  type CustomerDetail,
  type CustomerFilters,
  type CustomersResult,
} from "./customers";
import { businessClient, getData, type Client } from "./data";
import { isUuid } from "./query";

/** Reads of the customer list (routes in ./customers.ts); writes are in ./customers-actions.ts. */

export const CUSTOMERS = "/api/v1/business/CustomerList";

export async function getCustomers(locale: Locale, f: CustomerFilters): Promise<CustomersResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${CUSTOMERS}/FiltersAndSearch`, customersQuery(f));
  const page = result.ok ? customersPageOf(result.data) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

export type CustomerDetailResult =
  { state: "ok"; customer: CustomerDetail } | { state: "not_found" } | { state: "error" };

/** One customer by tenant account id; `not_found` when it is not the owner's. Cached per request. */
export const getCustomer = cache(
  async (locale: Locale, accountId: string): Promise<CustomerDetailResult> => {
    if (!isUuid(accountId)) return { state: "not_found" };
    const client = await businessClient(locale);
    if (!client) return { state: "error" };
    const result = await getData(client, `${CUSTOMERS}/show/${accountId}`, "");
    if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
    const customer = toCustomerDetail(result.data, locale);
    return customer ? { state: "ok", customer } : { state: "not_found" };
  },
);

const TIMEOUT_MS = 8000;

/** DELETE a customer from the list: ok, or the status (0: no answer). */
export async function removeCustomer(
  client: Client,
  accountId: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  try {
    const { response } = await client.DELETE("/api/v1/business/CustomerList/{user_ordinary_id}", {
      params: { path: { user_ordinary_id: accountId } },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
