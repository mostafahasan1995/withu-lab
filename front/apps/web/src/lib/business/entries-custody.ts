import type { SearchParams } from "./query";
import { accountingRoutes } from "./routes";

/**
 * Two lists of the accounting section: manual journal entries ("القيود اليدوية", design
 * business-journal-entries) and custody ("العهدة", design business-custody). Every choice is a
 * URL search param, so the pages render on the server and work without JavaScript:
 * `?search=&hide=&page=`, a notice after a write (`?notice=`) and one dialog at a time:
 * `?delete=<id>` (journal entries) or `?add=1` (custody).
 * Backend (withunew-back src/accounting, business token; each route only touches the owner's rows):
 * - journal entries: GET manual-journals?page=&per_page=&search=, DELETE manual-journals/:id,
 *   POST journals (type manual, multipart with the attachment), under ERP/Accounting/COA
 * - custody: GET pledge?page=&per_page=&search=, GET pledge/:id, POST pledge, under ERP/Accounting
 */

export type EcKind = "journalEntries" | "custody";
export const EC_KINDS: readonly EcKind[] = ["journalEntries", "custody"];

export const ecRoutes = {
  journalEntries: accountingRoutes.journalEntries,
  custody: accountingRoutes.custody,
} as const satisfies Record<EcKind, string>;

const ACCOUNTING = "/api/v1/business/ERP/Accounting";

/** Backend routes of the two pages. */
export const ecPaths = {
  journalEntries: `${ACCOUNTING}/COA/manual-journals`,
  journals: `${ACCOUNTING}/COA/journals`,
  accountTree: `${ACCOUNTING}/COA/account-tree/index`,
  costCenters: `${ACCOUNTING}/cost-center`,
  custody: `${ACCOUNTING}/pledge`,
} as const;

/** Columns the owner may hide with "Columns" (the actions column always stays). */
export const EC_COLUMNS = {
  journalEntries: ["number", "description", "date", "lines", "amount"],
  custody: ["number", "employee", "jobTitle", "place", "date"],
} as const satisfies Record<EcKind, readonly string[]>;
export type EcColumn = (typeof EC_COLUMNS)[EcKind][number];

export type EcFilters = {
  /** The number (`#12`), the description / employee, or a `YYYY-MM-DD` day. */
  search: string | null;
  /** Hidden columns, in the list's column order. */
  hide: EcColumn[];
  page: number;
};

export type EcPage<Row> = {
  rows: Row[];
  /** Rows matching the search (all pages). */
  total: number;
  page: number;
  lastPage: number;
};

export type EcResult<Row> = ({ state: "ok" } & EcPage<Row>) | { state: "error" };

/** Notice on the list after a write (`?notice=`). */
export const EC_NOTICES = ["created", "deleted", "delete_failed"] as const;
export type EcNotice = (typeof EC_NOTICES)[number];

/** The dialog open over the list. */
export type EcDialog = { type: "add" } | { type: "delete"; id: string };

export const EC_PER_PAGE = 10;
const MAX_PAGE = 100_000;
const MAX_SEARCH = 50;

export const noEcFilters: EcFilters = { search: null, hide: [], page: 1 };

const all = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value : value === undefined ? [] : [value];
const first = (value: string | string[] | undefined) => all(value)[0] ?? "";

const isId = (id: string) => id.length > 0 && id.length <= 64 && /^[\w-]+$/.test(id);

export const isEcKind = (value: unknown): value is EcKind =>
  typeof value === "string" && (EC_KINDS as readonly string[]).includes(value);

/** URL search params -> filters. Anything invalid is dropped, never an error. */
export function parseEcFilters(kind: EcKind, params: SearchParams): EcFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    search: search || null,
    hide: EC_COLUMNS[kind].filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseEcNotice = (params: SearchParams): EcNotice | null => {
  const value = first(params.notice);
  return (EC_NOTICES as readonly string[]).includes(value) ? (value as EcNotice) : null;
};

/** The dialog of the URL: delete (journal entries) or add (custody). */
export function parseEcDialog(kind: EcKind, params: SearchParams): EcDialog | null {
  if (kind === "journalEntries") {
    const remove = first(params.delete).trim();
    return isId(remove) ? { type: "delete", id: remove } : null;
  }
  return first(params.add) === "1" ? { type: "add" } : null;
}

/** Href of a list with these filters, optionally with a notice or a dialog open. */
export function ecHref(
  kind: EcKind,
  f: EcFilters,
  extra: { notice?: EcNotice; dialog?: EcDialog } = {},
): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  if (extra.dialog?.type === "add") query.set("add", "1");
  if (extra.dialog?.type === "delete") query.set("delete", extra.dialog.id);
  const text = query.toString();
  const base = ecRoutes[kind];
  return text ? `${base}?${text}` : base;
}

/**
 * The list filters of a list href sent back by a form (`back`); anything that is not a URL of
 * this list gives the plain list, so the forms cannot redirect elsewhere.
 */
export function filtersOfEcHref(kind: EcKind, href: unknown): EcFilters {
  const base = ecRoutes[kind];
  if (typeof href !== "string" || (href !== base && !href.startsWith(`${base}?`))) {
    return noEcFilters;
  }
  const query = new URLSearchParams(href.slice(base.length + 1));
  return parseEcFilters(kind, Object.fromEntries(query.entries()));
}

/** The same columns with one shown or hidden. */
export function toggledEcColumns(kind: EcKind, hide: EcColumn[], column: EcColumn): EcColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return EC_COLUMNS[kind].filter((c) => next.includes(c));
}

/** Query of the backend list: `page`, `per_page` and `search` (without a leading `#`). */
export function ecListQuery(f: EcFilters, perPage = EC_PER_PAGE): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  const search = f.search?.trim().replace(/^#/, "");
  if (search) query.set("search", search);
  return query.toString();
}

/** The add journal entry page and the page of one custody. */
export const newJournalEntryHref = `${ecRoutes.journalEntries}/new`;
export const custodyHref = (id: string) => `${ecRoutes.custody}/${encodeURIComponent(id)}`;
