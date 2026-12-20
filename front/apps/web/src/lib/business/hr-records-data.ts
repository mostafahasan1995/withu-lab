import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import {
  hrListQuery,
  hrPageOf,
  foldText,
  pageOfAll,
  payrollQuery,
  type HrFilters,
  type HrResult,
} from "./hr-records";
import {
  accountOptionsOf,
  employeeOptionsOf,
  salaryRowsOf,
  toAttendanceRow,
  toBenefitRow,
  toPlanRow,
  type AccountOption,
  type AttendanceRow,
  type BenefitRow,
  type EmployeeOption,
  type PlanRow,
  type SalaryRow,
} from "./hr-records-rows";

/**
 * The HR record lists, read with the signed-in owner's token (routes in ./hr-records-rows.ts).
 * Writes are the server actions in ./hr-records-actions.ts.
 */

export const HR_SECTION = "/api/v1/business/humanResourcesSection";
const ACCOUNTS = "/api/v1/business/ERP/Accounting/COA/account-tree/index";
/** Most employees the dialogs list (the backend's largest page). */
const EMPLOYEES_MAX = 100;

async function list<Row>(
  locale: Locale,
  path: string,
  query: string,
  toRow: (raw: unknown) => Row | null,
): Promise<HrResult<Row>> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, path, query);
  const page = result.ok ? hrPageOf(result.data, toRow) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

export const getAttendance = (locale: Locale, f: HrFilters): Promise<HrResult<AttendanceRow>> =>
  list(locale, `${HR_SECTION}/employeeAttendance`, hrListQuery(f), toAttendanceRow);

export const getBenefits = (locale: Locale, f: HrFilters): Promise<HrResult<BenefitRow>> =>
  list(locale, `${HR_SECTION}/endOfService`, hrListQuery(f), toBenefitRow);

export const getPlans = (locale: Locale, f: HrFilters): Promise<HrResult<PlanRow>> =>
  list(locale, `${HR_SECTION}/socialInsurance`, hrListQuery(f), (raw) => toPlanRow(raw, locale));

/** The month's payroll (all employees at once); the name search and the pages are done here. */
export async function getSalaries(
  locale: Locale,
  f: HrFilters,
): Promise<HrResult<SalaryRow> & { all?: SalaryRow[] }> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${HR_SECTION}/payroll`, payrollQuery(f));
  const rows = result.ok ? salaryRowsOf(result.data) : null;
  if (!rows) return { state: "error" };
  const search = f.search ? foldText(f.search) : "";
  const found = search ? rows.filter((row) => foldText(row.employee ?? "").includes(search)) : rows;
  return { state: "ok", ...pageOfAll(found, f.page), all: found };
}

/** The owner's employees for the dialogs' select (first 100); empty when it fails. */
export const getEmployeeOptions = cache(async (locale: Locale): Promise<EmployeeOption[]> => {
  const client = await businessClient(locale);
  if (!client) return [];
  const result = await getData(client, `${HR_SECTION}/employee/index`, `per_page=${EMPLOYEES_MAX}`);
  return result.ok ? employeeOptionsOf(result.data) : [];
});

/** The owner's chart of accounts as one list (the backend adds the default chart once). */
export const getAccountOptions = cache(async (locale: Locale): Promise<AccountOption[]> => {
  const client = await businessClient(locale);
  if (!client) return [];
  const result = await getData(client, ACCOUNTS, "");
  return result.ok ? accountOptionsOf(result.data) : [];
});

const TIMEOUT_MS = 8000;

/** DELETE a plan: ok, or the status (0: no answer). */
export async function removePlan(
  client: Client,
  id: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  try {
    // Swagger types this path with a parameter object; the id is in the path here.
    const { response } = await client.DELETE(
      `${HR_SECTION}/socialInsurance/${encodeURIComponent(id)}` as "/api/v1/business/deal/{id}",
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
