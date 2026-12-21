import { riyadhDayOf } from "./format";
import { BONUS_TYPES, DEDUCTION_TYPES, type BonusType, type DeductionType } from "./hr-adjustments";
import { isRow, str, type Row } from "./map";
import { amountOf, readableNumber } from "./promos";

/**
 * Rows of the bonuses, deductions and advances lists, from the backend JSON (snake_case,
 * `YYYY-MM-DD` days, amounts as `"10.00"`):
 * - reward / discount: `{ id, unique_id, date, type, employee_id, value, description,
 *   employee: { first_name, last_name, employee_name, job_title, mobile_number } }`
 * - advance: `{ id, unique_id, employee_id, employee_name, job_name, phone, advance_amount,
 *   discount_amount, date, start_date, end_date }` (name, job and phone are saved with it)
 */

/** One of the owner's employees, for the dialogs' select. */
export type EmployeeOption = {
  id: string;
  name: string;
  jobTitle: string | null;
  phone: string | null;
};

type Shared = {
  id: string;
  /** Readable number (`unique_id`), or null. */
  number: string | null;
  employeeId: string;
  employeeName: string | null;
  jobTitle: string | null;
  phone: string | null;
  amount: number | null;
  /** `YYYY-MM-DD`, or null. */
  date: string | null;
};

export type BonusRow = Shared & { type: BonusType; description: string | null };
export type DeductionRow = Shared & { type: DeductionType; description: string | null };
export type AdvanceRow = Shared & {
  /** Taken off each month (`discount_amount`). */
  monthly: number | null;
  /** First and last repayment days (`start_date`, `end_date`). */
  start: string | null;
  end: string | null;
};
export type HrAdjustRow = BonusRow | DeductionRow | AdvanceRow;

const day = (value: unknown) => {
  const text = str(value);
  return text && /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : null;
};

/** "First Last", or the login name when the employee has no first / last name. */
export function employeeNameOf(employee: Row): string | null {
  const full = [str(employee.first_name), str(employee.last_name)]
    .filter((part): part is string => Boolean(part?.trim()))
    .map((part) => part.trim())
    .join(" ");
  return full || str(employee.employee_name)?.trim() || null;
}

export function toEmployeeOption(raw: unknown): EmployeeOption | null {
  if (!isRow(raw) || !str(raw.id)) return null;
  return {
    id: String(raw.id),
    name: employeeNameOf(raw) ?? String(raw.unique_id ?? raw.id),
    jobTitle: str(raw.job_title)?.trim() || null,
    phone: str(raw.mobile_number)?.trim() || null,
  };
}

/** Employees of a backend page (`{ data: [...] }`), in its order. */
export function employeeOptionsOf(page: unknown): EmployeeOption[] {
  const rows = isRow(page) && Array.isArray(page.data) ? page.data : [];
  return rows.map(toEmployeeOption).filter((row): row is EmployeeOption => row !== null);
}

function adjustment(
  raw: unknown,
): (Shared & { rawType: string; description: string | null }) | null {
  if (!isRow(raw) || !str(raw.id) || !str(raw.employee_id)) return null;
  const employee = isRow(raw.employee) ? raw.employee : {};
  return {
    id: String(raw.id),
    number: readableNumber(raw.unique_id),
    employeeId: String(raw.employee_id),
    employeeName: employeeNameOf(employee),
    jobTitle: str(employee.job_title)?.trim() || null,
    phone: str(employee.mobile_number)?.trim() || null,
    amount: amountOf(raw.value),
    date: day(raw.date),
    rawType: str(raw.type) ?? "",
    description: str(raw.description)?.trim() || null,
  };
}

export function toBonusRow(raw: unknown): BonusRow | null {
  const row = adjustment(raw);
  if (!row) return null;
  const { rawType, ...rest } = row;
  const type = (BONUS_TYPES as readonly string[]).includes(rawType)
    ? (rawType as BonusType)
    : "others";
  return { ...rest, type };
}

export function toDeductionRow(raw: unknown): DeductionRow | null {
  const row = adjustment(raw);
  if (!row) return null;
  const { rawType, ...rest } = row;
  const type = (DEDUCTION_TYPES as readonly string[]).includes(rawType)
    ? (rawType as DeductionType)
    : "others";
  return { ...rest, type };
}

export function toAdvanceRow(raw: unknown): AdvanceRow | null {
  if (!isRow(raw) || !str(raw.id) || !str(raw.employee_id)) return null;
  return {
    id: String(raw.id),
    number: readableNumber(raw.unique_id),
    employeeId: String(raw.employee_id),
    employeeName: str(raw.employee_name)?.trim() || null,
    jobTitle: str(raw.job_name)?.trim() || null,
    phone: str(raw.phone)?.trim() || null,
    amount: amountOf(raw.advance_amount),
    monthly: amountOf(raw.discount_amount),
    date: day(raw.date),
    start: day(raw.start_date),
    end: day(raw.end_date),
  };
}

export type AdvanceStatus = "upcoming" | "repaying" | "done";

/**
 * Repayment state of an advance on `today` (app time): before the first repayment day, between
 * the first and the last, or after the last. Null without both days. Shown only: the backend
 * keeps no status and payroll does its own math.
 */
export function advanceStatusOf(
  row: Pick<AdvanceRow, "start" | "end">,
  today = riyadhDayOf(new Date()) ?? new Date().toISOString().slice(0, 10),
): AdvanceStatus | null {
  if (!row.start || !row.end) return null;
  if (today < row.start) return "upcoming";
  return today > row.end ? "done" : "repaying";
}

/** A Saudi mobile as saved (`9665XXXXXXXX`) -> the local part for the +966 field (`5XXXXXXXX`). */
export function localMobile(phone: string | null): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("966")) return digits.slice(3);
  if (digits.startsWith("05")) return digits.slice(1);
  return digits;
}
