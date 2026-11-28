import "server-only";
import { readSession } from "@withu/auth";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { api, sessionConfig } from "@/lib/auth";
import { mockBusinessBookings } from "@/mocks/business";
import { riyadhDayOf } from "./format";
import {
  bookingRowsOf,
  customerNamesOf,
  isRow,
  num,
  profileName,
  toBookingDetails,
  totalOf,
  type CustomerNames,
} from "./map";
import { confirmedRevenue, mockOverview, RECENT_COUNT } from "./overview";
import { backendQuery, isUuid, matchesFilters, pageOf, PER_PAGE } from "./query";
import type { BookingFilters, BookingResult, BookingsResult, OverviewData } from "./types";

/**
 * Data of the business (property owner) area, read with the signed-in owner's token. View only.
 *
 * Real routes (withunew-back, `business/*` need a business token; each one only returns the
 * owner's own data):
 * - GET /business/reservation?page=&per_page=&status=&from_date=&to_date=   Laravel-style page
 *   (business-reservations.controller.ts `list`; from_date: check-in >=, to_date: check-out <=)
 * - GET /business/reservation/:id                                         one reservation, 404
 * - GET /business/unit?per_page=1      `total`: the owner's active units on complete properties
 * - GET /business/profile               `user.company_name` / `username` for the workspace card
 * - GET /business/CustomerList/FiltersAndSearch?per_page=100   names the owner saved for guests
 *   (reception guests often have no account name; the reservation only carries the account)
 * Revenue is the sum of `final_price` of the confirmed reservations (the backend has no
 * statistics route; account statements only cover paid WithU bookings).
 * While the owner has no reservation at all, every number and list comes from
 * src/mocks/business.ts and the page shows a "sample data" badge. A failing backend shows the
 * error state, never mock data.
 */

const TIMEOUT_MS = 6000;
const RESERVATIONS = "/api/v1/business/reservation";
/** Most rows the backend returns per page (`MAX_PER_PAGE`). */
const MAX_PER_PAGE = 100;
/** Pages of confirmed bookings read for the revenue (300 bookings; the API allows 60 calls a minute). */
const REVENUE_PAGES = 3;

export type Client = ReturnType<typeof api>;
export type Fetched = { ok: true; data: unknown } | { ok: false; status: number };

/** Backend client with the owner's token, or null without a business session. */
export const businessClient = cache(async (locale: Locale): Promise<Client | null> => {
  const session = await readSession(sessionConfig());
  return session?.actor === "business" ? api(locale, session.accessToken) : null;
});

/** `data` of the envelope (`{ success, message, data }`); status 0 for a network error. */
export async function getData(client: Client, path: string, query: string): Promise<Fetched> {
  try {
    // Swagger has no query params or response schema for these routes.
    const { data, response } = await client.GET(path as typeof RESERVATIONS, {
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

/** Number of the owner's reservations; null when the backend cannot be read. Cached per request. */
const reservationTotal = cache(async (locale: Locale): Promise<number | null> => {
  const client = await businessClient(locale);
  if (!client) return null;
  const result = await getData(client, RESERVATIONS, "per_page=1");
  return result.ok ? totalOf(result.data) : null;
});

/** Guest names of the owner's customer list (first 100); empty when it cannot be read. */
const customerNames = cache(async (locale: Locale): Promise<CustomerNames> => {
  const client = await businessClient(locale);
  if (!client) return new Map();
  const result = await getData(
    client,
    "/api/v1/business/CustomerList/FiltersAndSearch",
    "per_page=100",
  );
  return result.ok ? customerNamesOf(result.data) : new Map();
});

/** Today in app time (Asia/Riyadh), `YYYY-MM-DD`. */
export const today = () => riyadhDayOf(new Date()) ?? new Date().toISOString().slice(0, 10);

/** Sum of the confirmed reservations' final prices, page by page. Null on an error. */
async function revenueOf(client: Client, locale: Locale): Promise<number | null> {
  const page = (n: number) =>
    getData(client, RESERVATIONS, `status=accept&page=${n}&per_page=${MAX_PER_PAGE}`);
  const firstPage = await page(1);
  if (!firstPage.ok || !isRow(firstPage.data)) return null;
  const lastPage = Math.min(num(firstPage.data.last_page) ?? 1, REVENUE_PAGES);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, lastPage - 1) }, (_, i) => page(i + 2)),
  );
  if (rest.some((r) => !r.ok)) return null;
  const rows = [firstPage, ...rest].flatMap((r) => (r.ok ? bookingRowsOf(r.data, locale) : []));
  return confirmedRevenue(rows);
}

export async function getOverview(locale: Locale, day = today()): Promise<OverviewData> {
  const client = await businessClient(locale);
  const total = await reservationTotal(locale);
  if (!client || total === null) return { state: "error" };
  if (total === 0) return mockOverview(locale, day);

  const [recent, upcoming, units, revenue, names] = await Promise.all([
    getData(client, RESERVATIONS, `per_page=${RECENT_COUNT}`),
    getData(client, RESERVATIONS, `per_page=1&status=accept&from_date=${day}`),
    getData(client, "/api/v1/business/unit", "per_page=1"),
    revenueOf(client, locale),
    customerNames(locale),
  ]);
  const upcomingTotal = upcoming.ok ? totalOf(upcoming.data) : null;
  const activeUnits = units.ok ? totalOf(units.data) : null;
  if (!recent.ok || upcomingTotal === null || activeUnits === null || revenue === null) {
    return { state: "error" };
  }
  return {
    state: "ok",
    stats: { totalBookings: total, upcoming: upcomingTotal, revenue, activeUnits },
    recent: bookingRowsOf(recent.data, locale, names),
    sources: {
      totalBookings: "api",
      upcoming: "api",
      revenue: "api",
      activeUnits: "api",
      recent: "api",
    },
  };
}

const int = (v: unknown, fallback: number) => {
  const n = num(v);
  return n !== null && n > 0 ? n : fallback;
};

export async function getBookings(locale: Locale, f: BookingFilters): Promise<BookingsResult> {
  const total = await reservationTotal(locale);
  if (total === 0) {
    const rows = mockBusinessBookings(locale).filter((row) => matchesFilters(row, f));
    return { state: "ok", source: "mock", ...pageOf(rows, f.page) };
  }
  const client = await businessClient(locale);
  if (!client || total === null) return { state: "error" };
  const [result, names] = await Promise.all([
    getData(client, RESERVATIONS, backendQuery(f)),
    customerNames(locale),
  ]);
  if (!result.ok || !isRow(result.data)) return { state: "error" };
  const rows = bookingRowsOf(result.data, locale, names);
  return {
    state: "ok",
    source: "api",
    rows,
    total: totalOf(result.data) ?? rows.length,
    page: int(result.data.current_page, f.page),
    lastPage: int(result.data.last_page, 1),
    perPage: int(result.data.per_page, PER_PAGE),
  };
}

export async function getBooking(locale: Locale, id: string): Promise<BookingResult> {
  const total = await reservationTotal(locale);
  if (total === 0) {
    const booking = mockBusinessBookings(locale).find((b) => b.id === id);
    return booking ? { state: "ok", source: "mock", booking } : { state: "not_found" };
  }
  if (!isUuid(id)) return { state: "not_found" };
  const client = await businessClient(locale);
  if (!client || total === null) return { state: "error" };
  const [result, names] = await Promise.all([
    getData(client, `${RESERVATIONS}/${id}`, ""),
    customerNames(locale),
  ]);
  if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
  const booking = isRow(result.data) ? toBookingDetails(result.data, locale, names) : null;
  return booking ? { state: "ok", source: "api", booking } : { state: "not_found" };
}

/** Company or user name of the owner for the workspace card (`GET /business/profile` -> `user`). */
export const getWorkspaceName = cache(async (locale: Locale): Promise<string | null> => {
  const client = await businessClient(locale);
  if (!client) return null;
  const result = await getData(client, "/api/v1/business/profile", "");
  return result.ok ? profileName(result.data) : null;
});
