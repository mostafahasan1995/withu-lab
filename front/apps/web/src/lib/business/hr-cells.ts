import { formatDay } from "./format";
import type { HrColumn } from "./hr-records";
import {
  accountLabel,
  hoursMinutes,
  type AttendanceRow,
  type BenefitReason,
  type BenefitRow,
  type PlanRow,
  type SalaryRow,
} from "./hr-records-rows";

/**
 * The text of each cell of the HR lists: the table shows it and "Excel" / "Copy" export it, so
 * both always say the same. Latin digits in both languages, like the rest of the business area.
 */

export type CellLabels = {
  /** "SAR" / "ر.س". */
  currency: string;
  reason: (reason: BenefitReason) => string;
};

const DASH = "-";
const amountFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** `1,450.50 SAR` (always two decimals, like the design); "-" without an amount. */
export const moneyText = (amount: number | null, currency: string) =>
  amount === null ? DASH : `${amountFormat.format(amount)} ${currency}`;

/** `1h 30m` (the design's short form in both languages). */
export const durationText = (hours: number, minutes: number) => `${hours}h ${minutes}m`;

const numberText = (number: string | null) => (number ? `#${number}` : DASH);
const or = (value: string | null) => (value && value.trim() ? value : DASH);

export function attendanceCell(row: AttendanceRow, column: HrColumn): string {
  switch (column) {
    case "employee":
      return or(row.employee);
    case "jobTitle":
      return or(row.jobTitle);
    case "date":
      return or(row.date);
    case "entry":
      return or(row.entry);
    case "exit":
      return or(row.exit);
    case "duration":
      return or(row.duration);
    default:
      return DASH;
  }
}

export function salaryCell(row: SalaryRow, column: HrColumn, labels: CellLabels): string {
  const money = (amount: number) => moneyText(amount, labels.currency);
  switch (column) {
    case "employee":
      return or(row.employee);
    case "salary":
      return money(row.salary);
    case "transport":
      return money(row.transport);
    case "housing":
      return money(row.housing);
    case "commission":
      return money(row.commission);
    case "delayTime":
      return durationText(row.delay.hours, row.delay.minutes);
    case "delayAmount":
      return money(row.delay.amount);
    case "workHours": {
      const worked = hoursMinutes(row.workHours);
      return durationText(worked.hours, worked.minutes);
    }
    case "overtime":
      return durationText(row.overtime.hours, row.overtime.minutes);
    case "overtimeAmount":
      return money(row.overtime.amount);
    case "rewards":
      return money(row.rewards);
    case "discounts":
      return money(row.discounts);
    case "socialInsurance":
      return money(row.socialInsurance);
    case "advances":
      return money(row.advances);
    case "pledges":
      return money(row.pledges);
    case "net":
      return money(row.net);
    default:
      return DASH;
  }
}

export function benefitCell(row: BenefitRow, column: HrColumn, labels: CellLabels): string {
  switch (column) {
    case "number":
      return numberText(row.number);
    case "employee":
      return or(row.employee);
    case "reason":
      return row.reason ? labels.reason(row.reason) : DASH;
    case "date":
      return formatDay(row.date);
    case "amount":
      return moneyText(row.amount, labels.currency);
    case "note":
      return or(row.note);
    default:
      return DASH;
  }
}

export function planCell(row: PlanRow, column: HrColumn, labels: CellLabels): string {
  switch (column) {
    case "number":
      return numberText(row.number);
    case "name":
      return or(row.name);
    case "employeeShare":
      return moneyText(row.employeeShare, labels.currency);
    case "companyShare":
      return moneyText(row.companyShare, labels.currency);
    case "deductionsAccount":
      return or(accountLabel(row.deductions));
    case "expensesAccount":
      return or(accountLabel(row.expenses));
    case "date":
      return or(row.created);
    default:
      return DASH;
  }
}

/** Rows of the export: tab / comma separated text cannot hold line breaks or tabs. */
const flat = (cell: string) => cell.replace(/[\t\r\n]+/g, " ");

/** Tab-separated text (Copy): one header line and one line per row. */
export function tsvOf(head: string[], body: string[][]): string {
  return [head, ...body].map((line) => line.map(flat).join("\t")).join("\n");
}

/** CSV with a BOM (Excel reads Arabic text right); fields quoted when needed. */
export function csvOf(head: string[], body: string[][]): string {
  const quote = (cell: string) => {
    const text = flat(cell);
    // A leading = + - @ would run as a formula in Excel.
    const safe = /^[=+\-@]/.test(text) && !/^-?\d/.test(text) ? `'${text}` : text;
    return /[",;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return `﻿${[head, ...body].map((line) => line.map(quote).join(",")).join("\r\n")}\r\n`;
}

export type HrRowOf = {
  attendance: AttendanceRow;
  salaries: SalaryRow;
  entitlements: BenefitRow;
  insurance: PlanRow;
};

/** The cell text of any list. */
export function cellOf<K extends keyof HrRowOf>(
  kind: K,
  row: HrRowOf[K],
  column: HrColumn,
  labels: CellLabels,
): string {
  switch (kind) {
    case "attendance":
      return attendanceCell(row as AttendanceRow, column);
    case "salaries":
      return salaryCell(row as SalaryRow, column, labels);
    case "entitlements":
      return benefitCell(row as BenefitRow, column, labels);
    default:
      return planCell(row as PlanRow, column, labels);
  }
}

/** The export's lines: the shown columns of each row. */
export const exportBody = <K extends keyof HrRowOf>(
  kind: K,
  rows: HrRowOf[K][],
  columns: readonly HrColumn[],
  labels: CellLabels,
): string[][] => rows.map((row) => columns.map((column) => cellOf(kind, row, column, labels)));
