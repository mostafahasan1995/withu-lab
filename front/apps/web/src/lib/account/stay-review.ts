import type { Locale } from "@withu/i18n";
import { localized, obj } from "@/lib/business/map";

/**
 * «قيّم إقامتك» (design A07): the guest rates a finished booking once, the unit (five criteria,
 * all required, and an optional comment) and the host (a rating and its reason, both required).
 * Pure: used by the window, its server action and the tests. Backend (withunew-back, ordinary
 * token, only the caller's own bookings):
 * - GET  ordinaries/reservation          each booking has `can_review` (finished: confirmed and its
 *                                        check-out passed; not reviewed yet) and `reviewed`
 * - POST ordinaries/reservation/:id/review  `{ cleanliness, accuracy, check_in, communication,
 *        value, reason?, host_rating, host_reason }` (whole stars 1-5): both reviews in one
 *        transaction; 404 another user's booking, 422 not finished, 409 already reviewed
 */

/** The unit's criteria, in the design's order (the request's field names). */
export const UNIT_CRITERIA = [
  "cleanliness",
  "accuracy",
  "check_in",
  "communication",
  "value",
] as const;
export type UnitCriterion = (typeof UNIT_CRITERIA)[number];

/** Every field of the window that can be wrong. */
export type StayReviewField = UnitCriterion | "host_rating" | "host_reason";

/** Stars 1..5, or null while not chosen. */
export type Stars = number | null;

export type StayReviewValues = Record<UnitCriterion | "host_rating", Stars> & {
  /** Comment on the unit (optional). */
  reason: string;
  host_reason: string;
};

export const emptyStayReview: StayReviewValues = {
  cleanliness: null,
  accuracy: null,
  check_in: null,
  communication: null,
  value: null,
  host_rating: null,
  reason: "",
  host_reason: "",
};

/** Longest comment / reason the window takes. */
export const REVIEW_TEXT_MAX = 1000;

const isStars = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5;

/**
 * «التقييم العام»: the average of the criteria chosen so far, to one decimal (the backend saves the
 * average of the five: 4, 2, 1, 4, 3 -> 2.8); null before the first one.
 */
export function overallOf(values: Pick<StayReviewValues, UnitCriterion>): number | null {
  const chosen = UNIT_CRITERIA.map((c) => values[c]).filter(isStars);
  if (chosen.length === 0) return null;
  const sum = chosen.reduce((a, b) => a + b, 0);
  return Math.round((sum / chosen.length) * 10) / 10;
}

/** The overall rating as the chip shows it: always one decimal (`2.8`, `4.0`). */
export const formatOverall = (value: number | null) => (value === null ? "–" : value.toFixed(1));

export type StayReviewBody = Record<UnitCriterion | "host_rating", number> & {
  reason?: string;
  host_reason: string;
};

/** The request body, or the fields that are still missing (in the window's order). */
export function checkStayReview(
  values: StayReviewValues,
): { ok: true; body: StayReviewBody } | { ok: false; missing: StayReviewField[] } {
  const missing: StayReviewField[] = [];
  for (const c of UNIT_CRITERIA) if (!isStars(values[c])) missing.push(c);
  if (!isStars(values.host_rating)) missing.push("host_rating");
  const hostReason = values.host_reason.trim().slice(0, REVIEW_TEXT_MAX);
  if (!hostReason) missing.push("host_reason");
  if (missing.length) return { ok: false, missing };
  const reason = values.reason.trim().slice(0, REVIEW_TEXT_MAX);
  return {
    ok: true,
    body: {
      cleanliness: values.cleanliness as number,
      accuracy: values.accuracy as number,
      check_in: values.check_in as number,
      communication: values.communication as number,
      value: values.value as number,
      ...(reason ? { reason } : {}),
      host_rating: values.host_rating as number,
      host_reason: hostReason,
    },
  };
}

export type StayReviewResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "invalid"
        | "already"
        | "session"
        | "not_found"
        | "rate_limited"
        | "unavailable"
        | "backend";
      /** The backend's (translated) text, when it gave one. */
      message?: string;
      missing?: StayReviewField[];
    };

/** The unit as the window shows it: its title and its address line (city - street - district). */
export type ReviewUnit = { title: string; address: string | null };

/** The booking's first unit and its property's address, from a reservation row. */
export function reviewUnitOf(row: Record<string, unknown>, locale: Locale): ReviewUnit | null {
  const unit = Array.isArray(row.units) ? obj(row.units[0]) : {};
  const title = localized(unit, "title", locale) ?? localized(obj(row.property), "name", locale);
  if (!title) return null;
  const location = obj(obj(row.property).location);
  const address = (["city", "street", "neighborhood"] as const)
    .map((key) => localized(location, key, locale))
    .filter((part, i, all): part is string => !!part && all.indexOf(part) === i)
    .join("-");
  return { title, address: address || null };
}

/** The bookings page shows "your review was sent" after the window closes (`?notice=reviewed`). */
export const REVIEWED_NOTICE = "reviewed";
