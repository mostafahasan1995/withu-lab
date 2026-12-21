import "server-only";
import type { Locale } from "@withu/i18n";
import { adminClient } from "@/lib/dashboard/data";

/**
 * Calls of the site settings pages to the backend, with the signed-in admin's token
 * (withunew-back src/cms, `admin/*` routes need an admin token). Swagger types these bodies as
 * the DTO classes or not at all; the pages build them (./banners.ts, ./footer.ts).
 */

const TIMEOUT_MS = 8000;
/** Uploads (images of up to 10 MB) get more time. */
const FILES_TIMEOUT_MS = 30_000;

export type Client = NonNullable<Awaited<ReturnType<typeof adminClient>>>;

/** A read or a write: its `data`, or the status (0: no answer) and the error body. */
export type Sent = { ok: true; data: unknown } | { ok: false; status: number; body: unknown };

type Row = Record<string, unknown>;
export const isRow = (v: unknown): v is Row =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** `data` of the envelope (`{ success, message, data }`). */
const dataOf = (body: unknown) => (isRow(body) ? body.data : null);

/** Session client for this request, or null without a usable admin session. */
export const settingsClient = (locale: Locale) => adminClient(locale);

export async function getData(client: Client, path: string, query = ""): Promise<Sent> {
  try {
    const { data, error, response } = await client.GET(path as "/api/v1/admin/Banner/index", {
      params: { query: {} as never },
      querySerializer: () => query,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return { ok: true, data: dataOf(data) };
    return { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/** POST / PUT a JSON object or a multipart form (FormData: files). */
export async function send(
  client: Client,
  method: "POST" | "PUT",
  path: string,
  body: Record<string, unknown> | FormData,
): Promise<Sent> {
  const timeout = body instanceof FormData ? FILES_TIMEOUT_MS : TIMEOUT_MS;
  try {
    const init = { body: body as never, signal: AbortSignal.timeout(timeout) };
    const { data, error, response } =
      method === "POST"
        ? await client.POST(path as "/api/v1/admin/Banner/add", init)
        : await client.PUT(path as "/api/v1/admin/Banner/update/{idBanner}", init as never);
    if (response.ok) return { ok: true, data: dataOf(data) };
    return { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

export async function remove(client: Client, path: string): Promise<Sent> {
  try {
    const { data, error, response } = await client.DELETE(
      path as "/api/v1/admin/Banner/delete/{idBanner}",
      { params: { path: {} as never }, signal: AbortSignal.timeout(TIMEOUT_MS) } as never,
    );
    if (response.ok) return { ok: true, data: dataOf(data) };
    return { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/** What a failed write means for a form. */
export type Failure = "session" | "rate_limited" | "backend" | "unavailable" | "not_found";

/** A failed write -> the form's error code and the backend's message of a 400 / 422. */
export function failureOf(sent: Extract<Sent, { ok: false }>): {
  error: Failure;
  message?: string;
} {
  if (sent.status === 401 || sent.status === 403) return { error: "session" };
  if (sent.status === 404) return { error: "not_found" };
  if (sent.status === 429) return { error: "rate_limited" };
  if (sent.status === 400 || sent.status === 413 || sent.status === 422) {
    const message = isRow(sent.body) ? sent.body.message : undefined;
    return {
      error: "backend",
      message: typeof message === "string" && message.trim() ? message : undefined,
    };
  }
  return { error: "unavailable" };
}
