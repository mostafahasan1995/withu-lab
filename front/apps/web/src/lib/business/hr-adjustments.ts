import type { SearchParams } from "./query";

/**
 * Pay adjustments of the HR group: bonuses ("المكافآت"), deductions ("الخصومات") and advances
 * ("السلف") (designs hr-bonuses / hr-deductions / hr-advances). Every choice is a URL search
 * param, so the pages render on the server and work without JavaScript:
 * `?search=&hide=&page=` and one dialog at a time: `?add=1`, `?edit=<id>` or `?delete=<id>`.
 * Backend (withunew-back src/hr, business token; each route only touches the owner's rows):
 * - bonuses:    GET/POST humanResourcesSection/reward,   PUT/DELETE reward/:id
 * - deductions: GET/POST humanResourcesSection/discount, PUT/DELETE discount/:id
 * - advances:   GET/POST humanResourcesSection/advance,  PUT/DELETE advance/:id
 * The lists search the employee (name, job title, mobile), the readable number, the type, the
 * description or a `YYYY-MM-DD` day. Payroll (GET humanResourcesSection/payroll) already adds
 * the bonuses and takes off the deductions and advances; this page does no pay math.
 */

export type HrAdjustKind = "bonuses" | "deductions" | "advances";
export const HR_ADJUST_KINDS: readonly HrAdjustKind[] = ["bonuses", "deductions", "advances"];

/** Pages of the HR group built here (the sidebar links come from the HR shell entry). */
export const hrAdjustRoutes = {
  bonuses: "/business/hr/bonuses",
  deductions: "/business/hr/deductions",
  advances: "/business/hr/advances",
} as const satisfies Record<HrAdjustKind, string>;

const SECTION = "/api/v1/business/humanResourcesSection";

/** Backend list / create route of each kind (`/:id` to edit or delete). */
export const hrAdjustPaths = {
  bonuses: `${SECTION}/reward`,
  deductions: `${SECTION}/discount`,
  advances: `${SECTION}/advance`,
} as const satisfies Record<HrAdjustKind, string>;

export const HR_EMPLOYEES_PATH = `${SECTION}/employee/index`;

/** Types of a bonus (`EmployeeRewardType`) and of a deduction (`EmployeeDiscountType`). */
export const BONUS_TYPES = ["commission", "awarding", "others"] as const;
export type BonusType = (typeof BONUS_TYPES)[number];
export const DEDUCTION_TYPES = [
  "violation_system",
  "advance_payment",
  "other_payments",
  "others",
] as const;
export type DeductionType = (typeof DEDUCTION_TYPES)[number];

/** Columns the owner may hide with "Columns" (the select and actions columns always stay). */
export const HR_ADJUST_COLUMNS = {
  bonuses: ["employee", "jobTitle", "phone", "amount", "type", "date"],
  deductions: ["number", "employee", "jobTitle", "phone", "amount", "type", "date"],
  advances: ["number", "employee", "jobTitle", "phone", "amount", "monthly", "date", "status"],
} as const satisfies Record<HrAdjustKind, readonly string[]>;
export type HrAdjustColumn = (typeof HR_ADJUST_COLUMNS)[HrAdjustKind][number];

export type HrAdjustFilters = {
  /** Employee name, job title or mobile, the number (`#12`), the type or a day. */
  search: string | null;
  /** Hidden columns, in the list's column order. */
  hide: HrAdjustColumn[];
  page: number;
};

export type HrAdjustPage<Row> = {
  rows: Row[];
  /** Rows matching the search (all pages). */
  total: number;
  page: number;
  lastPage: number;
};

export type HrAdjustResult<Row> = ({ state: "ok" } & HrAdjustPage<Row>) | { state: "error" };

/** Notice on the list after a write (`?notice=`). */
export const HR_ADJUST_NOTICES = [
  "created",
  "updated",
  "deleted",
  "update_failed",
  "delete_failed",
] as const;
export type HrAdjustNotice = (typeof HR_ADJUST_NOTICES)[number];

/** The dialog open over the list. */
export type HrAdjustDialog =
  { type: "add" } | { type: "edit"; id: string } | { type: "delete"; id: string };

export const HR_ADJUST_PER_PAGE = 10;
const MAX_PAGE = 100_000;
const MAX_SEARCH = 50;

export const noHrAdjustFilters: HrAdjustFilters = { search: null, hide: [], page: 1 };

const all = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value : value === undefined ? [] : [value];
const first = (value: string | string[] | undefined) => all(value)[0] ?? "";

const oneOf = <T extends string>(list: readonly T[], value: string): T | null =>
  (list as readonly string[]).includes(value) ? (value as T) : null;

const isId = (id: string) => id.length > 0 && id.length <= 64 && /^[\w-]+$/.test(id);

/** URL search params -> filters. Anything invalid is dropped, never an error. */
export function parseHrAdjustFilters(kind: HrAdjustKind, params: SearchParams): HrAdjustFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    search: search || null,
    hide: HR_ADJUST_COLUMNS[kind].filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseHrAdjustNotice = (params: SearchParams): HrAdjustNotice | null =>
  oneOf(HR_ADJUST_NOTICES, first(params.notice));

/** The dialog of the URL; the first one wins when several are given. */
export function parseHrAdjustDialog(params: SearchParams): HrAdjustDialog | null {
  const remove = first(params.delete).trim();
  if (isId(remove)) return { type: "delete", id: remove };
  const edit = first(params.edit).trim();
  if (isId(edit)) return { type: "edit", id: edit };
  return first(params.add) === "1" ? { type: "add" } : null;
}

/** Href of a list with these filters, optionally with a notice or a dialog open. */
export function hrAdjustHref(
  kind: HrAdjustKind,
  f: HrAdjustFilters,
  extra: { notice?: HrAdjustNotice; dialog?: HrAdjustDialog } = {},
): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  const dialog = extra.dialog;
  if (dialog?.type === "add") query.set("add", "1");
  if (dialog?.type === "edit") query.set("edit", dialog.id);
  if (dialog?.type === "delete") query.set("delete", dialog.id);
  const text = query.toString();
  const base = hrAdjustRoutes[kind];
  return text ? `${base}?${text}` : base;
}

/**
 * The list filters of a list href sent back by a form (`back`); anything that is not a URL of
 * this list gives the plain list, so the forms cannot redirect elsewhere.
 */
export function filtersOfHrAdjustHref(kind: HrAdjustKind, href: unknown): HrAdjustFilters {
  const base = hrAdjustRoutes[kind];
  if (typeof href !== "string" || (href !== base && !href.startsWith(`${base}?`))) {
    return noHrAdjustFilters;
  }
  const query = new URLSearchParams(href.slice(base.length + 1));
  return parseHrAdjustFilters(kind, Object.fromEntries(query.entries()));
}

/** The same columns with one shown or hidden. */
export function toggledHrAdjustColumns(
  kind: HrAdjustKind,
  hide: HrAdjustColumn[],
  column: HrAdjustColumn,
): HrAdjustColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return HR_ADJUST_COLUMNS[kind].filter((c) => next.includes(c));
}

/** Query of the backend list: `page`, `per_page` and `search` (without a leading `#`). */
export function hrAdjustListQuery(f: HrAdjustFilters, perPage = HR_ADJUST_PER_PAGE): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  const search = f.search?.trim().replace(/^#/, "");
  if (search) query.set("search", search);
  return query.toString();
}

export const isHrAdjustKind = (value: unknown): value is HrAdjustKind =>
  typeof value === "string" && (HR_ADJUST_KINDS as readonly string[]).includes(value);
