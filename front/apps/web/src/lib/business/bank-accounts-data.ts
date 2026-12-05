import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import {
  bankQuery,
  banksPageOf,
  chartOptionsOf,
  toBankRecord,
  type BankFilters,
  type BankRecord,
  type BanksResult,
  type ChartOption,
} from "./bank-accounts";
import { businessClient, getData, type Client } from "./data";
import { isUuid } from "./query";

/** Reads of the bank accounts page (routes in ./bank-accounts.ts); writes: ./bank-accounts-actions.ts. */

export const BANK_ACCOUNTS = "/api/v1/business/ERP/bankAccounts";
const CHART_OPTIONS = "/api/v1/business/ERP/Accounting/COA/account-tree/add/available-accounts";

export async function getBankAccounts(locale: Locale, f: BankFilters): Promise<BanksResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, BANK_ACCOUNTS, bankQuery(f));
  const page = result.ok ? banksPageOf(result.data) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

export type BankResult =
  { state: "ok"; record: BankRecord } | { state: "not_found" } | { state: "error" };

/** One of the owner's accounts; `not_found` when the backend answers null (unknown or not yours). */
export const getBankAccount = cache(async (locale: Locale, id: string): Promise<BankResult> => {
  if (!isUuid(id)) return { state: "not_found" };
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${BANK_ACCOUNTS}/${id}`, "");
  if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
  const record = toBankRecord(result.data);
  return record ? { state: "ok", record } : { state: "not_found" };
});

/**
 * The chart accounts of one account field (names in the page's language); empty on an error:
 * `bank_account` for "(تحويل)", `network_account` (card / mada settlement) for "(شبكة)".
 */
export const getChartOptions = cache(
  async (locale: Locale, context: "bank_account" | "network_account"): Promise<ChartOption[]> => {
    const client = await businessClient(locale);
    if (!client) return [];
    const result = await getData(client, CHART_OPTIONS, `context=${context}`);
    return result.ok ? chartOptionsOf(result.data) : [];
  },
);

const TIMEOUT_MS = 8000;

export async function removeBankAccount(
  client: Client,
  id: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  try {
    const { response } = await client.DELETE("/api/v1/business/ERP/bankAccounts/{id}", {
      params: { path: { id } },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
