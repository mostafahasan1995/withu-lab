import type { SearchParams } from "./query";
import { businessRoutes } from "./routes";

/**
 * Lists of the pricing group shared by coupons ("أكواد الخصم"), offers ("العروض") and deals
 * ("الصفقات"): filters, URLs and dialogs. Every choice is a URL search param, so the pages render
 * on the server and work without JavaScript:
 * `?status=&search=&sort=&hide=&page=` and one dialog at a time: `?add=1`, `?edit=<id>`,
 * `?delete=<id>&delete=<id>` (bulk) or, for deals, `?deal=<unit id>` (the price dialog).
 * The rows, columns and backend routes of each list are in ./coupons.ts, ./offers.ts and
 * ./deals.ts.
 */

export type PromoKind = "coupons" | "offers" | "deals";
export const PROMO_KINDS: readonly PromoKind[] = ["coupons", "offers", "deals"];

export type PromoStatus = "active" | "inactive";
export const PROMO_STATUSES: readonly PromoStatus[] = ["active", "inactive"];

export type PromoSort = "newest" | "oldest";
export const PROMO_SORTS: readonly PromoSort[] = ["newest", "oldest"];

/** Columns the owner may hide with "Columns" (the select and actions columns always stay). */
export const PROMO_COLUMNS = {
  coupons: ["number", "name", "code", "usage", "remaining", "value", "from", "to", "status"],
  offers: ["number", "name", "property", "unit", "usage", "value", "from", "to", "status"],
  deals: ["number", "unit", "price", "dealPrice", "timer", "setPrice", "approval"],
} as const satisfies Record<PromoKind, readonly string[]>;
export type PromoColumn = (typeof PROMO_COLUMNS)[PromoKind][number];

export type PromoFilters = {
  status: PromoStatus | null;
  /** Coupons: part of the code; offers: the offer number or name; deals: the deal number. */
  search: string | null;
  sort: PromoSort;
  /** Hidden columns, in the list's column order. */
  hide: PromoColumn[];
  page: number;
};

export type PromoPage<Row> = {
  rows: Row[];
  /** Rows matching the filters (all pages). */
  total: number;
  page: number;
  lastPage: number;
};

export type PromoResult<Row> = ({ state: "ok" } & PromoPage<Row>) | { state: "error" };

/** Notice on the list after a write (`?notice=`). */
export const PROMO_NOTICES = [
  "created",
  "updated",
  "deleted",
  "update_failed",
  "delete_failed",
  "conflict",
] as const;
export type PromoNotice = (typeof PROMO_NOTICES)[number];

/** The dialog open over the list. */
export type PromoDialog =
  | { type: "add" }
  | { type: "edit"; id: string }
  | { type: "delete"; ids: string[] }
  | { type: "deal"; unitId: string };

export const PROMOS_PER_PAGE = 10;
const MAX_PAGE = 100_000;
const MAX_SEARCH = 50;
/** Most rows one bulk delete takes (a page holds 10). */
export const MAX_BULK = 100;

export const noPromoFilters: PromoFilters = {
  status: null,
  search: null,
  sort: "newest",
  hide: [],
  page: 1,
};

const all = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value : value === undefined ? [] : [value];
const first = (value: string | string[] | undefined) => all(value)[0] ?? "";

const oneOf = <T extends string>(list: readonly T[], value: string): T | null =>
  (list as readonly string[]).includes(value) ? (value as T) : null;

const isId = (id: string) => id.length > 0 && id.length <= 64 && /^[\w-]+$/.test(id);

/** URL search params -> filters. Anything invalid is dropped, never an error. */
export function parsePromoFilters(kind: PromoKind, params: SearchParams): PromoFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    status: oneOf(PROMO_STATUSES, first(params.status)),
    search: search || null,
    sort: oneOf(PROMO_SORTS, first(params.sort)) ?? "newest",
    hide: PROMO_COLUMNS[kind].filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parsePromoNotice = (params: SearchParams): PromoNotice | null =>
  oneOf(PROMO_NOTICES, first(params.notice));

/** The dialog of the URL; the first one wins when several are given. */
export function parsePromoDialog(kind: PromoKind, params: SearchParams): PromoDialog | null {
  const ids = [...new Set(all(params.delete).flatMap((v) => v.split(",")))]
    .map((id) => id.trim())
    .filter(isId)
    .slice(0, MAX_BULK);
  if (ids.length) return { type: "delete", ids };
  if (kind === "deals") {
    const unitId = first(params.deal).trim();
    return isId(unitId) ? { type: "deal", unitId } : null;
  }
  const edit = first(params.edit).trim();
  if (isId(edit)) return { type: "edit", id: edit };
  return first(params.add) === "1" ? { type: "add" } : null;
}

export const hasPromoSearch = (f: PromoFilters) => Boolean(f.search || f.status);

export const promoBase = (kind: PromoKind) => businessRoutes[kind];

/** Href of a list with these filters, optionally with a notice or a dialog open. */
export function promoHref(
  kind: PromoKind,
  f: PromoFilters,
  extra: { notice?: PromoNotice; dialog?: PromoDialog } = {},
): string {
  const query = new URLSearchParams();
  if (f.status) query.set("status", f.status);
  if (f.search) query.set("search", f.search);
  if (f.sort !== "newest") query.set("sort", f.sort);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  const dialog = extra.dialog;
  if (dialog?.type === "add") query.set("add", "1");
  if (dialog?.type === "edit") query.set("edit", dialog.id);
  if (dialog?.type === "delete") query.set("delete", dialog.ids.join(","));
  if (dialog?.type === "deal") query.set("deal", dialog.unitId);
  const text = query.toString();
  const base = promoBase(kind);
  return text ? `${base}?${text}` : base;
}

/**
 * The list filters of a list href sent back by a form (`back`); anything that is not a URL of
 * this list gives the plain list, so the forms cannot redirect elsewhere.
 */
export function filtersOfPromoHref(kind: PromoKind, href: unknown): PromoFilters {
  const base = promoBase(kind);
  if (typeof href !== "string" || (href !== base && !href.startsWith(`${base}?`))) {
    return noPromoFilters;
  }
  const query = new URLSearchParams(href.slice(base.length + 1));
  return parsePromoFilters(kind, Object.fromEntries(query.entries()));
}

/** The same columns with one shown or hidden. */
export function toggledPromoColumns(
  kind: PromoKind,
  hide: PromoColumn[],
  column: PromoColumn,
): PromoColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return PROMO_COLUMNS[kind].filter((c) => next.includes(c));
}

/**
 * Query of the backend list: `page`, `per_page`, `status`, `sort=oldest` and the search under
 * the list's own key (`code` for coupons, `search` for the others).
 */
export function promoListQuery(
  f: PromoFilters,
  searchKey: "code" | "search",
  perPage = PROMOS_PER_PAGE,
): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  if (f.status) query.set("status", f.status);
  if (f.sort === "oldest") query.set("sort", "oldest");
  const search = f.search?.trim().replace(/^#/, "");
  if (search) query.set(searchKey, search);
  return query.toString();
}

/** A Laravel page body (`{ data, total, current_page, last_page }`) -> rows and counts. */
export function promoPageOf<Row>(
  body: unknown,
  toRow: (raw: unknown) => Row | null,
): PromoPage<Row> | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const page = body as Record<string, unknown>;
  if (!Array.isArray(page.data)) return null;
  const int = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const rows = page.data.map(toRow).filter((row): row is Row => row !== null);
  return {
    rows,
    total: int(page.total, rows.length),
    page: int(page.current_page, 1),
    lastPage: Math.max(1, int(page.last_page, 1)),
  };
}

/** A whole number of the backend (`5` or `"5"`), or 0. */
export function wholeOf(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : 0;
}

/** A backend amount (`"10"`, `"12.5"`, `10`) -> number, or null. */
export function amountOf(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** `#12` for a readable number, or null. */
export function readableNumber(value: unknown): string | null {
  if (typeof value === "number") return String(value);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export type DiscountType = "fixed" | "percent";
export const DISCOUNT_TYPES: readonly DiscountType[] = ["fixed", "percent"];
export const discountTypeOf = (value: unknown): DiscountType =>
  value === "percent" ? "percent" : "fixed";
