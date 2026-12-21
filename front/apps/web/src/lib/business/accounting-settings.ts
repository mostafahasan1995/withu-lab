import { z } from "zod";
import { isRow, str } from "./map";
import type { FieldError, FieldErrorCode, FormError, FormValues } from "./properties-form";
import { isUuid } from "./query";
import { TERMS_HTML_MAX, TERMS_TEXT_MAX, textOf } from "./terms";

/**
 * "اعدادات المحاسبة" (accounting settings) of the business — one row per owner
 * (withunew-back `accounting_general_settings`), plus the account of each payment method
 * (`payment_account_settings`). The page (design A27) has three cards and one save:
 *
 * - Documents: header/footer colour, a signature image, the financial manager's name.
 *   GET/POST `business/ERP/Accounting/settings/general-settings` (POST is multipart: it carries
 *   the `signature` file). The colour is stored Flutter-style (`0xFFRRGGBB`); the colour input
 *   speaks `#RRGGBB`, so we convert both ways.
 * - Sale/return policy: rich-text HTML (the terms editor), POST
 *   `settings/salesAndReturnPolicy` with `{ sales_and_return_policy }`.
 * - Payment accounts: one accounting account per payment method.
 *   GET `settings/payment-account`, PUT `settings/payment-account/update` with
 *   `{ payment_account: [{ id, account_id }] }`.
 */

/** Default header/footer colour of documents, stored as `0xFF5A409B`. */
export const DEFAULT_COLOR = "#5A409B"; // style-lint-ignore (data: the design's default colour)
/** The manager name column is a plain string; keep it in a sane bound. */
export const MANAGER_MAX = 255;
/** The policy counter of the design. */
export { TERMS_TEXT_MAX as POLICY_TEXT_MAX } from "./terms";
/** A signature image: PNG/JPG, at most 2 MB (the backend limit). */
export const SIGNATURE_TYPES = ["image/png", "image/jpeg"];
export const SIGNATURE_MAX_BYTES = 2048 * 1024;

const HEX = /^#[0-9a-fA-F]{6}$/;
const STORED = /^0x[0-9a-fA-F]{8}$/;

/** Stored colour (`0xFF...`, or already `#RRGGBB`) -> the colour input's `#RRGGBB`. */
export function colorToHex(value: string | null | undefined): string {
  if (!value) return DEFAULT_COLOR;
  if (HEX.test(value)) return value.toUpperCase();
  if (STORED.test(value)) return `#${value.slice(4).toUpperCase()}`;
  return DEFAULT_COLOR;
}

/** The colour input's `#RRGGBB` -> the stored `0xFFRRGGBB` (opaque). */
export function hexToColor(hex: string): string {
  const clean = HEX.test(hex) ? hex.slice(1).toUpperCase() : DEFAULT_COLOR.slice(1);
  return `0xFF${clean}`;
}

/** One payment method with the account options and the one currently linked. */
export type PaymentAccount = {
  /** The `payment_account_settings` row id (the thing updated). */
  id: string;
  name: string;
  options: { id: string; name: string; code: string }[];
  /** The linked account's id, "" before one is chosen. */
  accountId: string;
};

export type AccountingSettings = {
  manager: string;
  /** `#RRGGBB` for the colour input. */
  color: string;
  /** Stored signature path/URL, null when none. */
  signature: string | null;
  /** Policy HTML (or plain text saved by an older client). */
  policy: string;
  payments: PaymentAccount[];
};

export type AccountingSettingsResult =
  { state: "ok"; settings: AccountingSettings } | { state: "error" };

/** GET general-settings `data` -> the document fields (defaults when the row is empty). */
export function toGeneral(data: unknown): {
  manager: string;
  color: string;
  signature: string | null;
  policy: string;
} {
  if (!isRow(data)) return { manager: "", color: DEFAULT_COLOR, signature: null, policy: "" };
  return {
    manager: str(data.accounting_manager) ?? "",
    color: colorToHex(str(data.document_header_footer_color)),
    signature: str(data.signature) ?? null,
    policy: str(data.sales_and_return_policy) ?? "",
  };
}

/** GET payment-account `data` (an array) -> the payment rows with their selected account. */
export function toPayments(data: unknown): PaymentAccount[] {
  if (!Array.isArray(data)) return [];
  const rows: PaymentAccount[] = [];
  for (const row of data) {
    if (!isRow(row)) continue;
    const id = str(row.id);
    if (!id) continue;
    const tree = Array.isArray(row.account_tree) ? row.account_tree : [];
    const options: PaymentAccount["options"] = [];
    let accountId = "";
    for (const opt of tree) {
      if (!isRow(opt)) continue;
      const optId = str(opt.id);
      if (!optId) continue;
      options.push({ id: optId, name: str(opt.name) ?? optId, code: str(opt.code) ?? "" });
      if (opt.status === true || opt.status === 1) accountId = optId;
    }
    rows.push({ id, name: str(row.payment_name) ?? "", options, accountId });
  }
  return rows;
}

/** Field keys with their own error slot (the payment selects are keyed `account_<id>`). */
export const ACCOUNTING_FIELDS = [
  "accountingManager",
  "documentColor",
  "signature",
  "salesPolicy",
] as const;
export type AccountingField = (typeof ACCOUNTING_FIELDS)[number];

export type AccountingState = {
  error?: FormError;
  message?: string;
  fieldErrors?: Record<string, FieldError>;
  values?: FormValues;
  seq?: number;
};

/** A policy: optional, at most POLICY_TEXT_MAX visible characters. */
const policyText = z
  .string()
  .refine((v) => v.length <= TERMS_HTML_MAX && textOf(v).length <= TERMS_TEXT_MAX, "too_long");

const schema = z.object({
  accountingManager: z.string().trim().max(MANAGER_MAX, "too_long"),
  documentColor: z.string().refine((v) => HEX.test(v), "invalid"),
  salesPolicy: policyText,
});

export type ParsedGeneral = {
  manager: string;
  color: string;
  policy: string;
};

type Parsed =
  | { ok: true; general: ParsedGeneral; payments: { id: string; account_id: string }[] }
  | { ok: false; state: AccountingState };

const CODES: readonly string[] = ["required", "too_long", "invalid"];

/** Collects the per-method selects (`account_<id>`) with a chosen account. */
function paymentEntries(form: FormData): { id: string; account_id: string }[] {
  const entries: { id: string; account_id: string }[] = [];
  for (const [key, value] of form.entries()) {
    if (!key.startsWith("account_") || typeof value !== "string") continue;
    const id = key.slice("account_".length);
    if (isUuid(id) && isUuid(value)) entries.push({ id, account_id: value });
  }
  return entries;
}

export function parseAccountingForm(form: FormData): Parsed {
  const values: FormValues = {};
  for (const field of ACCOUNTING_FIELDS) {
    if (field === "signature") continue;
    const value = form.get(field);
    values[field] = typeof value === "string" ? value : "";
  }
  for (const [key, value] of form.entries()) {
    if (key.startsWith("account_") && typeof value === "string") values[key] = value;
  }

  const parsed = schema.safeParse({
    accountingManager: values.accountingManager ?? "",
    documentColor: values.documentColor ?? "",
    salesPolicy: values.salesPolicy ?? "",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, FieldError> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "");
      if (fieldErrors[field]) continue;
      const code = CODES.includes(issue.message) ? issue.message : "invalid";
      fieldErrors[field] = { code: code as FieldErrorCode };
    }
    return { ok: false, state: { error: "invalid", fieldErrors, values } };
  }

  return {
    ok: true,
    general: {
      manager: parsed.data.accountingManager,
      color: parsed.data.documentColor,
      policy: parsed.data.salesPolicy,
    },
    payments: paymentEntries(form),
  };
}

/** Backend field names -> form fields (for 400/422 field errors of general-settings). */
export const ACCOUNTING_BACKEND_FIELDS: Record<string, AccountingField> = {
  accounting_manager: "accountingManager",
  document_header_footer_color: "documentColor",
  signature: "signature",
  sales_and_return_policy: "salesPolicy",
};
