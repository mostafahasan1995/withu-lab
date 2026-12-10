import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import {
  accountOptionsOf,
  costCenterOptionsOf,
  toCustodyDetails,
  toCustodyRow,
  toJournalRow,
  type AccountOption,
  type CostCenterOption,
  type CustodyDetails,
  type CustodyRow,
  type JournalRow,
} from "./entries-custody-rows";
import { ecListQuery, ecPaths, type EcFilters, type EcResult } from "./entries-custody";
import { promoPageOf } from "./promos";
import { isUuid } from "./query";

/**
 * The manual journal entries and custody lists, one custody, and the lookups of the add forms
 * (accounts, cost centers), read with the signed-in owner's token (routes in
 * ./entries-custody.ts). Writes are the server actions in ./entries-custody-actions.ts.
 */

const TIMEOUT_MS = 8000;

async function list<Row>(
  locale: Locale,
  path: string,
  f: EcFilters,
  toRow: (raw: unknown) => Row | null,
): Promise<EcResult<Row>> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, path, ecListQuery(f));
  const page = result.ok ? promoPageOf(result.data, toRow) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

export const getJournalEntries = (locale: Locale, f: EcFilters): Promise<EcResult<JournalRow>> =>
  list(locale, ecPaths.journalEntries, f, toJournalRow);

export const getCustodyList = (locale: Locale, f: EcFilters): Promise<EcResult<CustodyRow>> =>
  list(locale, ecPaths.custody, f, toCustodyRow);

export type CustodyResult =
  { state: "ok"; custody: CustodyDetails } | { state: "not_found" } | { state: "error" };

/** One custody of the owner (the backend answers an empty `data` for another owner's id). */
export const getCustody = cache(async (locale: Locale, id: string): Promise<CustodyResult> => {
  if (!isUuid(id)) return { state: "not_found" };
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${ecPaths.custody}/${id}`, "");
  if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
  const custody = toCustodyDetails(result.data);
  return custody ? { state: "ok", custody } : { state: "not_found" };
});

/** The owner's chart of accounts in tree order (the backend seeds it on first use). */
export const getAccountOptions = cache(async (locale: Locale): Promise<AccountOption[] | null> => {
  const client = await businessClient(locale);
  if (!client) return null;
  const result = await getData(client, ecPaths.accountTree, "");
  return result.ok ? accountOptionsOf(result.data) : null;
});

/** The owner's cost centers (all of them); empty when it fails. */
export const getCostCenterOptions = cache(async (locale: Locale): Promise<CostCenterOption[]> => {
  const client = await businessClient(locale);
  if (!client) return [];
  const result = await getData(client, ecPaths.costCenters, "per_page=0");
  return result.ok ? costCenterOptionsOf(result.data) : [];
});

/** DELETE one manual entry: ok, or the status (0: no answer). */
export async function removeJournalEntry(
  client: Client,
  id: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  try {
    // Swagger has no `manual-journals/{id}` yet; the id is in the path here.
    const { response } = await client.DELETE(
      `${ecPaths.journalEntries}/${encodeURIComponent(id)}` as "/api/v1/business/humanResourcesSection/reward/{id}",
      { params: { path: { id } }, signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
