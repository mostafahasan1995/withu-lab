import { isRow, str } from "./map";
import type { SearchParams } from "./query";

/**
 * The owner's cost centers ("مراكز التكلفة", design A26): the list, its URLs and the add / edit
 * dialog. Real backend data only (withunew-back `business/ERP/Accounting/cost-center`, every row
 * scoped to the signed-in owner):
 * - GET    cost-center?search=&page=&per_page=   Laravel page (per_page > 0); without per_page the
 *          backend answers every row as a plain array
 * - POST   cost-center                            name, code (both required; code unique among the
 *          owner's centers -> 422 on a duplicate)
 * - PUT    cost-center/:id                         the same two fields
 * - DELETE cost-center/:id                         soft delete (an unknown or foreign id -> 422)
 * Writes return the refreshed list; the data layer ignores the body and the page redirects with a
 * notice. Every choice of the list is a URL search param: `?search=&hide=&page=` and one dialog at
 * a time: `?add=1`, `?edit=<id>` or `?delete=<id>` (repeated for the ticked rows).
 */

/** The page (no shared route constant: the sidebar owns lib/business/routes.ts). */
export const COST_CENTERS_PATH = "/business/accounting/cost-centers";
export const COST_CENTERS_API = "/api/v1/business/ERP/Accounting/cost-center";

export const COST_CENTER_COLUMNS = ["number", "name", "code"] as const;
export type CostCenterColumn = (typeof COST_CENTER_COLUMNS)[number];

export type CostCenterRow = {
  id: string;
  /** `unique_id`, the readable number ('CC'-prefixed, e.g. "CC001", shown as `#CC001`). */
  number: string | null;
  name: string;
  /** The owner's code (e.g. "CC-01"), unique among their centers. */
  code: string;
};

export type CostCenterFilters = { search: string | null; hide: CostCenterColumn[]; page: number };
export type CostCentersPage = {
  rows: CostCenterRow[];
  total: number;
  page: number;
  lastPage: number;
};
export type CostCentersResult = ({ state: "ok" } & CostCentersPage) | { state: "error" };

export const COST_CENTER_NOTICES = ["created", "updated", "deleted", "delete_failed"] as const;
export type CostCenterNotice = (typeof COST_CENTER_NOTICES)[number];

export type CostCenterDialog =
  { type: "add" } | { type: "edit"; id: string } | { type: "delete"; ids: string[] };

export const COST_CENTERS_PER_PAGE = 10;
const MAX_SEARCH = 50;
const MAX_PAGE = 100_000;
/** Most rows deleted at once (one page). */
const MAX_DELETE = 100;
const ID = /^[0-9a-f-]{36}$/i;

export const noCostCenterFilters: CostCenterFilters = { search: null, hide: [], page: 1 };

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";
const all = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value : value ? [value] : [];

export function parseCostCenterFilters(params: SearchParams): CostCenterFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    search: search || null,
    hide: COST_CENTER_COLUMNS.filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseCostCenterNotice = (params: SearchParams): CostCenterNotice | null => {
  const notice = first(params.notice);
  return (COST_CENTER_NOTICES as readonly string[]).includes(notice)
    ? (notice as CostCenterNotice)
    : null;
};

export function parseCostCenterDialog(params: SearchParams): CostCenterDialog | null {
  if (first(params.add) === "1") return { type: "add" };
  const edit = first(params.edit).trim();
  if (ID.test(edit)) return { type: "edit", id: edit };
  const ids = [...new Set(all(params.delete).filter((id) => ID.test(id)))].slice(0, MAX_DELETE);
  return ids.length ? { type: "delete", ids } : null;
}

export function costCentersHref(
  f: CostCenterFilters,
  extra: { notice?: CostCenterNotice; dialog?: CostCenterDialog } = {},
): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  const dialog = extra.dialog;
  if (dialog?.type === "add") query.set("add", "1");
  if (dialog?.type === "edit") query.set("edit", dialog.id);
  if (dialog?.type === "delete") dialog.ids.forEach((id) => query.append("delete", id));
  const text = query.toString();
  return text ? `${COST_CENTERS_PATH}?${text}` : COST_CENTERS_PATH;
}

/** The list filters of a `back` href sent by a form (anything else: no filters). */
export function filtersOfCostCentersHref(href: unknown): CostCenterFilters {
  if (
    typeof href !== "string" ||
    (href !== COST_CENTERS_PATH && !href.startsWith(`${COST_CENTERS_PATH}?`))
  ) {
    return noCostCenterFilters;
  }
  const query = new URLSearchParams(href.slice(COST_CENTERS_PATH.length + 1));
  return parseCostCenterFilters(Object.fromEntries(query.entries()));
}

export function toggledCostCenterColumns(
  hide: CostCenterColumn[],
  column: CostCenterColumn,
): CostCenterColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  // At least one column stays.
  return next.length >= COST_CENTER_COLUMNS.length ? hide : next;
}

export function costCentersQuery(f: CostCenterFilters): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(COST_CENTERS_PER_PAGE));
  if (f.search) query.set("search", f.search);
  return query.toString();
}

export function toCostCenterRow(raw: unknown): CostCenterRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  return {
    id,
    number: str(raw.unique_id),
    name: str(raw.name) ?? "",
    code: str(raw.code) ?? "",
  };
}

export function costCentersPageOf(body: unknown): CostCentersPage | null {
  // Always sent with `per_page`, so the backend answers a Laravel page; a plain array (per_page
  // omitted) is handled too for safety.
  if (Array.isArray(body)) {
    const rows = body.map(toCostCenterRow).filter((row): row is CostCenterRow => row !== null);
    return { rows, total: rows.length, page: 1, lastPage: 1 };
  }
  if (!isRow(body) || !Array.isArray(body.data)) return null;
  const int = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const rows = body.data.map(toCostCenterRow).filter((row): row is CostCenterRow => row !== null);
  return {
    rows,
    total: int(body.total, rows.length),
    page: int(body.current_page, 1),
    lastPage: Math.max(1, int(body.last_page, 1)),
  };
}

// ---- the dialog -----------------------------------------------------------------------------

export type CostCenterValues = { name: string; code: string };
export type CostCenterField = keyof CostCenterValues;
export const COST_CENTER_FIELDS: readonly CostCenterField[] = ["name", "code"];

export type CostCenterErrorCode = "required" | "tooLong";
export type CostCenterErrors = Partial<Record<CostCenterField, CostCenterErrorCode>>;

const TEXT_MAX = 255;

export const costCenterValuesOf = (row: CostCenterRow | null): CostCenterValues => ({
  name: row?.name ?? "",
  code: row?.code ?? "",
});

/** Both fields are required and at most 255 chars; the code's uniqueness is the backend's (422). */
export function checkCostCenter(v: CostCenterValues): CostCenterErrors {
  const errors: CostCenterErrors = {};
  for (const field of COST_CENTER_FIELDS) {
    const value = v[field].trim();
    if (!value) errors[field] = "required";
    else if (value.length > TEXT_MAX) errors[field] = "tooLong";
  }
  return errors;
}

/** The JSON body of POST `cost-center` (add) or PUT `cost-center/:id` (edit): the same two fields. */
export function costCenterBody(v: CostCenterValues): Record<string, unknown> {
  return { name: v.name.trim(), code: v.code.trim() };
}
