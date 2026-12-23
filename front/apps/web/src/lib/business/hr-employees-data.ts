import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import {
  employeesPageOf,
  employeesQuery,
  employeeTypesOf,
  insurancePlansOf,
  permissionTreeOf,
  toEmployeeRow,
  type EmployeeFilters,
  type EmployeeLookups,
  type EmployeeRow,
  type EmployeesResult,
} from "./hr-employees";

/**
 * The owner's employees, read with the signed-in owner's token (routes in ./hr-employees.ts).
 * Writes are the server actions in ./hr-employees-actions.ts.
 */

export const HR_SECTION = "/api/v1/business/humanResourcesSection";
export const EMPLOYEES = `${HR_SECTION}/employee`;

/** Most rows the backend returns per page: the manager select lists up to 100 employees. */
const MAX_PER_PAGE = 100;
const TIMEOUT_MS = 8000;

export async function getEmployees(locale: Locale, f: EmployeeFilters): Promise<EmployeesResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${EMPLOYEES}/index`, employeesQuery(f));
  const page = result.ok ? employeesPageOf(result.data) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

export type EmployeeResult =
  { state: "ok"; row: EmployeeRow } | { state: "not_found" } | { state: "error" };

/** One of the owner's employees (`show/:id`; 400 when it is not the owner's or is gone). */
export const getEmployee = cache(async (locale: Locale, id: string): Promise<EmployeeResult> => {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${EMPLOYEES}/show/${encodeURIComponent(id)}`, "");
  if (!result.ok)
    return { state: result.status === 400 || result.status === 404 ? "not_found" : "error" };
  const row = toEmployeeRow(result.data);
  return row ? { state: "ok", row } : { state: "not_found" };
});

/**
 * Types, the owner's employees (managers), the permission tree and the social insurance plans;
 * null when one fails.
 */
export const getEmployeeLookups = cache(async (locale: Locale): Promise<EmployeeLookups | null> => {
  const client = await businessClient(locale);
  if (!client) return null;
  const [types, managers, permissions, plans] = await Promise.all([
    getData(client, `${HR_SECTION}/employeeType/index`, `per_page=${MAX_PER_PAGE}`),
    getData(client, `${EMPLOYEES}/index`, `per_page=${MAX_PER_PAGE}`),
    getData(client, `${HR_SECTION}/permission/index`, ""),
    getData(client, `${HR_SECTION}/socialInsurance`, `per_page=${MAX_PER_PAGE}`),
  ]);
  if (!types.ok || !managers.ok || !permissions.ok || !plans.ok) return null;
  return {
    types: employeeTypesOf(types.data),
    managers: (employeesPageOf(managers.data)?.rows ?? []).map((row) => ({
      id: row.id,
      name: row.name || (row.number ? `#${row.number}` : row.id),
    })),
    permissions: permissionTreeOf(permissions.data),
    plans: insurancePlansOf(plans.data),
  };
});

/** DELETE `employee/delete/:id/0`: ok, or the status (0: no answer). */
export async function removeEmployee(
  client: Client,
  id: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  try {
    // Swagger types the path with its parameters; the id is in the path here.
    const { response } = await client.DELETE(
      `${EMPLOYEES}/delete/${encodeURIComponent(id)}/0` as "/api/v1/business/deal/{id}",
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
