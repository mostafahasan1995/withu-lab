import { isRow, num, str } from "./map";
import { isUuid, type SearchParams } from "./query";

/**
 * The owner's bank accounts ("الحسابات البنكية", design business-bank-accounts). Pure: used by
 * the page, the dialogs and the server actions. Backend (withunew-back, every route scoped to
 * the signed-in owner):
 * - GET    business/ERP/bankAccounts?page=&per_page=&search=   the list (search: part of the bank
 *          name, account name, account number or IBAN; `#<number>`: that account)
 * - GET    business/ERP/bankAccounts/:id                        one account (null if not yours)
 * - POST   business/ERP/bankAccounts                            add
 * - PUT    business/ERP/bankAccounts/:id                        edit (400 if not yours)
 * - DELETE business/ERP/bankAccounts/:id                        delete (soft)
 * - GET    business/ERP/Accounting/COA/account-tree/add/available-accounts?context=bank_account
 *          the chart accounts a bank account can post to ("اسم الحساب (تحويل / شبكة)")
 * Every choice is a URL search param (`?q=&hide=&page=`, one dialog: `?add=1`, `?edit=<id>`,
 * `?delete=<id>`), so the page renders on the server and works without JavaScript.
 */

export const bankAccountsHref = "/business/bank-accounts";

/** Columns the owner may hide (the number and actions columns always stay). */
export const BANK_COLUMNS = ["bankName", "accountName", "accountNumber", "iban"] as const;
export type BankColumn = (typeof BANK_COLUMNS)[number];
/** Shown unless the owner shows it (the design's table has no IBAN column). */
export const BANK_HIDDEN_BY_DEFAULT: readonly BankColumn[] = ["iban"];

export type BankFilters = {
  q: string | null;
  /** Columns hidden (the default hides the IBAN). */
  hide: BankColumn[];
  page: number;
};

export const noBankFilters: BankFilters = { q: null, hide: [...BANK_HIDDEN_BY_DEFAULT], page: 1 };

export const BANK_NOTICES = [
  "created",
  "updated",
  "deleted",
  "delete_failed",
  "not_found",
] as const;
export type BankNotice = (typeof BANK_NOTICES)[number];

export type BankDialog =
  { type: "add" } | { type: "edit"; id: string } | { type: "delete"; id: string };

export const BANKS_PER_PAGE = 10;
export const BANK_SEARCH_MAX = 100;
const MAX_PAGE = 100_000;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

/** URL search params -> filters. Anything invalid is dropped, never an error. */
export function parseBankFilters(params: SearchParams): BankFilters {
  const q = first(params.q).trim().slice(0, BANK_SEARCH_MAX);
  const page = Number.parseInt(first(params.page), 10);
  const raw = params.hide === undefined ? null : first(params.hide);
  const hidden = new Set(raw === null ? BANK_HIDDEN_BY_DEFAULT : raw.split(","));
  return {
    q: q || null,
    hide: BANK_COLUMNS.filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseBankNotice = (params: SearchParams): BankNotice | null => {
  const value = first(params.notice);
  return (BANK_NOTICES as readonly string[]).includes(value) ? (value as BankNotice) : null;
};

export function parseBankDialog(params: SearchParams): BankDialog | null {
  const remove = first(params.delete).trim();
  if (isUuid(remove)) return { type: "delete", id: remove };
  const edit = first(params.edit).trim();
  if (isUuid(edit)) return { type: "edit", id: edit };
  return first(params.add) === "1" ? { type: "add" } : null;
}

const sameColumns = (a: readonly BankColumn[], b: readonly BankColumn[]) =>
  a.length === b.length && a.every((c) => b.includes(c));

/** Href of the list with these filters, optionally with a notice or a dialog open. */
export function bankListHref(
  f: BankFilters,
  extra: { notice?: BankNotice; dialog?: BankDialog } = {},
): string {
  const query = new URLSearchParams();
  if (f.q) query.set("q", f.q);
  if (!sameColumns(f.hide, BANK_HIDDEN_BY_DEFAULT)) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  const dialog = extra.dialog;
  if (dialog?.type === "add") query.set("add", "1");
  if (dialog?.type === "edit") query.set("edit", dialog.id);
  if (dialog?.type === "delete") query.set("delete", dialog.id);
  const text = query.toString();
  return text ? `${bankAccountsHref}?${text}` : bankAccountsHref;
}

/** The filters of a list href sent back by a form; anything else gives the plain list. */
export function filtersOfBankHref(href: unknown): BankFilters {
  if (
    typeof href !== "string" ||
    (href !== bankAccountsHref && !href.startsWith(`${bankAccountsHref}?`))
  ) {
    return noBankFilters;
  }
  const query = new URLSearchParams(href.slice(bankAccountsHref.length + 1));
  return parseBankFilters(Object.fromEntries(query.entries()));
}

export function toggledBankColumns(hide: BankColumn[], column: BankColumn): BankColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return BANK_COLUMNS.filter((c) => next.includes(c));
}

/** Query of the list route (`#<number>` finds that account by its readable number). */
export function bankQuery(f: BankFilters, perPage = BANKS_PER_PAGE): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  const q = f.q?.trim();
  if (q) query.set("search", q);
  return query.toString();
}

/** One bank account (`bank_accounts` row). */
export type BankRecord = {
  id: string;
  number: string | null;
  bankName: string | null;
  accountName: string | null;
  accountNumber: string | null;
  iban: string | null;
  /** Chart account of transfers ("اسم الحساب (تحويل)"). */
  transferAccount: string | null;
  /** Chart account of card / POS payments ("اسم الحساب (شبكة)"). */
  networkAccount: string | null;
};

export function toBankRecord(raw: unknown): BankRecord | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const n = num(raw.unique_id);
  return {
    id,
    number: str(raw.unique_id) ?? (n === null ? null : String(n)),
    bankName: str(raw.bank_name),
    accountName: str(raw.account_name),
    accountNumber: str(raw.account_number),
    iban: str(raw.iban_number),
    transferAccount: str(raw.account_tree_bank),
    networkAccount: str(raw.account_tree_network),
  };
}

export type BanksPage = { rows: BankRecord[]; total: number; page: number; lastPage: number };
export type BanksResult = ({ state: "ok" } & BanksPage) | { state: "error" };

/** A Laravel page body -> records and counts, or null when it is not one. */
export function banksPageOf(body: unknown): BanksPage | null {
  if (!isRow(body) || !Array.isArray(body.data)) return null;
  const rows = body.data.map(toBankRecord).filter((row): row is BankRecord => row !== null);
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

/** A chart account a bank account can post to: `01.02.02.01 – Cash at bank`. */
export type ChartOption = { id: string; label: string };

export function chartOptionsOf(data: unknown): ChartOption[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((raw) => {
    if (!isRow(raw)) return [];
    const id = str(raw.id);
    const name = str(raw.name);
    if (!id || !name) return [];
    const code = str(raw.code);
    return [{ id, label: code ? `${code} – ${name}` : name }];
  });
}

/* ---------- The add / edit dialog (designs 1 and 2) ---------- */

export const BANK_FIELDS = [
  "bankName",
  "accountName",
  "accountNumber",
  "iban",
  "transferAccount",
  "networkAccount",
] as const;
export type BankField = (typeof BANK_FIELDS)[number];
export type BankValues = Partial<Record<BankField, string>>;

export const BANK_BACKEND_FIELDS: Record<string, BankField> = {
  bank_name: "bankName",
  account_name: "accountName",
  account_number: "accountNumber",
  iban_number: "iban",
  account_tree_bank: "transferAccount",
  account_tree_network: "networkAccount",
};

/** Required to add one (the backend's `StoreBankAccountDto`); editing keeps them required. */
export const BANK_REQUIRED: readonly BankField[] = [
  "bankName",
  "accountName",
  "accountNumber",
  "iban",
];

export const BANK_FIELD_CODES = ["required", "too_long", "iban", "account"] as const;
export type BankFieldCode = (typeof BANK_FIELD_CODES)[number];
export type BankFieldError = { code: BankFieldCode } | { text: string };

export type BankFormState = {
  error?: "invalid" | "backend" | "not_found" | "unavailable" | "rate_limited" | "session";
  message?: string;
  fieldErrors?: Partial<Record<BankField, BankFieldError>>;
  values?: BankValues;
  seq?: number;
};

const TEXT_MAX = 255;
/** The longest IBAN (34 characters). */
const IBAN_MAX = 34;
/** Format only (no checksum): country letters, check digits, then 11-30 letters or digits. */
const IBAN_FORMAT = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;

/** `sa03 8000 …` -> `SA038000…` (what the backend stores). */
export const normalizeIban = (value: string) => value.replace(/\s+/g, "").toUpperCase();

export const isIban = (value: string) => IBAN_FORMAT.test(normalizeIban(value));

const get = (v: BankValues, key: BankField) => (v[key] ?? "").trim();

export type CheckedBank =
  | { ok: true; body: Record<string, string | null> }
  | { ok: false; fieldErrors: Partial<Record<BankField, { code: BankFieldCode }>> };

/** The backend DTO's checks and the body sent; an emptied account is cleared (null). */
export function checkBank(values: BankValues): CheckedBank {
  const errors: Partial<Record<BankField, { code: BankFieldCode }>> = {};
  for (const field of ["bankName", "accountName", "accountNumber"] as const) {
    if (get(values, field).length > TEXT_MAX) errors[field] = { code: "too_long" };
  }
  const iban = normalizeIban(get(values, "iban"));
  if (iban && (iban.length > IBAN_MAX || !IBAN_FORMAT.test(iban))) errors.iban = { code: "iban" };
  for (const field of ["transferAccount", "networkAccount"] as const) {
    const id = get(values, field);
    if (id && !isUuid(id)) errors[field] = { code: "account" };
  }
  for (const field of BANK_REQUIRED) {
    if (!get(values, field)) errors[field] = { code: "required" };
  }
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return {
    ok: true,
    body: {
      bank_name: get(values, "bankName"),
      account_name: get(values, "accountName"),
      account_number: get(values, "accountNumber"),
      iban_number: iban,
      account_tree_bank: get(values, "transferAccount") || null,
      account_tree_network: get(values, "networkAccount") || null,
    },
  };
}

/** The dialog's values for a record (empty to add). */
export function bankValues(record: BankRecord | null): BankValues {
  if (!record) return {};
  return {
    bankName: record.bankName ?? "",
    accountName: record.accountName ?? "",
    accountNumber: record.accountNumber ?? "",
    iban: record.iban ?? "",
    transferAccount: record.transferAccount ?? "",
    networkAccount: record.networkAccount ?? "",
  };
}
