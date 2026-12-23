import { amountOf, readableNumber } from "./promos";
import { isRow, str } from "./map";
import type { SearchParams } from "./query";

/**
 * The owner's easy journals ("القيود السهلة", design A24): a from-account → to-account transfer of
 * one amount, typed (money transfer, add capital, …). Real backend only (withunew-back
 * `business/ERP/Accounting/COA`, every row scoped to the signed-in owner):
 * - GET  JournalsEasy?page=&per_page=&searchInfo[...]   Laravel page (per_page > 0)
 * - POST JournalsEasy                                    date, from_account, to_account, type,
 *        amount, description (JSON; a `file` may come with a multipart body — not used here)
 * - PUT  JournalsEasy/:id                                the same fields
 * - GET  JournalEasyTypes                                the usable type keys
 * There is no easy `show` or `destroy` route, so the edit dialog reads the row from the owner's
 * list and the list has no delete. Every choice of the list is a URL search param
 * (`?search=&hide=&page=`) and one dialog at a time (`?add=1` or `?edit=<id>`).
 */

/** The page (the sidebar owns lib/business/routes.ts). */
export const JOURNALS_EASY_PATH = "/business/accounting/journals/easy";
export const JOURNALS_EASY_API = "/api/v1/business/ERP/Accounting/COA/JournalsEasy";
export const JOURNAL_EASY_TYPES_API = "/api/v1/business/ERP/Accounting/COA/JournalEasyTypes";

/** The easy-journal types (backend `JournalsConst`; the label comes from the messages). */
export const EASY_JOURNAL_TYPES = [
  "Transfer_Money",
  "Add_Capital",
  "Add_Depreciation",
  "Owners_Drawing",
  "Cash_Dividends",
  "Salary_Accounting",
] as const;
export type EasyJournalType = (typeof EASY_JOURNAL_TYPES)[number];

const isEasyType = (value: unknown): value is EasyJournalType =>
  typeof value === "string" && (EASY_JOURNAL_TYPES as readonly string[]).includes(value);

/** Columns in the design's order (right to left): المعرف, النوع, من, إلى, الوصف, التاريخ, المجموع. */
export const EASY_COLUMNS = [
  "number",
  "type",
  "from",
  "to",
  "description",
  "date",
  "amount",
] as const;
export type EasyColumn = (typeof EASY_COLUMNS)[number];

export type JournalEasyRow = {
  id: string;
  /** `unique_id`, the readable number (e.g. "PYT000001"). */
  number: string | null;
  type: EasyJournalType | null;
  fromId: string | null;
  fromName: string | null;
  toId: string | null;
  toName: string | null;
  description: string | null;
  /** `YYYY-MM-DD`. */
  date: string | null;
  amount: number | null;
};

export type EasyFilters = { search: string | null; hide: EasyColumn[]; page: number };
export type EasyPage = { rows: JournalEasyRow[]; total: number; page: number; lastPage: number };
export type EasyResult = ({ state: "ok" } & EasyPage) | { state: "error" };

export const EASY_NOTICES = ["created", "updated", "save_failed"] as const;
export type EasyNotice = (typeof EASY_NOTICES)[number];

export type EasyDialog = { type: "add" } | { type: "edit"; id: string };

export const JOURNALS_EASY_PER_PAGE = 10;
const MAX_SEARCH = 50;
const MAX_PAGE = 100_000;
const ID = /^[0-9a-f-]{36}$/i;

export const noEasyFilters: EasyFilters = { search: null, hide: [], page: 1 };

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export function parseEasyFilters(params: SearchParams): EasyFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    search: search || null,
    hide: EASY_COLUMNS.filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseEasyNotice = (params: SearchParams): EasyNotice | null => {
  const notice = first(params.notice);
  return (EASY_NOTICES as readonly string[]).includes(notice) ? (notice as EasyNotice) : null;
};

export function parseEasyDialog(params: SearchParams): EasyDialog | null {
  if (first(params.add) === "1") return { type: "add" };
  const edit = first(params.edit).trim();
  return ID.test(edit) ? { type: "edit", id: edit } : null;
}

export function easyHref(
  f: EasyFilters,
  extra: { notice?: EasyNotice; dialog?: EasyDialog } = {},
): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  const dialog = extra.dialog;
  if (dialog?.type === "add") query.set("add", "1");
  if (dialog?.type === "edit") query.set("edit", dialog.id);
  const text = query.toString();
  return text ? `${JOURNALS_EASY_PATH}?${text}` : JOURNALS_EASY_PATH;
}

/** The list filters of a `back` href sent by a form (anything else: no filters). */
export function filtersOfEasyHref(href: unknown): EasyFilters {
  if (
    typeof href !== "string" ||
    (href !== JOURNALS_EASY_PATH && !href.startsWith(`${JOURNALS_EASY_PATH}?`))
  ) {
    return noEasyFilters;
  }
  const query = new URLSearchParams(href.slice(JOURNALS_EASY_PATH.length + 1));
  return parseEasyFilters(Object.fromEntries(query.entries()));
}

export function toggledEasyColumns(hide: EasyColumn[], column: EasyColumn): EasyColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  // At least one column stays.
  return next.length >= EASY_COLUMNS.length ? hide : next;
}

/** Backend list query: `page`, `per_page` and the generic search over number and description. */
export function easyListQuery(f: EasyFilters): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(JOURNALS_EASY_PER_PAGE));
  const search = f.search?.trim().replace(/^#/, "");
  if (search) {
    query.set("searchInfo[search]", search);
    query.append("searchInfo[search_on_columns][]", "unique_id");
    query.append("searchInfo[search_on_columns][]", "description");
  }
  return query.toString();
}

const account = (raw: unknown): { id: string | null; name: string | null } => {
  if (!isRow(raw)) return { id: null, name: null };
  return { id: str(raw.id), name: str(raw.name) };
};

export function toJournalEasyRow(raw: unknown): JournalEasyRow | null {
  if (!isRow(raw) || !str(raw.id)) return null;
  const from = account(raw.from_account);
  const to = account(raw.to_account);
  return {
    id: String(raw.id),
    number: readableNumber(raw.unique_id),
    type: isEasyType(raw.type) ? raw.type : null,
    fromId: from.id ?? str(raw.from_account),
    fromName: from.name,
    toId: to.id ?? str(raw.to_account),
    toName: to.name,
    description: str(raw.description),
    date: ((): string | null => {
      const text = str(raw.date);
      return text && /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : null;
    })(),
    amount: amountOf(raw.amount),
  };
}

// ---- the add / edit dialog --------------------------------------------------------------------

export type EasyValues = {
  type: string;
  from_account: string;
  to_account: string;
  amount: string;
  date: string;
  description: string;
};
export type EasyField = keyof EasyValues;
export const EASY_FIELDS: readonly EasyField[] = [
  "type",
  "from_account",
  "to_account",
  "amount",
  "date",
  "description",
];

export type EasyErrorCode = "required" | "invalidAmount" | "sameAccount";
export type EasyErrors = Partial<Record<EasyField, EasyErrorCode>>;

const AMOUNT = /^\d+(\.\d{1,2})?$/;

export const easyValuesOf = (row: JournalEasyRow | null): EasyValues => ({
  type: row?.type ?? "",
  from_account: row?.fromId ?? "",
  to_account: row?.toId ?? "",
  amount: row && row.amount !== null ? String(row.amount) : "",
  date: row?.date ?? "",
  description: row?.description ?? "",
});

/**
 * The type, both accounts, the amount and the date are required; the amount is a positive number
 * with up to two decimals; the two accounts must differ (a transfer to itself is meaningless).
 */
export function checkEasy(v: EasyValues): EasyErrors {
  const errors: EasyErrors = {};
  if (!isEasyType(v.type)) errors.type = "required";
  if (!v.from_account.trim()) errors.from_account = "required";
  if (!v.to_account.trim()) errors.to_account = "required";
  if (!errors.from_account && !errors.to_account && v.from_account.trim() === v.to_account.trim()) {
    errors.to_account = "sameAccount";
  }
  const amount = v.amount.trim();
  if (!amount) errors.amount = "required";
  else if (!AMOUNT.test(amount) || Number(amount) <= 0) errors.amount = "invalidAmount";
  if (!v.date.trim()) errors.date = "required";
  return errors;
}

/** The JSON body of POST / PUT `JournalsEasy`. */
export function easyBody(v: EasyValues): Record<string, unknown> {
  return {
    type: v.type,
    from_account: v.from_account.trim(),
    to_account: v.to_account.trim(),
    amount: v.amount.trim(),
    date: v.date.trim(),
    description: v.description.trim() || null,
  };
}
