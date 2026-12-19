import "server-only";
import type { Locale } from "@withu/i18n";
import { adminClient, reservationCounts } from "@/lib/dashboard/data";
import { mockBookings } from "@/mocks/bookings";
import { isRow, toBookingDetails, toBookingRow, type Row } from "./map";
import {
  backendQuery,
  isUuid,
  matchesFilters,
  matchesText,
  pageOf,
  PER_PAGE,
  SEARCH_WINDOW,
  searchesLocally,
} from "./query";
import type { BookingFilters, BookingResult, BookingRow, BookingsResult } from "./types";

/**
 * Data of the admin bookings page, read with the signed-in admin's token. View only.
 *
 * Real routes (withunew-back src/reservations/admin-reservations.controller.ts, admin token):
 * - GET /admin/reservation?page=&per_page=&status=&from_date=&to_date=&id=   Laravel-style page
 * - GET /admin/reservation/:id                                             one reservation, 404
 * The backend has no text search: a text query scans the latest SEARCH_WINDOW rows that pass
 * the other filters (see query.ts). While the backend has no reservation at all (staging today)
 * the page uses src/mocks/bookings.ts. A failing backend shows the error state.
 */

const TIMEOUT_MS = 6000;

type Client = NonNullable<Awaited<ReturnType<typeof adminClient>>>;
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

/** True while the backend answers but has no reservation at all. */
async function backendIsEmpty(locale: Locale): Promise<boolean> {
  const counts = await reservationCounts(locale);
  return counts !== null && counts.total === 0;
}

const rowsOf = (page: unknown, locale: Locale): BookingRow[] => {
  const list = Array.isArray(page)
    ? page
    : isRow(page) && Array.isArray(page.data)
      ? page.data
      : [];
  return list
    .filter(isRow)
    .map((row: Row) => toBookingRow(row, locale))
    .filter((b): b is BookingRow => b !== null);
};

const int = (v: unknown, fallback: number) => (typeof v === "number" && v > 0 ? v : fallback);

export async function getBookings(locale: Locale, f: BookingFilters): Promise<BookingsResult> {
  if (await backendIsEmpty(locale)) {
    const rows = mockBookings(locale).filter((row) => matchesFilters(row, f));
    return { state: "ok", source: "mock", ...pageOf(rows, f.page) };
  }
  const client = await adminClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, "/api/v1/admin/reservation", backendQuery(f));
  if (!result.ok || !isRow(result.data)) return { state: "error" };

  const rows = rowsOf(result.data, locale);
  const total = typeof result.data.total === "number" ? result.data.total : rows.length;
  if (searchesLocally(f)) {
    const found = rows.filter((row) => matchesText(row, f.q));
    return {
      state: "ok",
      source: "api",
      ...pageOf(found, f.page),
      searchLimited: total > SEARCH_WINDOW,
    };
  }
  return {
    state: "ok",
    source: "api",
    rows,
    total,
    page: int(result.data.current_page, f.page),
    lastPage: int(result.data.last_page, 1),
    perPage: int(result.data.per_page, PER_PAGE),
    searchLimited: false,
  };
}

export async function getBooking(locale: Locale, id: string): Promise<BookingResult> {
  if (await backendIsEmpty(locale)) {
    const booking = mockBookings(locale).find((b) => b.id === id);
    return booking ? { state: "ok", source: "mock", booking } : { state: "not_found" };
  }
  if (!isUuid(id)) return { state: "not_found" };
  const client = await adminClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `/api/v1/admin/reservation/${id}`, "");
  if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
  const booking = isRow(result.data) ? toBookingDetails(result.data, locale) : null;
  return booking ? { state: "ok", source: "api", booking } : { state: "not_found" };
}
