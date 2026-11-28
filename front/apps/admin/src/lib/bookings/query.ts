import { routes } from "@/components/shell/nav";
import { isBookingStatus } from "@/lib/dashboard/types";
import type { BookingFilters, BookingRow, BookingsList } from "./types";

/** Rows per page of the table. */
export const PER_PAGE = 10;
/** Most rows the backend returns at once (`MAX_PER_PAGE`); the text search scans this many. */
export const SEARCH_WINDOW = 100;

const MAX_PAGE = 100_000;
const MAX_QUERY = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export const isUuid = (value: string) => UUID.test(value);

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
  return {
    q: first(params.q).trim().slice(0, MAX_QUERY),
    status: isBookingStatus(status) ? status : null,
    from,
    to,
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

/** Booking id of the open drawer (`?booking=`), or null. */
export function parseSelected(params: SearchParams): string | null {
  const id = first(params.booking).trim();
  return id && id.length <= 64 && /^[\w-]+$/.test(id) ? id : null;
}

export const hasFilters = (f: BookingFilters) => Boolean(f.q || f.status || f.from || f.to);

/** True when the text search runs here (the backend has no search param). */
export const searchesLocally = (f: BookingFilters) => Boolean(f.q) && !isUuid(f.q);

/**
 * Query string of `GET /admin/reservation` (backend AdminReservationsController.list):
 * `page`, `per_page`, `status`, `from_date` (check-in >=), `to_date` (check-out <=), `id`.
 * A text search asks for the first `SEARCH_WINDOW` rows and pages them here.
 */
export function backendQuery(f: BookingFilters): string {
  const query = new URLSearchParams();
  if (searchesLocally(f)) {
    query.set("page", "1");
    query.set("per_page", String(SEARCH_WINDOW));
  } else {
    query.set("page", String(f.page));
    query.set("per_page", String(PER_PAGE));
  }
  if (f.q && isUuid(f.q)) query.set("id", f.q);
  if (f.status) query.set("status", f.status);
  if (f.from) query.set("from_date", f.from);
  // The backend compares the full timestamp: end of the day keeps that day in the range.
  if (f.to) query.set("to_date", `${f.to} 23:59:59`);
  return query.toString();
}

/** Href of the bookings page with these filters (and optionally an open booking). */
export function bookingsHref(f: BookingFilters, extra: { booking?: string | null } = {}): string {
  const query = new URLSearchParams();
  if (f.q) query.set("q", f.q);
  if (f.status) query.set("status", f.status);
  if (f.from) query.set("from", f.from);
  if (f.to) query.set("to", f.to);
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.booking) query.set("booking", extra.booking);
  const text = query.toString();
  return text ? `${routes.bookings}?${text}` : routes.bookings;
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

const fold = (text: string) => text.toLocaleLowerCase("en-US").replace(/\s+/g, " ").trim();

/** Text match on the booking number, guest, phone, unit and property. */
export function matchesText(row: BookingRow, q: string): boolean {
  const needle = fold(q);
  if (!needle) return true;
  if (isUuid(q)) return row.id.toLowerCase() === needle;
  return [row.code, row.guest, row.phone, row.unit, row.property].some(
    (value) => value !== null && fold(value).includes(needle),
  );
}

/** The backend filters, done in memory: for the mock data. */
export function matchesFilters(row: BookingRow, f: BookingFilters): boolean {
  if (f.status && row.status !== f.status) return false;
  if (f.from && (!row.checkIn || row.checkIn.slice(0, 10) < f.from)) return false;
  if (f.to && (!row.checkOut || row.checkOut.slice(0, 10) > f.to)) return false;
  return matchesText(row, f.q);
}

/** One page of already filtered rows. */
export function pageOf(rows: BookingRow[], page: number, perPage = PER_PAGE): BookingsList {
  const lastPage = Math.max(1, Math.ceil(rows.length / perPage));
  const current = Math.min(page, lastPage);
  return {
    rows: rows.slice((current - 1) * perPage, current * perPage),
    total: rows.length,
    page: current,
    lastPage,
    perPage,
    searchLimited: false,
  };
}
