import { riyadhDayOf } from "./format";
import type { SearchParams } from "./query";

/**
 * The HR record lists of the business area: attendance ("الحضور"), salaries ("الرواتب"),
 * end-of-service benefits ("المستحقات") and social insurance plans ("التأمينات الاجتماعية").
 * Every choice is a URL search param, so the pages render on the server and work without
 * JavaScript: `?search=&hide=&page=` (salaries also `?year=&month=`) and one dialog at a time:
 * `?add=1`, `?edit=<id>` or `?delete=<id>` (insurance plans only can be edited and deleted).
 * The rows and backend routes are in ./hr-records-rows.ts and ./hr-records-data.ts.
 */

export type HrKind = "attendance" | "salaries" | "entitlements" | "insurance";
export const HR_KINDS: readonly HrKind[] = ["attendance", "salaries", "entitlements", "insurance"];

/** Pages of the HR group (paths without the locale prefix). */
export const hrRoutes: Record<HrKind, string> = {
  attendance: "/business/hr/attendance",
  salaries: "/business/hr/salaries",
  entitlements: "/business/hr/entitlements",
  insurance: "/business/hr/insurance",
};

/** Columns of each list in the design's order; "Columns" can hide any of them. */
export const HR_COLUMNS = {
  attendance: ["employee", "jobTitle", "date", "entry", "exit", "duration"],
  salaries: [
    "employee",
    "salary",
    "transport",
    "housing",
    "commission",
    "delayTime",
    "delayAmount",
    "workHours",
    "overtime",
    "overtimeAmount",
    "rewards",
    "discounts",
    "socialInsurance",
    "advances",
    "pledges",
    "net",
  ],
  entitlements: ["number", "employee", "reason", "date", "amount", "note"],
  insurance: [
    "number",
    "name",
    "employeeShare",
    "companyShare",
    "deductionsAccount",
    "expensesAccount",
    "date",
  ],
} as const satisfies Record<HrKind, readonly string[]>;
export type HrColumn = (typeof HR_COLUMNS)[HrKind][number];

export type HrFilters = {
  /** Attendance: employee name or a `YYYY-MM-DD` day; benefits: also the reason; plans: name. */
  search: string | null;
  /** Hidden columns, in the list's column order. */
  hide: HrColumn[];
  page: number;
  /** Salaries: the month shown (the current one by default); null on the other lists. */
  year: number | null;
  month: number | null;
};

export type HrPage<Row> = {
  rows: Row[];
  /** Rows matching the filters (all pages). */
  total: number;
  page: number;
  lastPage: number;
};

export type HrResult<Row> = ({ state: "ok" } & HrPage<Row>) | { state: "error" };

/** Note on the list after a write (`?notice=`). */
export const HR_NOTICES = ["created", "updated", "deleted", "delete_failed"] as const;
export type HrNotice = (typeof HR_NOTICES)[number];

export type HrDialog =
  { type: "add" } | { type: "edit"; id: string } | { type: "delete"; id: string };

/** Kinds whose rows can be added from the page (design: the "اضافة" button). */
export const HR_ADDABLE: readonly HrKind[] = ["attendance", "entitlements", "insurance"];
/** Kinds whose rows can be edited and deleted (design: the row menu). */
export const HR_EDITABLE: readonly HrKind[] = ["insurance"];

export const HR_PER_PAGE = 10;
const MAX_PAGE = 100_000;
const MAX_SEARCH = 50;
/** First year of the salary month select. */
export const FIRST_PAYROLL_YEAR = 2020;

const all = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value : value === undefined ? [] : [value];
const first = (value: string | string[] | undefined) => all(value)[0] ?? "";

const oneOf = <T extends string>(list: readonly T[], value: string): T | null =>
  (list as readonly string[]).includes(value) ? (value as T) : null;

const isId = (id: string) => id.length > 0 && id.length <= 64 && /^[\w-]+$/.test(id);

/** This month in app time (Asia/Riyadh). */
export function currentMonth(now: Date = new Date()): { year: number; month: number } {
  const day = riyadhDayOf(now) ?? now.toISOString().slice(0, 10);
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) };
}

/** Years of the salary select: from 2020 to next year. */
export function payrollYears(now: Date = new Date()): number[] {
  const last = currentMonth(now).year + 1;
  return Array.from({ length: last - FIRST_PAYROLL_YEAR + 1 }, (_, i) => last - i);
}

const intIn = (value: string, min: number, max: number): number | null => {
  if (!/^\d{1,4}$/.test(value)) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
};

/** URL search params -> filters. Anything invalid is dropped, never an error. */
export function parseHrFilters(kind: HrKind, params: SearchParams, now = new Date()): HrFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  const filters: HrFilters = {
    search: search || null,
    hide: HR_COLUMNS[kind].filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
    year: null,
    month: null,
  };
  if (kind !== "salaries") return filters;
  const current = currentMonth(now);
  return {
    ...filters,
    year: intIn(first(params.year), FIRST_PAYROLL_YEAR, current.year + 1) ?? current.year,
    month: intIn(first(params.month), 1, 12) ?? current.month,
  };
}

export const parseHrNotice = (params: SearchParams): HrNotice | null =>
  oneOf(HR_NOTICES, first(params.notice));

/** The dialog of the URL; the first one wins when several are given. */
export function parseHrDialog(kind: HrKind, params: SearchParams): HrDialog | null {
  if (HR_EDITABLE.includes(kind)) {
    const remove = first(params.delete).trim();
    if (isId(remove)) return { type: "delete", id: remove };
    const edit = first(params.edit).trim();
    if (isId(edit)) return { type: "edit", id: edit };
  }
  return HR_ADDABLE.includes(kind) && first(params.add) === "1" ? { type: "add" } : null;
}

export const noHrFilters = (kind: HrKind, now = new Date()): HrFilters =>
  parseHrFilters(kind, {}, now);

/** Href of a list with these filters, optionally with a notice or a dialog open. */
export function hrHref(
  kind: HrKind,
  f: HrFilters,
  extra: { notice?: HrNotice; dialog?: HrDialog } = {},
): string {
  const query = new URLSearchParams();
  if (f.year !== null) query.set("year", String(f.year));
  if (f.month !== null) query.set("month", String(f.month));
  if (f.search) query.set("search", f.search);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  const dialog = extra.dialog;
  if (dialog?.type === "add") query.set("add", "1");
  if (dialog?.type === "edit") query.set("edit", dialog.id);
  if (dialog?.type === "delete") query.set("delete", dialog.id);
  const text = query.toString();
  return text ? `${hrRoutes[kind]}?${text}` : hrRoutes[kind];
}

/**
 * The list filters of a list href sent back by a form (`back`); anything that is not a URL of
 * this list gives the plain list, so the forms cannot redirect elsewhere.
 */
export function filtersOfHrHref(kind: HrKind, href: unknown, now = new Date()): HrFilters {
  const base = hrRoutes[kind];
  if (typeof href !== "string" || (href !== base && !href.startsWith(`${base}?`))) {
    return noHrFilters(kind, now);
  }
  const query = new URLSearchParams(href.slice(base.length + 1));
  return parseHrFilters(kind, Object.fromEntries(query.entries()), now);
}

/** The same columns with one shown or hidden. */
export function toggledHrColumns(kind: HrKind, hide: HrColumn[], column: HrColumn): HrColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return (HR_COLUMNS[kind] as readonly HrColumn[]).filter((c) => next.includes(c));
}

/** Query of a paged backend list: `page`, `per_page` and `search` (a leading `#` dropped). */
export function hrListQuery(f: HrFilters, perPage = HR_PER_PAGE): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  const search = f.search?.trim().replace(/^#/, "");
  if (search) query.set("search", search);
  return query.toString();
}

/** Query of the payroll: `year` and `month` (the backend answers zeros without both). */
export const payrollQuery = (f: HrFilters): string =>
  f.year !== null && f.month !== null ? `year=${f.year}&month=${f.month}` : "";

/** A Laravel page body (`{ data, total, current_page, last_page }`) -> rows and counts. */
export function hrPageOf<Row>(
  body: unknown,
  toRow: (raw: unknown) => Row | null,
): HrPage<Row> | null {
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

/** One page of rows the backend sends all at once (the payroll is not paged). */
export function pageOfAll<Row>(rows: Row[], page: number, perPage = HR_PER_PAGE): HrPage<Row> {
  const lastPage = Math.max(1, Math.ceil(rows.length / perPage));
  const current = Math.min(Math.max(1, page), lastPage);
  return {
    rows: rows.slice((current - 1) * perPage, current * perPage),
    total: rows.length,
    page: current,
    lastPage,
  };
}

/** Lower-cased, without Arabic diacritics and tatweel, for the payroll name search. */
export const foldText = (value: string) => value.toLowerCase().replace(/[ً-ٟـ]/g, "").trim();
