import { routes } from "@/components/shell/nav";
import { BOOKING_SORTS, type BookingFilters, type BookingSort } from "./types";

/** Cards per page. */
export const PER_PAGE = 10;
/** Longest search text sent (the backend looks at 100 characters). */
export const SEARCH_MAX = 100;

const MAX_PAGE = 100_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: string) => UUID.test(value);

export type SearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

const isSort = (value: string): value is BookingSort =>
  (BOOKING_SORTS as readonly string[]).includes(value);

export const noFilters: BookingFilters = { q: "", sort: "latest", page: 1 };

/** URL search params -> filters. Anything invalid is dropped, never an error. */
export function parseFilters(params: SearchParams): BookingFilters {
  const sort = first(params.sort);
  const page = Number.parseInt(first(params.page), 10);
  return {
    q: first(params.q).trim().slice(0, SEARCH_MAX),
    sort: isSort(sort) ? sort : "latest",
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

/** Id of the expanded card (`?booking=`), or null. */
export function parseSelected(params: SearchParams): string | null {
  const id = first(params.booking).trim();
  return id && id.length <= 64 && /^[\w-]+$/.test(id) ? id : null;
}

export const hasFilters = (f: BookingFilters) => Boolean(f.q);

/**
 * Query string of `GET /admin/reservation` (backend AdminReservationsController.list):
 * `page`, `per_page`, `search` (booking number or guest name), `sort=oldest`.
 */
export function backendQuery(f: BookingFilters): string {
  const query = new URLSearchParams({ page: String(f.page), per_page: String(PER_PAGE) });
  if (f.q) query.set("search", f.q);
  if (f.sort === "oldest") query.set("sort", "oldest");
  return query.toString();
}

/** Href of the bookings page with these filters (and optionally an expanded card). */
export function bookingsHref(f: BookingFilters, extra: { booking?: string | null } = {}): string {
  const query = new URLSearchParams();
  if (f.q) query.set("q", f.q);
  if (f.sort !== "latest") query.set("sort", f.sort);
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.booking) query.set("booking", extra.booking);
  const text = query.toString();
  return text ? `${routes.bookings}?${text}` : routes.bookings;
}

/** Href of one booking's page. */
export const bookingHref = (id: string) => `${routes.bookings}/${encodeURIComponent(id)}`;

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
