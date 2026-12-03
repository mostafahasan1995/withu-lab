import type { FormError } from "./properties-form";
import { isUuid, toDay } from "./query";
import { BENEFIT_REASONS } from "./hr-records-rows";

/**
 * The add / edit dialogs of the HR record lists: the same checks as the backend DTOs
 * (withunew-back src/hr/records/records.dto.ts, src/hr/insurance/insurance.dto.ts) and the
 * bodies sent.
 * - attendance: POST employeeAttendance `{ employee_id, date, entry_time, exit_time (after the
 *   entry, H:i), latitude_entry, longitude_entry, latitude_exit, longitude_exit }` (all required).
 * - benefit:    POST endOfService `{ employee_id, reason, amount, date, note }` (all required; the
 *   amount is entered by the owner, the backend has no formula).
 * - plan:       POST socialInsurance / PUT socialInsurance/:id `{ name, employee_share,
 *   company_share, account_tree_deductions, account_tree_expenses }` (all required on add).
 */

export const HR_FIELD_CODES = [
  "required",
  "too_long",
  "number",
  "min",
  "too_big",
  "date",
  "time",
  "time_order",
  "location",
] as const;
export type HrFieldCode = (typeof HR_FIELD_CODES)[number];
/** A message key of the dialog, or a backend text shown as is. */
export type HrFieldError = { code: HrFieldCode } | { text: string };

export type HrFormState = {
  error?: FormError;
  /** Backend message (400 `{ message }`, already in the request language). */
  message?: string;
  fieldErrors?: Record<string, HrFieldError>;
  values?: Record<string, string>;
  /** Changes on every answer, so the dialog is drawn again with the returned values. */
  seq?: number;
};

export type HrValues = Record<string, string>;
type Checked =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; fieldErrors: Record<string, { code: HrFieldCode }> };

const TEXT_MAX = 255;
/** `Decimal(10, 2)` of the amounts. */
const AMOUNT_MAX = 99_999_999.99;
const AMOUNT = /^\d+(\.\d{1,2})?$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const COORD = /^-?\d{1,3}(\.\d+)?$/;

const get = (values: HrValues, key: string) => (values[key] ?? "").trim();

function requiredText(value: string): HrFieldCode | null {
  if (!value) return "required";
  return value.length > TEXT_MAX ? "too_long" : null;
}

function amount(value: string): HrFieldCode | null {
  if (!value) return "required";
  if (!AMOUNT.test(value)) return /^-/.test(value) ? "min" : "number";
  return Number(value) > AMOUNT_MAX ? "too_big" : null;
}

const day = (value: string): HrFieldCode | null =>
  !value ? "required" : toDay(value) ? null : "date";

const time = (value: string): HrFieldCode | null =>
  !value ? "required" : TIME.test(value.slice(0, 5)) && value.length <= 8 ? null : "time";

const id = (value: string): HrFieldCode | null => (isUuid(value) ? null : "required");

/** A map pin: both numbers, latitude within ±90 and longitude within ±180. */
function pin(lat: string, lng: string): HrFieldCode | null {
  if (!lat || !lng || !COORD.test(lat) || !COORD.test(lng)) return "location";
  return Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180 ? null : "location";
}

function result(
  errors: Record<string, HrFieldCode | null>,
  body: () => Record<string, unknown>,
): Checked {
  const fieldErrors: Record<string, { code: HrFieldCode }> = {};
  for (const [field, code] of Object.entries(errors)) if (code) fieldErrors[field] = { code };
  return Object.keys(fieldErrors).length ? { ok: false, fieldErrors } : { ok: true, body: body() };
}

/** `HH:MM` of a time input (`HH:MM` or `HH:MM:SS`). */
const hhmm = (value: string) => value.slice(0, 5);

export function checkAttendance(values: HrValues): Checked {
  const entry = get(values, "entry");
  const exit = get(values, "exit");
  const entryError = time(entry);
  let exitError = time(exit);
  if (!entryError && !exitError && hhmm(exit) <= hhmm(entry)) exitError = "time_order";
  return result(
    {
      employeeId: id(get(values, "employeeId")),
      date: day(get(values, "date")),
      entry: entryError,
      exit: exitError,
      entryLocation: pin(get(values, "entryLat"), get(values, "entryLng")),
      exitLocation: pin(get(values, "exitLat"), get(values, "exitLng")),
    },
    () => ({
      employee_id: get(values, "employeeId"),
      date: get(values, "date"),
      entry_time: hhmm(entry),
      latitude_entry: get(values, "entryLat"),
      longitude_entry: get(values, "entryLng"),
      exit_time: hhmm(exit),
      latitude_exit: get(values, "exitLat"),
      longitude_exit: get(values, "exitLng"),
    }),
  );
}

export function checkBenefit(values: HrValues): Checked {
  const reason = get(values, "reason");
  return result(
    {
      employeeId: id(get(values, "employeeId")),
      reason: (BENEFIT_REASONS as readonly string[]).includes(reason) ? null : "required",
      amount: amount(get(values, "amount")),
      date: day(get(values, "date")),
      note: requiredText(get(values, "note")),
    },
    () => ({
      employee_id: get(values, "employeeId"),
      reason,
      amount: Number(get(values, "amount")),
      date: get(values, "date"),
      note: get(values, "note"),
    }),
  );
}

export function checkPlan(values: HrValues): Checked {
  return result(
    {
      name: requiredText(get(values, "name")),
      employeeShare: amount(get(values, "employeeShare")),
      companyShare: amount(get(values, "companyShare")),
      deductionsAccount: id(get(values, "deductionsAccount")),
      expensesAccount: id(get(values, "expensesAccount")),
    },
    () => ({
      name: get(values, "name"),
      employee_share: Number(get(values, "employeeShare")),
      company_share: Number(get(values, "companyShare")),
      account_tree_deductions: get(values, "deductionsAccount"),
      account_tree_expenses: get(values, "expensesAccount"),
    }),
  );
}

/** Backend field -> dialog field, for the backend's field errors. */
export const ATTENDANCE_FIELDS: Record<string, string> = {
  employee_id: "employeeId",
  date: "date",
  entry_time: "entry",
  exit_time: "exit",
  latitude_entry: "entryLocation",
  longitude_entry: "entryLocation",
  latitude_exit: "exitLocation",
  longitude_exit: "exitLocation",
};
export const BENEFIT_FIELDS: Record<string, string> = {
  employee_id: "employeeId",
  reason: "reason",
  amount: "amount",
  date: "date",
  note: "note",
};
export const PLAN_FIELDS: Record<string, string> = {
  name: "name",
  employee_share: "employeeShare",
  company_share: "companyShare",
  account_tree_deductions: "deductionsAccount",
  account_tree_expenses: "expensesAccount",
};
