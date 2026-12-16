import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import { isRow } from "./map";
import {
  LOOKUP_API,
  lookupPageOf,
  lookupQuery,
  type LookupFilters,
  type LookupKind,
  type LookupResult,
  type LookupRow,
} from "./product-settings";
import type { Sent } from "./properties-data";
import { isUuid } from "./query";

/**
 * Units, categories and brands of the owner, read with the signed-in owner's token (routes in
 * ./product-settings.ts). Writes are the server actions in ./product-settings-actions.ts.
 */

const TIMEOUT_MS = 8000;
/** A brand image takes longer than a JSON write. */
const UPLOAD_TIMEOUT_MS = 30_000;
/** Most rows the backend returns per page. */
const MAX_PER_PAGE = 100;

export async function getLookups(
  locale: Locale,
  kind: LookupKind,
  f: LookupFilters,
): Promise<LookupResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, LOOKUP_API[kind], lookupQuery(f));
  const page = result.ok ? lookupPageOf(result.data) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

/**
 * One unit, category or brand of the owner. The backend has no `GET …/:id`, so it is looked up
 * in the owner's list (newest first, up to 100 per page).
 */
export const getLookup = cache(
  async (locale: Locale, kind: LookupKind, id: string): Promise<LookupRow | null> => {
    if (!isUuid(id)) return null;
    const client = await businessClient(locale);
    if (!client) return null;
    for (let page = 1; page <= 50; page += 1) {
      const result = await getData(
        client,
        LOOKUP_API[kind],
        `page=${page}&per_page=${MAX_PER_PAGE}`,
      );
      const list = result.ok ? lookupPageOf(result.data) : null;
      if (!list) return null;
      const row = list.rows.find((candidate) => candidate.id === id);
      if (row) return row;
      if (list.page >= list.lastPage) return null;
    }
    return null;
  },
);

/** POST / PUT a brand as multipart/form-data (openapi-fetch sends FormData as it is). */
export async function sendBrand(
  client: Client,
  method: "POST" | "PUT",
  path: string,
  body: FormData,
): Promise<Sent> {
  try {
    const init = { body: body as never, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS) };
    const { data, error, response } =
      method === "POST"
        ? await client.POST(path as "/api/v1/business/property/add", init)
        : await client.PUT(path as "/api/v1/business/property/updatePropertyUnit", init);
    const ok: unknown = data;
    if (response.ok) return { ok: true, data: isRow(ok) ? ok.data : null };
    return { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/** DELETE `…/:id`: ok, or the status and error body (0: no answer). */
export async function removeLookup(client: Client, kind: LookupKind, id: string): Promise<Sent> {
  try {
    // Swagger types the path with its parameters; the id is in the path here.
    const { error, response } = await client.DELETE(
      `${LOOKUP_API[kind]}/${encodeURIComponent(id)}` as "/api/v1/business/deal/{id}",
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    return response.ok
      ? { ok: true, data: null }
      : { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}
