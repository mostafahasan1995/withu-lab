import type { Locale } from "@withu/i18n";
import { isRow, localized, num, obj, str } from "./map";
import { isUuid, type SearchParams } from "./query";

/**
 * Reviews of the owner's units ("تقييم العقارات", design business-reviews). Pure: used by the
 * page and its tests. Backend (withunew-back):
 * - GET business/review/unitWithFiltersAndSearch?page=&per_page=&search=&unit_id=
 *   the reviews of the owner's own units only (`search`: rating, readable number, text, unit
 *   title or the guest's name), each with its `unit` (`id`, `title`, `property_id`) and the
 *   guest (`user_ordinary`: `username`, `company_name`, `city`, `image`), newest first.
 * - GET business/PriceInterfaceSection/getUnitsForBusiness   the units of the "Unit" filter.
 * View only: guests write and delete their reviews in the app. Every choice is a URL search
 * param (`?search=&unit=&hide=&page=`, the scores dialog: `?view=<review id>`).
 * Experience reviews ("تقييم التجارب") have no backend yet: that page shows an empty state.
 */

export const reviewsHref = "/business/reviews";
export const unitReviewsHref = "/business/reviews/units";
export const experienceReviewsHref = "/business/reviews/experiences";

export const REVIEW_COLUMNS = ["guest", "unit", "text", "date"] as const;
export type ReviewColumn = (typeof REVIEW_COLUMNS)[number];

export type ReviewFilters = {
  search: string | null;
  /** A unit of the owner (uuid). */
  unit: string | null;
  hide: ReviewColumn[];
  page: number;
};

export const noReviewFilters: ReviewFilters = { search: null, unit: null, hide: [], page: 1 };

export const REVIEWS_PER_PAGE = 10;
export const REVIEW_SEARCH_MAX = 100;
const MAX_PAGE = 100_000;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export function parseReviewFilters(params: SearchParams): ReviewFilters {
  const search = first(params.search).trim().slice(0, REVIEW_SEARCH_MAX);
  const unit = first(params.unit).trim();
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    search: search || null,
    unit: isUuid(unit) ? unit : null,
    hide: REVIEW_COLUMNS.filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

/** The review whose scores are open (`?view=`), or null. */
export function parseReviewView(params: SearchParams): string | null {
  const id = first(params.view).trim();
  return isUuid(id) ? id : null;
}

export function reviewsListHref(f: ReviewFilters, extra: { view?: string } = {}): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.unit) query.set("unit", f.unit);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.view) query.set("view", extra.view);
  const text = query.toString();
  return text ? `${unitReviewsHref}?${text}` : unitReviewsHref;
}

export function toggledReviewColumns(hide: ReviewColumn[], column: ReviewColumn): ReviewColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return REVIEW_COLUMNS.filter((c) => next.includes(c));
}

/** Query of the backend list (a leading `#` of a number is dropped). */
export function reviewsQuery(f: ReviewFilters, perPage = REVIEWS_PER_PAGE): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  const search = f.search?.trim().replace(/^#/, "").trim();
  if (search) query.set("search", search);
  if (f.unit) query.set("unit_id", f.unit);
  return query.toString();
}

/** The scores of a review, 0..5 (the dialog's rows, in the design's order). */
export const REVIEW_SCORES = [
  "rating",
  "cleanliness",
  "accuracy",
  "checkIn",
  "communication",
] as const;
export type ReviewScore = (typeof REVIEW_SCORES)[number];

export type ReviewRow = {
  id: string;
  number: string | null;
  guest: string | null;
  guestCity: string | null;
  unitId: string | null;
  unitName: string | null;
  propertyId: string | null;
  text: string | null;
  createdAt: string | null;
  scores: Record<ReviewScore, number | null>;
};

const numberText = (v: unknown): string | null =>
  typeof v === "number" && Number.isFinite(v) ? String(v) : str(v);

const titleOf = (value: unknown, locale: Locale): string | null =>
  isRow(value) ? (str(value[locale]) ?? str(value.ar) ?? str(value.en)) : str(value);

/** A score `"4.5"` / `4.5` kept within 0..5, or null. */
const scoreOf = (v: unknown): number | null => {
  const n = num(v);
  return n === null ? null : Math.min(5, Math.max(0, n));
};

export function toReviewRow(raw: unknown, locale: Locale): ReviewRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const unit = obj(raw.unit);
  const guest = obj(raw.user_ordinary);
  return {
    id,
    number: numberText(raw.unique_id),
    guest: str(guest.username) ?? str(guest.company_name),
    guestCity: str(guest.city),
    unitId: str(unit.id) ?? str(raw.unit_id),
    unitName: titleOf(unit.title, locale),
    propertyId: str(unit.property_id),
    text: localized(raw, "reason", locale),
    createdAt: str(raw.created_at),
    scores: {
      rating: scoreOf(raw.rating),
      cleanliness: scoreOf(raw.cleanliness),
      accuracy: scoreOf(raw.accuracy),
      checkIn: scoreOf(raw.check_in),
      communication: scoreOf(raw.communication),
    },
  };
}

export type ReviewsPage = { rows: ReviewRow[]; total: number; page: number; lastPage: number };
export type ReviewsResult = ({ state: "ok" } & ReviewsPage) | { state: "error" };

export function reviewsPageOf(body: unknown, locale: Locale): ReviewsPage | null {
  if (!isRow(body) || !Array.isArray(body.data)) return null;
  const rows = body.data
    .map((row) => toReviewRow(row, locale))
    .filter((row): row is ReviewRow => row !== null);
  const int = (v: unknown, fallback: number) => {
    const n = num(v);
    return n !== null && n > 0 ? Math.trunc(n) : fallback;
  };
  return {
    rows,
    total: num(body.total) ?? rows.length,
    page: int(body.current_page, 1),
    lastPage: int(body.last_page, 1),
  };
}

/** Whole and half stars of a score (rounded to the nearest half), for the five stars. */
export function starsOf(score: number | null): ("full" | "half" | "empty")[] {
  const halves = Math.round((score ?? 0) * 2);
  return Array.from({ length: 5 }, (_, i) =>
    halves >= (i + 1) * 2 ? "full" : halves === i * 2 + 1 ? "half" : "empty",
  );
}
