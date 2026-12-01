import { isBlankContract } from "./contract-html";
import { isRow, str } from "./map";
import type { SearchParams } from "./query";
import { businessRoutes } from "./routes";

/**
 * View models and URLs of the owner's rental contract templates ("العقود"). Real backend data
 * only (withunew-back `business/contract`, every row scoped to the signed-in owner):
 * - GET    /business/contract              all of the owner's contracts (no pages, oldest first)
 * - GET    /business/contract/:id          one contract, 404 when it is not the owner's
 * - POST   /business/contract/add          `{ name, description, content, active }`  (422)
 * - POST   /business/contract/update/:id   any of those fields                       (400)
 * - DELETE /business/contract/:id
 * The backend has no search, sort or pages for this list (an owner has a handful of templates),
 * so the status tabs, the number search, the sort and the pages are done here.
 */

export type ContractStatus = "active" | "inactive";
export const CONTRACT_STATUSES: readonly ContractStatus[] = ["active", "inactive"];

export type ContractSort = "newest" | "oldest";
export const CONTRACT_SORTS: readonly ContractSort[] = ["newest", "oldest"];

/** Columns the owner may hide with "Columns" (the actions column always stays). */
export const CONTRACT_COLUMNS = ["number", "name", "description", "status"] as const;
export type ContractColumn = (typeof CONTRACT_COLUMNS)[number];

export type ContractRow = {
  id: string;
  /** `unique_id`: the readable contract number (`#12`), or null for old rows without one. */
  number: string | null;
  name: string;
  description: string;
  /** The contract text: HTML of the editor (see ./contract-html.ts). */
  content: string;
  active: boolean;
  createdAt: string | null;
};

/** Filters of the list, read from the URL (`?status=&search=&sort=&hide=&page=`). */
export type ContractFilters = {
  status: ContractStatus | null;
  /** Part of the contract number. */
  search: string | null;
  sort: ContractSort;
  /** Hidden columns, in CONTRACT_COLUMNS order. */
  hide: ContractColumn[];
  page: number;
};

export type ContractsList = {
  rows: ContractRow[];
  /** Rows matching the filters (all pages). */
  total: number;
  page: number;
  lastPage: number;
  perPage: number;
};

export type ContractsResult = ({ state: "ok" } & ContractsList) | { state: "error" };
export type ContractResult =
  { state: "ok"; contract: ContractRow } | { state: "not_found" } | { state: "error" };

/** Notice on the list after a write (`?notice=`). */
export const CONTRACT_NOTICES = [
  "created",
  "updated",
  "deleted",
  "update_failed",
  "delete_failed",
] as const;
export type ContractNotice = (typeof CONTRACT_NOTICES)[number];

export const CONTRACTS_PER_PAGE = 10;
const MAX_PAGE = 100_000;
const MAX_SEARCH = 50;

export const noContractFilters: ContractFilters = {
  status: null,
  search: null,
  sort: "newest",
  hide: [],
  page: 1,
};

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

const oneOf = <T extends string>(list: readonly T[], value: string): T | null =>
  (list as readonly string[]).includes(value) ? (value as T) : null;

/** URL search params -> filters. Anything invalid is dropped, never an error. */
export function parseContractFilters(params: SearchParams): ContractFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    status: oneOf(CONTRACT_STATUSES, first(params.status)),
    search: search || null,
    sort: oneOf(CONTRACT_SORTS, first(params.sort)) ?? "newest",
    hide: CONTRACT_COLUMNS.filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseContractNotice = (params: SearchParams): ContractNotice | null =>
  oneOf(CONTRACT_NOTICES, first(params.notice));

/** Contract id of the open delete dialog (`?delete=`), or null. */
export function parseDeleteParam(params: SearchParams): string | null {
  const id = first(params.delete).trim();
  return id && id.length <= 64 && /^[\w-]+$/.test(id) ? id : null;
}

export const hasContractSearch = (f: ContractFilters) => Boolean(f.search || f.status);

const base = businessRoutes.contracts;

/** Href of the list with these filters, optionally with a notice or the delete dialog open. */
export function contractsHref(
  f: ContractFilters,
  extra: { notice?: ContractNotice; remove?: string } = {},
): string {
  const query = new URLSearchParams();
  if (f.status) query.set("status", f.status);
  if (f.search) query.set("search", f.search);
  if (f.sort !== "newest") query.set("sort", f.sort);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  if (extra.remove) query.set("delete", extra.remove);
  const text = query.toString();
  return text ? `${base}?${text}` : base;
}

export const newContractHref = `${base}/new`;
export const editContractHref = (id: string) => `${base}/${id}/edit`;

/**
 * The list filters of a list href sent back by a row form (`back`); anything that is not a URL
 * of this list gives the plain list, so the forms cannot redirect elsewhere.
 */
export function filtersOfHref(href: unknown): ContractFilters {
  if (typeof href !== "string" || (href !== base && !href.startsWith(`${base}?`))) {
    return noContractFilters;
  }
  const query = new URLSearchParams(href.slice(base.length + 1));
  return parseContractFilters(Object.fromEntries(query.entries()));
}

/** The same columns with one shown or hidden. */
export function toggledColumns(hide: ContractColumn[], column: ContractColumn): ContractColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return CONTRACT_COLUMNS.filter((c) => next.includes(c));
}

/** A backend contract (`toApiRow`: snake_case keys) -> row; null without an id. */
export function toContractRow(raw: unknown): ContractRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const number = raw.unique_id;
  return {
    id,
    number: typeof number === "number" ? String(number) : str(number),
    name: text(raw.name),
    description: text(raw.description),
    content: text(raw.content),
    active: raw.active === true || raw.active === 1 || raw.active === "1",
    createdAt: str(raw.created_at),
  };
}

export function contractRowsOf(data: unknown): ContractRow[] {
  const list = Array.isArray(data)
    ? data
    : isRow(data) && Array.isArray(data.data)
      ? data.data
      : [];
  return list.map(toContractRow).filter((row): row is ContractRow => row !== null);
}

/** `#12`, `12` and ` 12 ` all look for "12"; letters are compared without case. */
const searchKey = (value: string) => value.trim().replace(/^#/, "").toLowerCase();

/** Newest first by creation time; equal times keep the backend's order (by id). */
function sorted(rows: ContractRow[], sort: ContractSort): ContractRow[] {
  const time = (row: ContractRow) => (row.createdAt ? Date.parse(row.createdAt) || 0 : 0);
  const byOldest = rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => time(a.row) - time(b.row) || a.index - b.index)
    .map((entry) => entry.row);
  return sort === "oldest" ? byOldest : byOldest.reverse();
}

/** One page of the owner's contracts with these filters; a page past the end shows the last. */
export function listContracts(
  all: ContractRow[],
  f: ContractFilters,
  perPage = CONTRACTS_PER_PAGE,
): ContractsList {
  const key = f.search ? searchKey(f.search) : "";
  const matching = sorted(all, f.sort).filter(
    (row) =>
      (!f.status || row.active === (f.status === "active")) &&
      (!key || (row.number !== null && row.number.toLowerCase().includes(key))),
  );
  const lastPage = Math.max(1, Math.ceil(matching.length / perPage));
  const page = Math.min(f.page, lastPage);
  return {
    rows: matching.slice((page - 1) * perPage, page * perPage),
    total: matching.length,
    page,
    lastPage,
    perPage,
  };
}

/** Values of the form from a saved contract (empty for a new one). */
export function contractFormValues(contract: ContractRow | null): Record<string, string> {
  return {
    name: contract?.name ?? "",
    description: contract?.description ?? "",
    content: contract?.content ?? "",
  };
}

/** Most characters of the name and the description (the backend's `max:255`). */
export const CONTRACT_TEXT_MAX = 255;

/** True when a form value would pass the save checks (an error on it is no longer shown). */
export function isContractFieldValid(field: string, value: string): boolean {
  if (field === "content") return !isBlankContract(value);
  const text = value.trim();
  return text.length > 0 && text.length <= CONTRACT_TEXT_MAX;
}

/**
 * Whether the form's error banner stays: a field-check failure ("invalid", or the backend's
 * field errors without other text) goes once every marked field is valid again.
 */
export function showContractFailure(
  error: string | undefined,
  remainingFieldErrors: number,
  message?: string,
): boolean {
  if (!error) return false;
  if (error === "invalid" || (error === "backend" && !message)) return remainingFieldErrors > 0;
  return true;
}
