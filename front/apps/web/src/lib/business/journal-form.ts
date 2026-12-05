import type { FormError } from "./properties-form";
import { isUuid, toDay } from "./query";

/**
 * The add manual journal entry page (design business-journal-entries 01): the same checks as
 * the backend (withunew-back src/accounting/journals: StoreJournalDto + journal-balance.ts)
 * and the multipart body sent to `POST business/ERP/Accounting/COA/journals`:
 * `type=manual`, `date`, `description`, `lines[i][account_tree_id|debit|credit|comment|
 * cost_center_id]` and the optional `file` (image, PDF, Word or Excel up to 2 MB).
 * The form posts every line's fields under the same names (`account`, `debit`, `credit`,
 * `costCenter`, `comment`), in order; lines left fully empty are dropped, so the three
 * empty lines of the design need not all be used.
 */

export const JOURNAL_FIELD_CODES = [
  "required",
  "too_long",
  "number",
  "date",
  "account",
  "costCenter",
  "lineAmount",
  "lines",
  "balance",
  "file",
] as const;
export type JournalFieldCode = (typeof JOURNAL_FIELD_CODES)[number];
/** A message key of the form, or a backend text shown as is. */
export type JournalFieldError = { code: JournalFieldCode } | { text: string };

export type JournalLineValues = {
  account: string;
  debit: string;
  credit: string;
  costCenter: string;
  comment: string;
};

export type JournalValues = {
  description: string;
  date: string;
  lines: JournalLineValues[];
};

export type JournalFormState = {
  error?: FormError;
  /** Backend message (400 `{ message }`, already in the request language). */
  message?: string;
  /** `description`, `date`, `file`, `lines` (the whole list) or `lines.<i>.<field>`. */
  fieldErrors?: Record<string, JournalFieldError>;
  values?: JournalValues;
  /** Changes on every answer, so the form is drawn again with the returned values. */
  seq?: number;
};

/** Lines of a new entry (the design shows three). */
export const JOURNAL_START_LINES = 3;
export const JOURNAL_MAX_LINES = 100;
const DESCRIPTION_MAX = 5000;
const COMMENT_MAX = 1000;
export const JOURNAL_FILE_MAX_BYTES = 2048 * 1024;
const FILE_TYPES = ["jpeg", "png", "jpg", "gif", "webp", "pdf", "doc", "docx", "xls", "xlsx"];
/** The file input's `accept`. */
export const JOURNAL_FILE_ACCEPT = FILE_TYPES.map((type) => `.${type}`).join(",");

const MONEY = /^\d{1,13}(\.\d{1,2})?$/;

export const emptyJournalLine = (): JournalLineValues => ({
  account: "",
  debit: "",
  credit: "",
  costCenter: "",
  comment: "",
});

export const newJournalValues = (): JournalValues => ({
  description: "",
  date: "",
  lines: Array.from({ length: JOURNAL_START_LINES }, emptyJournalLine),
});

/** An amount of the form in halalas (`"10.5"` -> 1050); empty is 0; null when not a number. */
export function halalasOf(value: string): number | null {
  const text = value.trim();
  if (!text) return 0;
  if (!MONEY.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

/** Debit and credit totals of the lines, in halalas (lines with a bad amount count as 0). */
export function journalTotals(lines: readonly JournalLineValues[]) {
  let debit = 0;
  let credit = 0;
  for (const line of lines) {
    debit += halalasOf(line.debit) ?? 0;
    credit += halalasOf(line.credit) ?? 0;
  }
  return { debit, credit };
}

/** Halalas -> `"1,234.50"`. */
export const formatHalalas = (halalas: number) =>
  new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    halalas / 100,
  );

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};
const texts = (form: FormData, name: string) =>
  form.getAll(name).map((value) => (typeof value === "string" ? value : ""));

/** The posted form -> its values (the lines zipped by position). */
export function journalValuesOf(form: FormData): JournalValues {
  const accounts = texts(form, "account");
  const debits = texts(form, "debit");
  const credits = texts(form, "credit");
  const centers = texts(form, "costCenter");
  const comments = texts(form, "comment");
  const count = Math.min(
    JOURNAL_MAX_LINES,
    Math.max(accounts.length, debits.length, credits.length, centers.length, comments.length),
  );
  return {
    description: text(form, "description"),
    date: text(form, "date"),
    lines: Array.from({ length: count }, (_, i) => ({
      account: accounts[i] ?? "",
      debit: debits[i] ?? "",
      credit: credits[i] ?? "",
      costCenter: centers[i] ?? "",
      comment: comments[i] ?? "",
    })),
  };
}

const isBlank = (line: JournalLineValues) =>
  !line.account.trim() &&
  !line.debit.trim() &&
  !line.credit.trim() &&
  !line.costCenter.trim() &&
  !line.comment.trim();

/** The attached file, when one was chosen (an empty file input posts a nameless empty file). */
export function chosenFile(form: FormData): File | null {
  const file = form.get("file");
  return file instanceof File && file.size > 0 && file.name ? file : null;
}

type Checked =
  | { ok: true; body: FormData }
  | { ok: false; fieldErrors: Record<string, { code: JournalFieldCode }> };

/**
 * Checks the values (accounts and cost centers must be among the offered ones) and builds the
 * multipart body. Field errors are keyed `date`, `description`, `file`, `lines` or
 * `lines.<i>.<field>` with `i` the line's index in the form.
 */
export function checkJournal(
  values: JournalValues,
  file: File | null,
  known: { accounts: ReadonlySet<string>; costCenters: ReadonlySet<string> },
): Checked {
  const errors: Record<string, { code: JournalFieldCode }> = {};
  const date = values.date.trim();
  if (!date) errors.date = { code: "required" };
  else if (!toDay(date)) errors.date = { code: "date" };
  if (values.description.length > DESCRIPTION_MAX) errors.description = { code: "too_long" };
  if (file) {
    const type = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!FILE_TYPES.includes(type) || file.size > JOURNAL_FILE_MAX_BYTES) {
      errors.file = { code: "file" };
    }
  }

  const used = values.lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => !isBlank(line));
  for (const { line, index } of used) {
    const at = (field: string) => `lines.${index}.${field}`;
    const account = line.account.trim();
    if (!account) errors[at("account")] = { code: "required" };
    else if (!isUuid(account) || !known.accounts.has(account)) {
      errors[at("account")] = { code: "account" };
    }
    const center = line.costCenter.trim();
    if (center && (!isUuid(center) || !known.costCenters.has(center))) {
      errors[at("costCenter")] = { code: "costCenter" };
    }
    if (line.comment.length > COMMENT_MAX) errors[at("comment")] = { code: "too_long" };
    const debit = halalasOf(line.debit);
    const credit = halalasOf(line.credit);
    if (debit === null) errors[at("debit")] = { code: "number" };
    if (credit === null) errors[at("credit")] = { code: "number" };
    if (debit === 0 && credit === 0) errors[at("debit")] = { code: "lineAmount" };
  }
  if (used.length < 2) errors.lines = { code: "lines" };
  else {
    const totals = journalTotals(used.map(({ line }) => line));
    if (totals.debit !== totals.credit) errors.lines = { code: "balance" };
  }
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };

  const body = new FormData();
  body.set("type", "manual");
  body.set("date", date);
  if (values.description.trim()) body.set("description", values.description.trim());
  used.forEach(({ line }, i) => {
    const key = (field: string) => `lines[${i}][${field}]`;
    body.set(key("account_tree_id"), line.account.trim());
    body.set(key("debit"), line.debit.trim() || "0");
    body.set(key("credit"), line.credit.trim() || "0");
    if (line.comment.trim()) body.set(key("comment"), line.comment.trim());
    if (line.costCenter.trim()) body.set(key("cost_center_id"), line.costCenter.trim());
  });
  if (file) body.set("file", file, file.name);
  return { ok: true, body };
}

/**
 * A backend field (`lines.1.debit`, `date`) -> the form's field. Backend line indexes count the
 * sent (non-empty) lines; `sentIndexes[i]` is the form index of sent line `i`.
 */
export function journalFieldOf(key: string, sentIndexes: readonly number[]): string | null {
  if (key === "date" || key === "description" || key === "file") return key;
  if (key === "lines") return "lines";
  const match = /^lines\.(\d+)(?:\.(\w+))?$/.exec(key);
  if (!match) return null;
  const index = sentIndexes[Number(match[1])];
  if (index === undefined) return "lines";
  const field =
    {
      account_tree_id: "account",
      debit: "debit",
      credit: "credit",
      comment: "comment",
      cost_center_id: "costCenter",
    }[match[2] ?? "debit"] ?? "debit";
  return `lines.${index}.${field}`;
}

/** Form indexes of the lines that are sent (not fully empty). */
export const sentLineIndexes = (values: JournalValues) =>
  values.lines.flatMap((line, index) => (isBlank(line) ? [] : [index]));
