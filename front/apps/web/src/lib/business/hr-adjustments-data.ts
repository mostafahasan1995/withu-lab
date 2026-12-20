import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import {
  employeeOptionsOf,
  toAdvanceRow,
  toBonusRow,
  toDeductionRow,
  type AdvanceRow,
  type BonusRow,
  type DeductionRow,
  type EmployeeOption,
} from "./hr-adjustment-rows";
import {
  HR_EMPLOYEES_PATH,
  hrAdjustListQuery,
  hrAdjustPaths,
  type HrAdjustFilters,
  type HrAdjustKind,
  type HrAdjustResult,
} from "./hr-adjustments";
import { promoPageOf } from "./promos";

/**
 * The bonuses, deductions and advances lists and the owner's employees, read with the
 * signed-in owner's token (routes in ./hr-adjustments.ts). Writes are the server actions in
 * ./hr-adjustments-actions.ts.
 */

/** Most employees the dialogs offer (the backend's largest page). */
const EMPLOYEES_MAX = 100;
const TIMEOUT_MS = 8000;

async function list<Row>(
  locale: Locale,
  kind: HrAdjustKind,
  f: HrAdjustFilters,
  toRow: (raw: unknown) => Row | null,
): Promise<HrAdjustResult<Row>> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, hrAdjustPaths[kind], hrAdjustListQuery(f));
  const page = result.ok ? promoPageOf(result.data, toRow) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

export const getBonuses = (locale: Locale, f: HrAdjustFilters): Promise<HrAdjustResult<BonusRow>> =>
  list(locale, "bonuses", f, toBonusRow);

export const getDeductions = (
  locale: Locale,
  f: HrAdjustFilters,
): Promise<HrAdjustResult<DeductionRow>> => list(locale, "deductions", f, toDeductionRow);

export const getAdvances = (
  locale: Locale,
  f: HrAdjustFilters,
): Promise<HrAdjustResult<AdvanceRow>> => list(locale, "advances", f, toAdvanceRow);

/** The owner's employees for the dialogs (first 100, oldest first); empty when it fails. */
export const getEmployeeOptions = cache(async (locale: Locale): Promise<EmployeeOption[]> => {
  const client = await businessClient(locale);
  if (!client) return [];
  const result = await getData(client, HR_EMPLOYEES_PATH, `per_page=${EMPLOYEES_MAX}`);
  return result.ok ? employeeOptionsOf(result.data) : [];
});

/** DELETE one row of a list: ok, or the status (0: no answer). */
export async function removeHrAdjustment(
  client: Client,
  kind: HrAdjustKind,
  id: string,
): Promise<{ ok: true } | { ok: false; status: number }> {
  try {
    // Swagger has no `advance/{id}` yet; the id is in the path here.
    const { response } = await client.DELETE(
      `${hrAdjustPaths[kind]}/${encodeURIComponent(id)}` as "/api/v1/business/humanResourcesSection/reward/{id}",
      { params: { path: { id } }, signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
