import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { api } from "@/lib/auth";
import {
  generalPageFromApi,
  isUuid,
  sitePageFromApi,
  type GeneralPage,
  type SitePage,
  type SitePageKey,
} from "./site-content";

/**
 * Public reads of the content pages (no login):
 * - GET /settings/site-page/{key}   terms | privacy | contact, as the admin saved them
 * - GET /settings/page/show/{id}   a general page (any status: the page shows active ones only)
 * Cached per request (generateMetadata and the page read the same row).
 */

const TIMEOUT_MS = 6000;

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);

/** `data` of the envelope, or the status (0: no answer). */
async function read(
  locale: Locale,
  path: string,
): Promise<{ ok: true; data: unknown } | { ok: false; status: number }> {
  try {
    // Swagger has no schema for the site-page route; both paths are cast like the admin does.
    const { data, response } = await api(locale).GET(
      path as "/api/v1/settings/page/show/{id}",
      {
        params: { path: {} as never },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      } as never,
    );
    const body: unknown = data;
    return response.ok && isRow(body)
      ? { ok: true, data: body.data }
      : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

export type SitePageResult = { state: "ok"; page: SitePage } | { state: "error" };

export const getSitePage = cache(
  async (locale: Locale, key: SitePageKey): Promise<SitePageResult> => {
    const result = await read(locale, `/api/v1/settings/site-page/${key}`);
    const page = result.ok ? sitePageFromApi(result.data, key) : null;
    return page ? { state: "ok", page } : { state: "error" };
  },
);

export type GeneralPageResult =
  { state: "ok"; page: GeneralPage } | { state: "not_found" } | { state: "error" };

/** An active general page; a missing, inactive or malformed id is "not found". */
export const getGeneralPage = cache(
  async (locale: Locale, id: string): Promise<GeneralPageResult> => {
    if (!isUuid(id)) return { state: "not_found" };
    const result = await read(locale, `/api/v1/settings/page/show/${id}`);
    // The backend answers 400 "The selected id is invalid." for an unknown id.
    if (!result.ok) {
      return result.status === 400 || result.status === 404
        ? { state: "not_found" }
        : { state: "error" };
    }
    const page = generalPageFromApi(result.data);
    if (!page || page.id !== id || !page.active) return { state: "not_found" };
    return { state: "ok", page };
  },
);
