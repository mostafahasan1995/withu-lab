import "server-only";
import type { Locale } from "@withu/i18n";
import { adminClient } from "@/lib/dashboard/data";
import { pageFromApi } from "./form";
import type { SitePageKey, SitePageResult } from "./types";

/**
 * Reads and writes of the site pages with the signed-in admin's token (server side only).
 *
 * Real routes (withunew-back src/cms/site-pages, admin token; every write answers the whole page):
 * - GET    /admin/settings/site-page/:key                  the page (defaults before the first save)
 * - PUT    /admin/settings/site-page/:key                  hero + contact details (fields sent only)
 * - POST   /admin/settings/site-page/:key/items            add a clause at the end
 * - PUT    /admin/settings/site-page/:key/items/reorder    { ids } every clause once, new order
 * - PUT    /admin/settings/site-page/:key/items/:id        edit a clause
 * - DELETE /admin/settings/site-page/:key/items/:id        delete a clause
 * The website reads the same data from the public GET /settings/site-page/:key.
 */

const TIMEOUT_MS = 8000;
export const SITE_PAGE_API = "/api/v1/admin/settings/site-page";

type Client = NonNullable<Awaited<ReturnType<typeof adminClient>>>;
type Method = "GET" | "PUT" | "POST" | "DELETE";

export type Sent =
  { ok: true; data: unknown } | { ok: false; status: number; message: string | null };

const isRow = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** One backend call; `data` of the envelope, or the status and message (0 = network error). */
export async function send(
  client: Client,
  method: Method,
  path: string,
  body?: unknown,
): Promise<Sent> {
  try {
    // Swagger has no schema for these routes yet; the paths are cast like the bookings page does.
    const init = {
      params: {} as never,
      body: body as never,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    };
    const { data, error, response } =
      method === "GET"
        ? await client.GET(path as "/api/v1/admin/reservation", init)
        : method === "PUT"
          ? await client.PUT(path as "/api/v1/admin/settings/page/{id}", init)
          : method === "POST"
            ? await client.POST(path as "/api/v1/admin/settings/page", init)
            : await client.DELETE(path as "/api/v1/admin/settings/page/destroy/{id}", init);
    const ok: unknown = data;
    if (response.ok) return { ok: true, data: isRow(ok) ? ok.data : null };
    const failed: unknown = error;
    const message = isRow(failed) && typeof failed.message === "string" ? failed.message : null;
    return { ok: false, status: response.status, message };
  } catch {
    return { ok: false, status: 0, message: null };
  }
}

/** The page for the editor; an error state when the backend or the session fails. */
export async function getSitePage(locale: Locale, key: SitePageKey): Promise<SitePageResult> {
  const client = await adminClient(locale);
  if (!client) return { state: "error" };
  const result = await send(client, "GET", `${SITE_PAGE_API}/${key}`);
  const page = result.ok ? pageFromApi(result.data, key) : null;
  return page ? { state: "ok", page } : { state: "error" };
}
