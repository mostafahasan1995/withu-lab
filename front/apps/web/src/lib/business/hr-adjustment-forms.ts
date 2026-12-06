import type { AdvanceRow, BonusRow, DeductionRow } from "./hr-adjustment-rows";
import { localMobile } from "./hr-adjustment-rows";
import {
  BONUS_TYPES,
  DEDUCTION_TYPES,
  type BonusType,
  type DeductionType,
  type HrAdjustKind,
} from "./hr-adjustments";
import type { FormError } from "./properties-form";
import { isUuid, toDay } from "./query";

/**
 * The add / edit dialogs of bonuses, deductions and advances: the same checks as the backend
 * DTOs (withunew-back src/hr/adjustments/adjustment.dto.ts, src/hr/records/records.dto.ts) and
 * the bodies sent.
 * - bonus:     POST reward / PUT reward/:id `{ employee_id, value, type, date, description }`
 * - deduction: POST discount / PUT discount/:id, the same body
 * - advance:   POST advance / PUT advance/:id `{ employee_id, employee_name, job_name, phone,
 *   advance_amount, discount_amount, date, start_date, end_date }`; the phone is a Saudi
 *   mobile (`9665` + 8 digits) and the last repayment day is not before the first. The
 *   employee name is the chosen employee's (the server action adds it).
 * The description is always sent, so clearing it on edit clears it.
 */

export const HR_FIELD_CODES = [
  "required",
  "too_long",
  "number",
  "too_big",
  "date",
  "order",
  "phone",
  "employee",
] as const;
export type HrFieldCode = (typeof HR_FIELD_CODES)[number];
/** A message key of the dialog, or a backend text shown as is. */
export type HrFieldError = { code: HrFieldCode } | { text: string };

export type HrFormState = {
  error?: FormError;
  /** Backend message (400 `{ message }`, already in the request language). */
  message?: string;
  fieldErrors?: Record<string, HrFieldError>;
  values?: HrValues;
  /** Changes on every answer, so the dialog is drawn again with the returned values. */
  seq?: number;
};

export type HrValues = Record<string, string>;
type Errors = Record<string, { code: HrFieldCode }>;
type Checked<Body> = { ok: true; body: Body } | { ok: false; fieldErrors: Errors };

/** Fields of each dialog, in the design's order. */
export const HR_FORM_FIELDS = {
  bonuses: ["employeeId", "amount", "type", "date", "description"],
  deductions: ["employeeId", "jobTitle", "amount", "type", "date", "description"],
  advances: ["employeeId", "jobTitle", "phone", "amount", "monthly", "date", "start", "end"],
} as const satisfies Record<HrAdjustKind, readonly string[]>;

/** Backend field -> dialog field, for the backend's field errors. */
export const HR_BACKEND_FIELDS: Record<HrAdjustKind, Record<string, string>> = {
  bonuses: {
    employee_id: "employeeId",
    value: "amount",
    type: "type",
    date: "date",
    description: "description",
  },
  deductions: {
    employee_id: "employeeId",
    value: "amount",
    type: "type",
    date: "date",
    description: "description",
  },
  advances: {
    employee_id: "employeeId",
    employee_name: "employeeId",
    job_name: "jobTitle",
    phone: "phone",
    advance_amount: "amount",
    discount_amount: "monthly",
    date: "date",
    start_date: "start",
    end_date: "end",
  },
};

const TEXT_MAX = 255;
/** `Decimal(10, 2)` of the amounts. */
const AMOUNT_MAX = 99_999_999.99;
const AMOUNT = /^\d+(\.\d{1,2})?$/;

const get = (values: HrValues, key: string) => (values[key] ?? "").trim();

function amount(value: string): HrFieldCode | null {
  if (!value) return "required";
  if (!AMOUNT.test(value)) return "number";
  return Number(value) > AMOUNT_MAX ? "too_big" : null;
}

function requiredText(value: string): HrFieldCode | null {
  if (!value) return "required";
  return value.length > TEXT_MAX ? "too_long" : null;
}

/** The +966 field: `5XXXXXXXX` (also `05…`, `9665…`, spaces) -> `9665XXXXXXXX`, or null. */
export function saudiMobile(value: string): string | null {
  const local = localMobile(value);
  return /^5\d{8}$/.test(local) ? `966${local}` : null;
}

function dayOf(values: HrValues, key: string, errors: Errors): string {
  const raw = get(values, key);
  const value = toDay(raw);
  if (!value) errors[key] = { code: raw ? "date" : "required" };
  return value ?? "";
}

function done<Body>(errors: Errors, body: Body): Checked<Body> {
  return Object.keys(errors).length ? { ok: false, fieldErrors: errors } : { ok: true, body };
}

export type AdjustmentBody = {
  employee_id: string;
  value: number;
  type: string;
  date: string;
  description: string;
};

/** Bonus / deduction dialog values (`employeeId, amount, type, date, description`) -> body. */
export function checkAdjustment(
  kind: "bonuses" | "deductions",
  values: HrValues,
): Checked<AdjustmentBody> {
  const errors: Errors = {};
  const set = (field: string, code: HrFieldCode | null) => {
    if (code) errors[field] = { code };
  };
  const employeeId = get(values, "employeeId");
  set("employeeId", employeeId ? (isUuid(employeeId) ? null : "employee") : "required");
  set("amount", amount(get(values, "amount")));
  const types: readonly string[] = kind === "bonuses" ? BONUS_TYPES : DEDUCTION_TYPES;
  const type = get(values, "type");
  set("type", types.includes(type) ? null : "required");
  const date = dayOf(values, "date", errors);
  const description = get(values, "description");
  set("description", description.length > TEXT_MAX ? "too_long" : null);
  return done(errors, {
    employee_id: employeeId,
    value: Number(get(values, "amount")),
    type,
    date,
    description,
  });
}

export type AdvanceBody = {
  employee_id: string;
  job_name: string;
  phone: string;
  advance_amount: number;
  discount_amount: number;
  date: string;
  start_date: string;
  end_date: string;
};

/** Advance dialog values -> body (without `employee_name`, added by the server action). */
export function checkAdvance(values: HrValues): Checked<AdvanceBody> {
  const errors: Errors = {};
  const set = (field: string, code: HrFieldCode | null) => {
    if (code) errors[field] = { code };
  };
  const employeeId = get(values, "employeeId");
  set("employeeId", employeeId ? (isUuid(employeeId) ? null : "employee") : "required");
  set("jobTitle", requiredText(get(values, "jobTitle")));
  const rawPhone = get(values, "phone");
  const phone = saudiMobile(rawPhone);
  set("phone", phone ? null : rawPhone ? "phone" : "required");
  set("amount", amount(get(values, "amount")));
  set("monthly", amount(get(values, "monthly")));
  const date = dayOf(values, "date", errors);
  const start = dayOf(values, "start", errors);
  const end = dayOf(values, "end", errors);
  if (start && end && end < start) errors.end = { code: "order" };
  return done(errors, {
    employee_id: employeeId,
    job_name: get(values, "jobTitle"),
    phone: phone ?? "",
    advance_amount: Number(get(values, "amount")),
    discount_amount: Number(get(values, "monthly")),
    date,
    start_date: start,
    end_date: end,
  });
}

export const checkHrForm = (kind: HrAdjustKind, values: HrValues) =>
  kind === "advances" ? checkAdvance(values) : checkAdjustment(kind, values);

const amountText = (value: number | null) => (value === null ? "" : String(value));

/** Dialog values of a saved row, or of a new one (the design's first type is chosen). */
export function bonusValues(row: BonusRow | null): HrValues {
  if (!row) return { type: "awarding" satisfies BonusType };
  return {
    employeeId: row.employeeId,
    amount: amountText(row.amount),
    type: row.type,
    date: row.date ?? "",
    description: row.description ?? "",
  };
}

export function deductionValues(row: DeductionRow | null): HrValues {
  if (!row) return { type: "violation_system" satisfies DeductionType };
  return {
    employeeId: row.employeeId,
    jobTitle: row.jobTitle ?? "",
    amount: amountText(row.amount),
    type: row.type,
    date: row.date ?? "",
    description: row.description ?? "",
  };
}

export function advanceValues(row: AdvanceRow | null): HrValues {
  if (!row) return {};
  return {
    employeeId: row.employeeId,
    jobTitle: row.jobTitle ?? "",
    phone: localMobile(row.phone),
    amount: amountText(row.amount),
    monthly: amountText(row.monthly),
    date: row.date ?? "",
    start: row.start ?? "",
    end: row.end ?? "",
  };
}
