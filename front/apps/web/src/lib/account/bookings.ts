import type { Locale } from "@withu/i18n";
import { bookingRowsOf, isRow, localized, num, obj } from "@/lib/business/map";
import { unitCoverOf } from "@/lib/media";
import type { BookingFilters, BookingRow, BookingsList } from "@/lib/business/types";
import { accountRoutes } from "./routes";
import { reviewUnitOf, type ReviewUnit } from "./stay-review";

/**
 * "حجوزاتي" (design user-dashboard bookings): the signed-in user's own bookings. Pure: used by
 * the page, the menu and the tests. Backend (withunew-back, ordinary token, only the caller's
 * reservations):
 * - GET  ordinaries/reservation?page=&per_page=&search=&status=   list with `can_cancel`
 *        (`search`: booking number, property name or unit title)
 * - GET  ordinaries/reservation/:id                                one booking (404 for others)
 * - POST ordinaries/reservation/cancellation/:id/false             cancel now
 * - POST ordinaries/reservation/cancellation/:id/true  `{reason}`  ask for the cancellation
 * - PUT  ordinaries/reservation/complete/:id           "ادفع الآن" (src/lib/stays/checkout-actions.ts)
 * The URL keeps the filters (`?q=&status=&page=`, the expanded card: `?booking=`), parsed with the
 * business list's helpers (src/lib/business/query.ts).
 */

/**
 * What "ادفع الآن" offers for a booking that waits for its payment: the deposit (`partial_amount`
 * of its price snapshot, only when the unit has a deposit), the full amount, and what is left
 * after the deposit.
 */
export type PayOptions = { deposit: number | null; total: number; balance: number };

/** The unit as the pay window shows it ("ملخص الوحدة"): cover, title, place and rating. */
export type PayUnit = {
  photo: string | null;
  title: string;
  /** City · neighborhood. */
  place: string | null;
  /** The unit's overall rating; null without reviews. */
  rating: number | null;
};

/** A booking of the list, with the backend's "may still be cancelled" flag. */
export type MyBookingRow = BookingRow & {
  canCancel: boolean;
  pay: PayOptions | null;
  /** The unit books on request (the owner accepted it before the payment). */
  fromRequest: boolean;
  unitCard: PayUnit | null;
  /** Finished and not reviewed yet: the card offers «قيّم إقامتك» (./stay-review.ts). */
  canReview: boolean;
  /** The unit the review window shows. */
  reviewUnit: ReviewUnit | null;
};

/** The first booked unit and its property's place, for the pay window. */
export function payUnitOf(row: Record<string, unknown>, locale: Locale): PayUnit | null {
  const unit = Array.isArray(row.units) ? obj(row.units[0]) : {};
  const title = localized(unit, "title", locale) ?? localized(obj(row.property), "name", locale);
  if (!title) return null;
  const location = obj(obj(row.property).location);
  const place = [localized(location, "city", locale), localized(location, "neighborhood", locale)]
    .filter(Boolean)
    .join(" · ");
  const rating = num(obj(unit.rating_details).current_overall_rating);
  return {
    photo: unitCoverOf(unit),
    title,
    place: place || null,
    rating: rating !== null && rating > 0 ? rating : null,
  };
}

/** The pay options of a reservation row (null when it has no final price). */
export function payOptionsOf(row: Record<string, unknown>): PayOptions | null {
  const total = num(row.final_price);
  if (total === null) return null;
  const details = obj(row.price_calculation_details);
  const units = Array.isArray(details.details_unit_prices) ? details.details_unit_prices : [];
  const percent = num(obj(units[0]).deposit) ?? 0;
  const deposit = percent > 0 ? num(details.partial_amount) : null;
  return {
    deposit,
    total,
    balance: deposit === null ? 0 : (num(details.balance) ?? Math.max(0, total - deposit)),
  };
}
export type MyBookingsList = Omit<BookingsList, "rows"> & { rows: MyBookingRow[] };
export type MyBookingsResult = ({ state: "ok" } & MyBookingsList) | { state: "error" };

/** Href of the bookings page with these filters (and optionally an expanded booking or a note). */
export function myBookingsHref(
  f: BookingFilters,
  extra: { booking?: string | null; notice?: string | null } = {},
): string {
  const query = new URLSearchParams();
  if (f.search) query.set("q", f.search);
  if (f.status) query.set("status", f.status);
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.booking) query.set("booking", extra.booking);
  if (extra.notice) query.set("notice", extra.notice);
  const text = query.toString();
  return text ? `${accountRoutes.bookings}?${text}` : accountRoutes.bookings;
}

/** Query of `GET ordinaries/reservation`: page, size, search and status (newest first). */
export function myBookingsQuery(f: BookingFilters, perPage: number): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  if (f.search) query.set("search", f.search);
  if (f.status) query.set("status", f.status);
  return query.toString();
}

/** The list's rows with `can_cancel` (bad rows dropped). */
export function myBookingRowsOf(page: unknown, locale: Locale): MyBookingRow[] {
  const raw = isRow(page) && Array.isArray(page.data) ? page.data.filter(isRow) : [];
  const byId = new Map(raw.map((row) => [String(row.id), row]));
  return bookingRowsOf(page, locale).map((row) => {
    const source = byId.get(row.id);
    const units = source && Array.isArray(source.units) ? source.units : [];
    return {
      ...row,
      canCancel: source?.can_cancel === true,
      pay: row.status === "payment_pending" && source ? payOptionsOf(source) : null,
      fromRequest: obj(units[0]).reservation_type === "request",
      unitCard: source ? payUnitOf(source, locale) : null,
      canReview: source?.can_review === true,
      reviewUnit: source ? reviewUnitOf(source, locale) : null,
    };
  });
}

/**
 * How "الغاء" goes for this booking under the backend's rules for tenants: a confirmed WithU
 * booking needs a cancellation request with a reason (the lessor's side decides), anything else
 * is cancelled at once. The backend checks again (dates, the lessor's terms, reception bookings).
 */
export type CancelMode = "now" | "request";
export const cancelModeOf = (row: Pick<BookingRow, "status" | "source">): CancelMode =>
  row.status === "accept" && row.source !== "reception" ? "request" : "now";

/** Longest reason sent with a cancellation request. */
export const REASON_MAX = 500;

/** Why the backend refused a cancellation, from its (English) texts. */
export const CANCEL_REFUSALS = [
  "passed",
  "terms",
  "request_needed",
  "reception",
  "already_requested",
  "already_cancelled",
  "reason",
] as const;
export type CancelRefusal = (typeof CANCEL_REFUSALS)[number];

const REFUSAL_TEXTS: [CancelRefusal, RegExp][] = [
  ["passed", /date has passed/i],
  ["terms", /violates the lessor's terms/i],
  ["request_needed", /submit a cancellation request/i],
  ["reception", /through reception/i],
  ["already_requested", /request has already been submitted/i],
  ["already_cancelled", /already been canceled/i],
  ["reason", /reason field is required/i],
];

export function cancelRefusalOf(message: string | undefined): CancelRefusal | null {
  if (!message) return null;
  return REFUSAL_TEXTS.find(([, pattern]) => pattern.test(message))?.[0] ?? null;
}

export type CancelResult =
  | { ok: true; mode: CancelMode }
  | {
      ok: false;
      error: "session" | "not_found" | "rate_limited" | "unavailable" | "backend" | "reason";
      refusal?: CancelRefusal;
      message?: string;
    };
