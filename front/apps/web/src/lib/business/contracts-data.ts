import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import {
  contractRowsOf,
  listContracts,
  toContractRow,
  type ContractFilters,
  type ContractResult,
  type ContractsResult,
} from "./contracts";
import { businessClient, getData, type Client } from "./data";
import { isUuid } from "./query";

/**
 * The owner's contracts, read with the signed-in owner's token (see ./contracts.ts for the
 * routes). Writes are the server actions in ./contracts-actions.ts.
 */

export const CONTRACTS = "/api/v1/business/contract";

/** The list page: every contract of the owner, then the tab, search, sort and page here. */
export async function getContracts(locale: Locale, f: ContractFilters): Promise<ContractsResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, CONTRACTS, "");
  if (!result.ok || !Array.isArray(result.data)) return { state: "error" };
  return { state: "ok", ...listContracts(contractRowsOf(result.data), f) };
}

/** One contract of the owner (the backend answers 404 for another owner's). Cached per request. */
export const getContract = cache(async (locale: Locale, id: string): Promise<ContractResult> => {
  if (!isUuid(id)) return { state: "not_found" };
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${CONTRACTS}/${id}`, "");
  if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
  const contract = toContractRow(result.data);
  return contract ? { state: "ok", contract } : { state: "not_found" };
});

const TIMEOUT_MS = 8000;

/** DELETE one contract: ok, or the status (0: no answer). */
export async function removeContract(
  client: Client,
  id: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  try {
    const { response } = await client.DELETE("/api/v1/business/contract/{id}", {
      params: { path: { id } },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
