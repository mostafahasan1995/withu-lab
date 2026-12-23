import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import {
  COST_CENTERS_API,
  costCentersPageOf,
  costCentersQuery,
  type CostCenterFilters,
  type CostCenterRow,
  type CostCentersResult,
} from "./cost-centers";
import { isUuid } from "./query";

/**
 * The owner's cost centers, read with the signed-in owner's token (routes in ./cost-centers.ts).
 * Writes are the server actions in ./cost-centers-actions.ts.
 */

const TIMEOUT_MS = 8000;
/** Most rows the backend returns per page. */
const MAX_PER_PAGE = 100;

export async function getCostCenters(
  locale: Locale,
  f: CostCenterFilters,
): Promise<CostCentersResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, COST_CENTERS_API, costCentersQuery(f));
  const page = result.ok ? costCentersPageOf(result.data) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

/**
 * One of the owner's cost centers. The backend has no `GET cost-center/:id`, so it is looked up in
 * the owner's list (newest first, up to 100 per page).
 */
export const getCostCenter = cache(
  async (locale: Locale, id: string): Promise<CostCenterRow | null> => {
    if (!isUuid(id)) return null;
    const client = await businessClient(locale);
    if (!client) return null;
    for (let page = 1; page <= 50; page += 1) {
      const result = await getData(
        client,
        COST_CENTERS_API,
        `page=${page}&per_page=${MAX_PER_PAGE}`,
      );
      const list = result.ok ? costCentersPageOf(result.data) : null;
      if (!list) return null;
      const row = list.rows.find((candidate) => candidate.id === id);
      if (row) return row;
      if (list.page >= list.lastPage) return null;
    }
    return null;
  },
);

/** DELETE `cost-center/:id`: ok, or the status (0: no answer). */
export async function removeCostCenter(
  client: Client,
  id: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  try {
    // Swagger types the path with its parameters; the id is in the path here.
    const { response } = await client.DELETE(
      `${COST_CENTERS_API}/${encodeURIComponent(id)}` as "/api/v1/business/deal/{id}",
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
