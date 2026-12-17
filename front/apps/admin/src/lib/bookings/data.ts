import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { adminClient } from "@/lib/dashboard/data";
import { bookingRowsOf, isRow, lookupsOf, noLookups, num, toBookingFull } from "./map";
import { backendQuery, isUuid, PER_PAGE } from "./query";
import type { BookingFilters, BookingFullResult, BookingsResult, Lookups } from "./types";

/**
 * Data of the admin bookings pages, read with the signed-in admin's token.
 *
 * Real routes (withunew-back src/reservations/admin-reservations.controller.ts, admin token):
 * - GET /admin/reservation?page=&per_page=&search=&sort=   Laravel-style page, with `customer`
 * - GET /admin/reservation/:id                             one reservation, 404
 * - GET /translatedConfig                                  category and feature names (lang)
 * Changes (cancel, delete) are server actions: ./actions.ts.
 */

const TIMEOUT_MS = 8000;

export type Client = NonNullable<Awaited<ReturnType<typeof adminClient>>>;
type Fetched = { ok: true; data: unknown } | { ok: false; status: number };

/** `data` of the envelope (`{ success, message, data }`); status 0 for a network error. */
async function getData(client: Client, path: string, query: string): Promise<Fetched> {
  try {
    // Swagger has no query params or response schema for these routes.
    const { data, response } = await client.GET(path as "/api/v1/admin/reservation", {
      params: { query: {} as never },
      querySerializer: () => query,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = data;
    return response.ok && isRow(body)
      ? { ok: true, data: body.data }
      : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

/** Category and feature names in the request language; empty maps when the route fails. */
const getLookups = cache(async (locale: Locale): Promise<Lookups> => {
  const client = await adminClient(locale);
  if (!client) return noLookups;
  const result = await getData(client, "/api/v1/translatedConfig", "");
  return result.ok ? lookupsOf(result.data) : noLookups;
});

const int = (v: unknown, fallback: number) => {
  const n = num(v);
  return n !== null && n > 0 ? n : fallback;
};

export async function getBookings(locale: Locale, f: BookingFilters): Promise<BookingsResult> {
  const client = await adminClient(locale);
  if (!client) return { state: "error" };
  const [result, lookups] = await Promise.all([
    getData(client, "/api/v1/admin/reservation", backendQuery(f)),
    getLookups(locale),
  ]);
  if (!result.ok || !isRow(result.data)) return { state: "error" };
  const rows = bookingRowsOf(result.data, locale, lookups);
  return {
    state: "ok",
    rows,
    total: num(result.data.total) ?? rows.length,
    page: int(result.data.current_page, f.page),
    lastPage: int(result.data.last_page, 1),
    perPage: int(result.data.per_page, PER_PAGE),
  };
}

/** One booking (the expanded card, the booking page and its metadata share the request's copy). */
export const getBookingFull = cache(
  async (locale: Locale, id: string): Promise<BookingFullResult> => {
    if (!isUuid(id)) return { state: "not_found" };
    const client = await adminClient(locale);
    if (!client) return { state: "error" };
    const [result, lookups] = await Promise.all([
      getData(client, `/api/v1/admin/reservation/${id}`, ""),
      getLookups(locale),
    ]);
    if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
    const booking = isRow(result.data) ? toBookingFull(result.data, locale, lookups) : null;
    return booking ? { state: "ok", booking } : { state: "not_found" };
  },
);
