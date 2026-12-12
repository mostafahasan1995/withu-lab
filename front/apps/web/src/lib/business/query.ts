import { businessRoutes } from "./routes";
import {
  BOOKING_SORTS,
  isBookingStatus,
  type BookingFilters,
  type BookingRow,
  type BookingSort,
  type BookingsList,
} from "./types";

/** Rows per page of the bookings table. */
export const PER_PAGE = 10;

const MAX_PAGE = 100_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export const isUuid = (value: string) => UUID.test(value);

export const noFilters: BookingFilters = {
  search: null,
  sort: "latest",
  status: null,
  from: null,
  to: null,
  page: 1,
};

/** Longest search text sent to the backend (it reads the first 100 characters). */
export const SEARCH_MAX = 100;

const isSort = (value: string): value is BookingSort =>
  (BOOKING_SORTS as readonly string[]).includes(value);

export type SearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

/** A real calendar day `YYYY-MM-DD`, or null. */
export function toDay(value: string): string | null {
  const match = DAY.exec(value.trim());
  if (!match) return null;
  const date = new Date(`${match[0]}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== match[0]
    ? null
    : match[0];
}

/** URL search params -> filters. Anything invalid is dropped, never an error. */
export function parseFilters(params: SearchParams): BookingFilters {
  const status = first(params.status);
  const page = Number.parseInt(first(params.page), 10);
  let from = toDay(first(params.from));
  let to = toDay(first(params.to));
  // A reversed range is read the way it was meant.
  if (from && to && from > to) [from, to] = [to, from];
  const search = first(params.q).trim().slice(0, SEARCH_MAX);
  const sort = first(params.sort);
  return {
    search: search || null,
    sort: isSort(sort) ? sort : "latest",
    status: isBookingStatus(status) ? status : null,
    from,
    to,
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

/** Booking id of the expanded card (`?booking=`), or null. */
export function parseSelected(params: SearchParams): string | null {
  const id = first(params.booking).trim();
  return id && id.length <= 64 && /^[\w-]+$/.test(id) ? id : null;
}

export const hasFilters = (f: BookingFilters) => Boolean(f.search || f.status || f.from || f.to);

/**
 * Query string of `GET /business/reservation` (backend BusinessReservationsController.list):
 * `page`, `per_page`, `search` (booking number or guest name), `sort` (`oldest`), `status`,
 * `from_date` (check-in >=) and `to_date` (check-out <=).
 */
export function backendQuery(f: BookingFilters, perPage = PER_PAGE): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  if (f.search) query.set("search", f.search);
  if (f.sort === "oldest") query.set("sort", "oldest");
  if (f.status) query.set("status", f.status);
  if (f.from) query.set("from_date", f.from);
  // The backend compares the full timestamp: end of the day keeps that day in the range.
  if (f.to) query.set("to_date", `${f.to} 23:59:59`);
  return query.toString();
}

/** Href of the bookings page with these filters (and optionally an expanded booking). */
export function bookingsHref(f: BookingFilters, extra: { booking?: string | null } = {}): string {
  const query = new URLSearchParams();
  if (f.search) query.set("q", f.search);
  if (f.sort === "oldest") query.set("sort", "oldest");
  if (f.status) query.set("status", f.status);
  if (f.from) query.set("from", f.from);
  if (f.to) query.set("to", f.to);
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.booking) query.set("booking", extra.booking);
  const text = query.toString();
  return text ? `${businessRoutes.bookings}?${text}` : businessRoutes.bookings;
}

/** Page numbers around the current one, `null` where "…" goes. */
export function pageWindow(current: number, last: number): (number | null)[] {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1);
  const pages = new Set([1, last, current - 1, current, current + 1]);
  const sorted = [...pages].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && n - prev > 1) out.push(null);
    out.push(n);
  });
  return out;
}

/** The backend filters, done in memory: for the mock data. */
export function matchesFilters(row: BookingRow, f: BookingFilters): boolean {
  if (f.status && row.status !== f.status) return false;
  if (f.from && (!row.checkIn || row.checkIn.slice(0, 10) < f.from)) return false;
  if (f.to && (!row.checkOut || row.checkOut.slice(0, 10) > f.to)) return false;
  return true;
}

/** One page of already filtered rows; a page past the end shows the last one. */
export function pageOf(rows: BookingRow[], page: number, perPage = PER_PAGE): BookingsList {
  const lastPage = Math.max(1, Math.ceil(rows.length / perPage));
  const current = Math.min(page, lastPage);
  return {
    rows: rows.slice((current - 1) * perPage, current * perPage),
    total: rows.length,
    page: current,
    lastPage,
    perPage,
  };
}
