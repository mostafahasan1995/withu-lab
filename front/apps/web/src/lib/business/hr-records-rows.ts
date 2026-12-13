import type { Locale } from "@withu/i18n";
import { isRow, str, type Row } from "./map";

/**
 * Rows of the HR record lists, from the backend (withunew-back src/hr, every route scoped to
 * the signed-in owner's own records):
 * - attendance: `GET business/humanResourcesSection/employeeAttendance` (`search`, pages), each
 *   day with its `employee`; `duration` is the time between entry and exit (`HH:MM:SS`).
 * - salaries: `GET business/humanResourcesSection/payroll?year=&month=`: one line per employee,
 *   every amount computed by the backend (src/hr/payroll/payroll.calculator.ts); not paged.
 * - benefits: `GET business/humanResourcesSection/endOfService` (`search`, pages).
 * - insurance plans: `GET business/humanResourcesSection/socialInsurance` (`search`, pages),
 *   each with its two accounts (`deductions_account`, `expenses_account`: code and names).
 * - employees (the dialogs' select): `GET business/humanResourcesSection/employee/index`.
 * - accounts (the plan dialog's selects): `GET business/ERP/Accounting/COA/account-tree/index`.
 */

/** A backend amount (`"10.00"`, `"12.5"`, `10`) -> number, or null. */
export function amountOf(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** A whole number of the backend (`5` or `"5"`), or 0. */
const wholeOf = (value: unknown): number => {
  const n = amountOf(value);
  return n === null ? 0 : Math.trunc(n);
};

/** `YYYY-MM-DD` of a date (or the day part of a longer value), or null. */
const dayOf = (value: unknown): string | null => {
  const text = str(value);
  const match = text ? /^(\d{4}-\d{2}-\d{2})/.exec(text) : null;
  return match?.[1] ?? null;
};

/** `HH:MM:SS` (or `HH:MM`) of a time, or null. */
const timeOf = (value: unknown): string | null => {
  const text = str(value);
  const match = text ? /^(\d{2}:\d{2})(:\d{2})?$/.exec(text) : null;
  return match ? `${match[1]}${match[2] ?? ":00"}` : null;
};

const readable = (value: unknown): string | null => {
  if (typeof value === "number") return String(value);
  return typeof value === "string" && value.trim() ? value.trim() : null;
};

/** "First Last", else the login name, else null. */
export function employeeNameOf(employee: unknown): string | null {
  if (!isRow(employee)) return null;
  const full = [str(employee.first_name), str(employee.last_name)]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
  return full || str(employee.employee_name)?.trim() || str(employee.name)?.trim() || null;
}

/* ---------- attendance ---------- */

export type AttendanceRow = {
  id: string;
  employee: string | null;
  jobTitle: string | null;
  /** `YYYY-MM-DD`. */
  date: string | null;
  /** `HH:MM:SS`. */
  entry: string | null;
  exit: string | null;
  duration: string | null;
};

export function toAttendanceRow(raw: unknown): AttendanceRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const employee = isRow(raw.employee) ? raw.employee : null;
  return {
    id,
    employee: employeeNameOf(employee),
    jobTitle: employee ? (str(employee.job_title)?.trim() ?? null) || null : null,
    date: dayOf(raw.date),
    entry: timeOf(raw.entry_time),
    exit: timeOf(raw.exit_time),
    duration: timeOf(raw.duration),
  };
}

/* ---------- salaries ---------- */

/** Time and amount of the delays or the overtime of the month. */
export type TimeAmount = { hours: number; minutes: number; amount: number };

export type SalaryRow = {
  employeeId: string;
  employee: string | null;
  salary: number;
  transport: number;
  housing: number;
  commission: number;
  delay: TimeAmount;
  /** Hours worked in the month (decimal, e.g. 7.5). */
  workHours: number;
  overtime: TimeAmount;
  rewards: number;
  discounts: number;
  /** The employee's social insurance (GOSI) share of the month, already taken from the net. */
  socialInsurance: number;
  advances: number;
  /** Custody amounts handed to the employee in the month (shown; not part of the net). */
  pledges: number;
  /** Net salary as the backend computed it. */
  net: number;
};

const money = (value: unknown) => amountOf(value) ?? 0;

const timeAmountOf = (value: unknown): TimeAmount => {
  const row: Row = isRow(value) ? value : {};
  return {
    hours: wholeOf(row.hours),
    minutes: wholeOf(row.minutes),
    amount: money(row.total_amount),
  };
};

export function toSalaryRow(raw: unknown): SalaryRow | null {
  if (!isRow(raw) || !isRow(raw.employee)) return null;
  const employee = raw.employee;
  const employeeId = str(employee.id);
  if (!employeeId) return null;
  return {
    employeeId,
    employee: employeeNameOf(employee),
    salary: money(employee.salary),
    transport: money(employee.transportation_allowance),
    housing: money(employee.housing_allowance),
    commission: money(employee.profit_commission),
    delay: timeAmountOf(raw.total_delays),
    workHours: money(raw.work_hours),
    overtime: timeAmountOf(raw.overtime_hours),
    rewards: money(raw.total_rewards),
    discounts: money(raw.total_discounts),
    socialInsurance: money(raw.total_social_insurance),
    advances: money(raw.total_advances),
    pledges: money(raw.total_pledges),
    net: money(raw.total_salary),
  };
}

export const salaryRowsOf = (data: unknown): SalaryRow[] | null =>
  Array.isArray(data)
    ? data.map(toSalaryRow).filter((row): row is SalaryRow => row !== null)
    : null;

/** Hours and minutes of a decimal number of hours (`7.5` -> 7 h 30 m). */
export function hoursMinutes(hours: number): { hours: number; minutes: number } {
  const total = Math.round(Math.max(0, hours) * 60);
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/* ---------- end-of-service benefits ---------- */

export const BENEFIT_REASONS = [
  "contract_ended",
  "resignation",
  "termination",
  "retirement",
] as const;
export type BenefitReason = (typeof BENEFIT_REASONS)[number];

export type BenefitRow = {
  id: string;
  /** `unique_id`, the readable number. */
  number: string | null;
  employee: string | null;
  reason: BenefitReason | null;
  date: string | null;
  amount: number | null;
  note: string | null;
};

export function toBenefitRow(raw: unknown): BenefitRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const reason = str(raw.reason);
  return {
    id,
    number: readable(raw.unique_id),
    employee: employeeNameOf(raw.employee),
    reason: (BENEFIT_REASONS as readonly string[]).includes(reason ?? "")
      ? (reason as BenefitReason)
      : null,
    date: dayOf(raw.date),
    amount: amountOf(raw.amount),
    note: str(raw.note)?.trim() || null,
  };
}

/* ---------- social insurance plans ---------- */

export type AccountRef = { id: string; code: string | null; name: string | null };

export type PlanRow = {
  id: string;
  number: string | null;
  name: string;
  employeeShare: number | null;
  companyShare: number | null;
  deductions: AccountRef | null;
  expenses: AccountRef | null;
  /** Day the plan was added (`created_at`, app time). */
  created: string | null;
};

const accountOf = (id: unknown, account: unknown, locale: Locale): AccountRef | null => {
  const accountId = str(id);
  if (!accountId) return null;
  if (!isRow(account)) return { id: accountId, code: null, name: null };
  const name = locale === "ar" ? str(account.name_ar) : str(account.name_en);
  return {
    id: accountId,
    code: str(account.code),
    name: name ?? str(account.name_ar) ?? str(account.name_en),
  };
};

export function toPlanRow(raw: unknown, locale: Locale): PlanRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  return {
    id,
    number: readable(raw.unique_id),
    name: str(raw.name) ?? "",
    employeeShare: amountOf(raw.employee_share),
    companyShare: amountOf(raw.company_share),
    deductions: accountOf(raw.account_tree_deductions, raw.deductions_account, locale),
    expenses: accountOf(raw.account_tree_expenses, raw.expenses_account, locale),
    // Laravel timestamps are already in app time (`YYYY-MM-DD HH:MM:SS`).
    created: dayOf(raw.created_at),
  };
}

/** `1234 - Name`, the code alone, or the id (an account the owner cannot see any more). */
export const accountLabel = (account: AccountRef | null): string | null =>
  account ? [account.code, account.name].filter(Boolean).join(" - ") || account.id : null;

/* ---------- options of the dialogs ---------- */

export type EmployeeOption = {
  id: string;
  name: string;
  nationality: string | null;
  /** Bank account / IBAN number (`account_number`), "رقم الايبان" in the attendance dialog. */
  iban: string | null;
};

export function employeeOptionsOf(page: unknown): EmployeeOption[] {
  const list = isRow(page) && Array.isArray(page.data) ? page.data : [];
  return list.flatMap((raw) => {
    if (!isRow(raw)) return [];
    const id = str(raw.id);
    if (!id) return [];
    return [
      {
        id,
        name: employeeNameOf(raw) ?? id,
        nationality: str(raw.nationality)?.trim() || null,
        iban: str(raw.account_number)?.trim() || null,
      },
    ];
  });
}

export type AccountOption = { id: string; label: string };

/** The chart of accounts (a tree of `{ id, name, code, children }`) as one list, in order. */
export function accountOptionsOf(tree: unknown): AccountOption[] {
  const out: AccountOption[] = [];
  const walk = (nodes: unknown, depth: number) => {
    if (!Array.isArray(nodes) || depth > 20) return;
    for (const node of nodes) {
      if (!isRow(node)) continue;
      const id = str(node.id);
      if (id) {
        const label = [str(node.code), str(node.name)].filter(Boolean).join(" - ");
        out.push({ id, label: label || id });
      }
      walk(node.children, depth + 1);
    }
  };
  walk(tree, 0);
  return out;
}
