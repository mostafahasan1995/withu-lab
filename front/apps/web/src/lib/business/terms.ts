import { z } from "zod";
import { isRow, num, str } from "./map";
import type { FieldError, FieldErrorCode, FormError, FormValues } from "./properties-form";

/**
 * "Property terms" of the owner (one set for the whole business account; the backend keeps one
 * `terms_conditions_users` row per owner and applies it to every booking of the owner's units):
 * - GET  /business/terms   the owner's terms, `null` before the first save
 * - POST /business/terms   upsert (TermsDto):
 *   `insurance` (bool), `insurance_value` (int >= 0), `conditions` (required),
 *   `cancellation_policy` (required), `number_cancellation_days` (bool),
 *   `number_cancellation_days_value` (int >= 0). A value is required when its switch changes.
 * The backend sanitizes the two texts (they are HTML from the editor below) and enforces the
 * days rule on cancellation (cancellation-rules.ts: an accepted booking cannot be cancelled
 * within `number_cancellation_days_value` days of its start while the switch is on). The
 * insurance is added to the booking price as a refundable amount.
 */

/** Characters of each text (the design's counter). */
export const TERMS_TEXT_MAX = 2500;
/** Bound of the HTML itself, so markup cannot grow without limit (about 20 tags per character). */
export const TERMS_HTML_MAX = 60_000;
/** Column bounds: insurance_value is decimal(12,2), the days an int. */
export const INSURANCE_MAX = 9_999_999_999;
export const DAYS_MAX = 2_147_483_647;

export const TERMS_FIELDS = [
  "insurance",
  "insuranceValue",
  "conditions",
  "cancellationPolicy",
  "cancellationDays",
  "cancellationDaysValue",
] as const;
export type TermsField = (typeof TERMS_FIELDS)[number];

export type Terms = {
  insurance: boolean;
  insuranceValue: number;
  /** HTML (or plain text saved by an older client). */
  conditions: string;
  cancellationPolicy: string;
  cancellationDays: boolean;
  cancellationDaysValue: number;
};

export type TermsResult = { state: "ok"; terms: Terms } | { state: "error" };

export const emptyTerms: Terms = {
  insurance: false,
  insuranceValue: 0,
  conditions: "",
  cancellationPolicy: "",
  cancellationDays: false,
  cancellationDaysValue: 0,
};

const flag = (v: unknown) => v === true || v === 1 || v === "1";
const whole = (v: unknown) => {
  const n = num(v);
  return n !== null && n >= 0 ? Math.trunc(n) : 0;
};

/** The GET answer (`data`) -> the form's terms; `null` (nothing saved yet) -> empty terms. */
export function toTerms(data: unknown): Terms {
  if (!isRow(data)) return emptyTerms;
  return {
    insurance: flag(data.insurance),
    insuranceValue: whole(data.insurance_value),
    conditions: str(data.conditions) ?? "",
    cancellationPolicy: str(data.cancellation_policy) ?? "",
    cancellationDays: flag(data.number_cancellation_days),
    cancellationDaysValue: whole(data.number_cancellation_days_value),
  };
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** Visible text of editor HTML: tags dropped (a line break counts as one space), entities read. */
export function textOf(html: string): string {
  if (!html.includes("<")) return html;
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
      const lower = code.toLowerCase();
      if (lower.startsWith("#x")) return String.fromCodePoint(parseInt(lower.slice(2), 16));
      if (lower.startsWith("#")) return String.fromCodePoint(parseInt(lower.slice(1), 10));
      return ENTITIES[lower] ?? entity;
    });
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * What the editor starts with. Plain text (no `<`, saved by an older client) becomes one
 * paragraph per line; HTML is given as it is (the editor keeps only what it knows).
 */
export function toEditorHtml(value: string): string {
  if (value.includes("<")) return value;
  if (value.trim() === "") return "";
  return value
    .split(/\r?\n/)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join("");
}

/** A rich text: required, at most TERMS_TEXT_MAX visible characters. */
const richText = z
  .string()
  .refine((v) => textOf(v).replace(/ /g, " ").trim() !== "", "required")
  .refine((v) => v.length <= TERMS_HTML_MAX && textOf(v).length <= TERMS_TEXT_MAX, "too_long");

/** A whole number typed as text, required only while its switch is on. */
const amountText = (max: number) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d+$/.test(v), "integer")
    .refine((v) => v === "" || !/^\d+$/.test(v) || Number(v) <= max, "max");

const switchText = z.enum(["0", "1"], "invalid");

const termsSchema = z
  .object({
    insurance: switchText,
    insuranceValue: amountText(INSURANCE_MAX),
    conditions: richText,
    cancellationPolicy: richText,
    cancellationDays: switchText,
    cancellationDaysValue: amountText(DAYS_MAX),
  })
  .superRefine((v, ctx) => {
    if (v.insurance === "1" && v.insuranceValue === "") {
      ctx.addIssue({ code: "custom", path: ["insuranceValue"], message: "required" });
    }
    if (v.cancellationDays === "1" && v.cancellationDaysValue === "") {
      ctx.addIssue({ code: "custom", path: ["cancellationDaysValue"], message: "required" });
    }
  });

export type TermsState = {
  error?: FormError;
  message?: string;
  fieldErrors?: Partial<Record<TermsField, FieldError>>;
  values?: FormValues;
  seq?: number;
};

type Parsed = { ok: true; data: Terms } | { ok: false; state: TermsState };

const CODES: readonly string[] = ["required", "too_long", "integer", "max", "invalid"];

export function parseTermsForm(form: FormData): Parsed {
  const values: FormValues = {};
  for (const field of TERMS_FIELDS) {
    const value = form.get(field);
    values[field] = typeof value === "string" ? value : "";
  }
  const parsed = termsSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<TermsField, FieldError>> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "") as TermsField;
      if (!TERMS_FIELDS.includes(field) || fieldErrors[field]) continue;
      const code = CODES.includes(issue.message) ? issue.message : "invalid";
      fieldErrors[field] = { code: code as FieldErrorCode };
    }
    return { ok: false, state: { error: "invalid", fieldErrors, values } };
  }
  const d = parsed.data;
  return {
    ok: true,
    data: {
      insurance: d.insurance === "1",
      // An empty value of a switched-off field is saved as 0.
      insuranceValue: d.insuranceValue === "" ? 0 : Number(d.insuranceValue),
      conditions: d.conditions,
      cancellationPolicy: d.cancellationPolicy,
      cancellationDays: d.cancellationDays === "1",
      cancellationDaysValue: d.cancellationDaysValue === "" ? 0 : Number(d.cancellationDaysValue),
    },
  };
}

/** `POST /business/terms`: both values are always sent, so a switch change never lacks one. */
export function termsBody(t: Terms) {
  return {
    insurance: t.insurance,
    insurance_value: t.insuranceValue,
    conditions: t.conditions,
    cancellation_policy: t.cancellationPolicy,
    number_cancellation_days: t.cancellationDays,
    number_cancellation_days_value: t.cancellationDaysValue,
  };
}

/** Backend field names -> form fields (for 400/422 field errors). */
export const TERMS_BACKEND_FIELDS: Record<string, TermsField> = {
  insurance: "insurance",
  insurance_value: "insuranceValue",
  conditions: "conditions",
  cancellation_policy: "cancellationPolicy",
  number_cancellation_days: "cancellationDays",
  number_cancellation_days_value: "cancellationDaysValue",
};
