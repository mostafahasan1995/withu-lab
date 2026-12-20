import type { Locale } from "@withu/i18n";
import { isRow, num } from "@/lib/business/map";
import type { SearchParams } from "@/lib/business/query";
import { REVIEW_SEARCH_MAX, toReviewRow, type ReviewRow } from "@/lib/business/reviews";
import { accountRoutes } from "./routes";

/**
 * "تقييماتي" (design user-dashboard 10): the reviews the signed-in user wrote. Pure: used by the
 * page and its tests. Backend (withunew-back, ordinary token, only the caller's own reviews):
 * - GET ordinaries/review?page=&per_page=&search=   newest first, each with its `unit`
 *   (`search`: rating, readable number, text or unit title)
 * View only, like the design. Every choice is a URL search param (`?search=&hide=&page=`).
 */

/** Columns of the table after "المعرف" (always shown), in the design's order. */
export const MY_REVIEW_COLUMNS = [
  "unit",
  "text",
  "date",
  "rating",
  "cleanliness",
  "accuracy",
  "checkIn",
  "communication",
  "value",
] as const;
export type MyReviewColumn = (typeof MY_REVIEW_COLUMNS)[number];

export type MyReviewFilters = { search: string | null; hide: MyReviewColumn[]; page: number };
export const noMyReviewFilters: MyReviewFilters = { search: null, hide: [], page: 1 };

export const MY_REVIEWS_PER_PAGE = 10;
const MAX_PAGE = 100_000;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export function parseMyReviewFilters(params: SearchParams): MyReviewFilters {
  const search = first(params.search).trim().slice(0, REVIEW_SEARCH_MAX);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    search: search || null,
    hide: MY_REVIEW_COLUMNS.filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export function myReviewsHref(f: MyReviewFilters): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  const text = query.toString();
  return text ? `${accountRoutes.reviews}?${text}` : accountRoutes.reviews;
}

export function toggledMyReviewColumns(
  hide: MyReviewColumn[],
  column: MyReviewColumn,
): MyReviewColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return MY_REVIEW_COLUMNS.filter((c) => next.includes(c));
}

/** Query of the backend list (a leading `#` of a number is dropped). */
export function myReviewsQuery(f: MyReviewFilters, perPage = MY_REVIEWS_PER_PAGE): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  const search = f.search?.trim().replace(/^#/, "").trim();
  if (search) query.set("search", search);
  return query.toString();
}

/** A review of the table: the business row (number, unit, text, date, scores) and "القيمة". */
export type MyReviewRow = ReviewRow & { value: number | null };

const scoreOf = (v: unknown): number | null => {
  const n = num(v);
  return n === null ? null : Math.min(5, Math.max(0, n));
};

export function toMyReviewRow(raw: unknown, locale: Locale): MyReviewRow | null {
  const row = toReviewRow(raw, locale);
  return row && isRow(raw) ? { ...row, value: scoreOf(raw.value) } : null;
}

export type MyReviewsPage = { rows: MyReviewRow[]; total: number; page: number; lastPage: number };
export type MyReviewsResult = ({ state: "ok" } & MyReviewsPage) | { state: "error" };

export function myReviewsPageOf(body: unknown, locale: Locale): MyReviewsPage | null {
  if (!isRow(body) || !Array.isArray(body.data)) return null;
  const rows = body.data
    .map((row) => toMyReviewRow(row, locale))
    .filter((row): row is MyReviewRow => row !== null);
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

/** A score as the design shows it: `3`, `4.5`; "-" without one. */
export const scoreText = (score: number | null) =>
  score === null ? "-" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(score);
