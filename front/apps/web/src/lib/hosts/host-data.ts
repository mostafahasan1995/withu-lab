import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { api } from "@/lib/auth";
import { isUuid } from "@/lib/business/query";
import { signal } from "@/lib/catalog/home-data";
import { stayPageOf } from "@/lib/catalog/stays-data";
import type { StaysPage } from "@/lib/catalog/types";
import {
  HOST_UNITS_PER_PAGE,
  hostUnitsQuery,
  toHostProfile,
  type HostProfile,
} from "./host-profile";

/** Reads of the public host profile page (no login: the host's public data and units only). */

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);

export type HostResult =
  { state: "ok"; host: HostProfile } | { state: "not_found" } | { state: "error" };

/**
 * GET /profile/:id. An unknown or deactivated host answers 404 (`data.user` null): the page is
 * "not found". Cached per request (the metadata and the page share it).
 */
export const getHost = cache(async (locale: Locale, id: string): Promise<HostResult> => {
  if (!isUuid(id)) return { state: "not_found" };
  try {
    const { data, response } = await api(locale).GET("/api/v1/profile/{id}", {
      // The generated client lists no path param for this route (the backend's `[':id', '']`).
      params: { path: { id } as never },
      signal: signal(),
    });
    if (response.status === 404) return { state: "not_found" };
    if (!response.ok) return { state: "error" };
    const body: unknown = data;
    const host = isRow(body) ? toHostProfile(body.data) : null;
    return host ? { state: "ok", host } : { state: "not_found" };
  } catch {
    return { state: "error" };
  }
});

const failed: StaysPage = { stays: [], total: 0, page: 1, pageCount: 1, source: "error" };

/** One page of the host's public units (GET /displayActiveUnits?owner_id=…&search=…). */
export async function getHostStays(
  locale: Locale,
  hostId: string,
  search: string,
  page: number,
): Promise<StaysPage> {
  const load = async (n: number): Promise<StaysPage> => {
    const query = hostUnitsQuery(hostId, search, n);
    const { data, response } = await api(locale).GET("/api/v1/displayActiveUnits", {
      params: { query: {} as never },
      querySerializer: () => query,
      signal: signal(),
    });
    const result = response.ok ? stayPageOf(data, locale, n, HOST_UNITS_PER_PAGE) : null;
    if (!result) throw new Error(`displayActiveUnits answered ${response.status}`);
    return result;
  };
  try {
    const result = await load(page);
    // Past the last page (an old link, or fewer units now): show the last page instead.
    return !result.stays.length && result.total > 0 && result.page > result.pageCount
      ? await load(result.pageCount)
      : result;
  } catch {
    return failed;
  }
}
