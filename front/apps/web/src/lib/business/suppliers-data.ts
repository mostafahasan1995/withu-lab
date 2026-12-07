import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import { isUuid } from "./query";
import {
  SUPPLIERS_API,
  suppliersPageOf,
  suppliersQuery,
  toSupplierRow,
  type SupplierFilters,
  type SupplierRow,
  type SuppliersResult,
} from "./suppliers";

/**
 * The owner's suppliers, read with the signed-in owner's token (routes in ./suppliers.ts).
 * Writes are the server actions in ./suppliers-actions.ts.
 */

const TIMEOUT_MS = 8000;
/** Most rows the backend returns per page. */
const MAX_PER_PAGE = 100;

export async function getSuppliers(locale: Locale, f: SupplierFilters): Promise<SuppliersResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, SUPPLIERS_API, suppliersQuery(f));
  const page = result.ok ? suppliersPageOf(result.data) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

/**
 * One of the owner's suppliers. The backend has no `GET supplier/:id`, so it is looked up in the
 * owner's list (newest first, up to 100 per page).
 */
export const getSupplier = cache(
  async (locale: Locale, id: string): Promise<SupplierRow | null> => {
    if (!isUuid(id)) return null;
    const client = await businessClient(locale);
    if (!client) return null;
    for (let page = 1; page <= 50; page += 1) {
      const result = await getData(client, SUPPLIERS_API, `page=${page}&per_page=${MAX_PER_PAGE}`);
      const list = result.ok ? suppliersPageOf(result.data) : null;
      if (!list) return null;
      const row = list.rows.find((candidate) => candidate.id === id);
      if (row) return row;
      if (list.page >= list.lastPage) return null;
    }
    return null;
  },
);

/** Every supplier of the owner (the invoice forms' select; the list is small). */
export const getSupplierOptions = cache(async (locale: Locale): Promise<SupplierRow[]> => {
  const client = await businessClient(locale);
  if (!client) return [];
  // Without `per_page` the backend answers every row as a plain array.
  const result = await getData(client, SUPPLIERS_API, "");
  return result.ok && Array.isArray(result.data)
    ? result.data.map(toSupplierRow).filter((row): row is SupplierRow => row !== null)
    : [];
});

/** DELETE `supplier/:id`: ok, or the status (0: no answer). */
export async function removeSupplier(
  client: Client,
  id: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  try {
    // Swagger types the path with its parameters; the id is in the path here.
    const { response } = await client.DELETE(
      `${SUPPLIERS_API}/${encodeURIComponent(id)}` as "/api/v1/business/deal/{id}",
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
