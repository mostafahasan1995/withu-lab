"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import {
  COST_CENTER_FIELDS,
  COST_CENTERS_API,
  checkCostCenter,
  costCenterBody,
  costCentersHref,
  filtersOfCostCentersHref,
  type CostCenterErrors,
  type CostCenterNotice,
  type CostCenterValues,
} from "./cost-centers";
import { removeCostCenter } from "./cost-centers-data";
import { businessClient } from "./data";
import { sendData } from "./properties-data";
import { backendFailure } from "./properties-form";
import { isUuid } from "./query";

/**
 * Server actions of the cost centers page (they work without JavaScript). The backend only touches
 * the owner's own centers:
 * - save:   POST cost-center | PUT cost-center/:id   (body: costCenterBody in ./cost-centers.ts)
 * - delete: DELETE cost-center/:id, once per ticked row
 * After a write the list comes back with the same filters and a notice. A duplicate code is a 422;
 * its backend message is shown in the dialog's failure box.
 */

export type CostCenterFormState = {
  error?: "invalid" | "backend" | "not_found" | "unavailable" | "rate_limited" | "session";
  /** Backend message (422 `{ message }` / `{ errors }`, already in the request language). */
  message?: string;
  errors?: CostCenterErrors;
  values?: CostCenterValues;
  /** Changes on every answer, so the dialog is drawn again with the returned values. */
  seq?: number;
};

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

function back(form: FormData, locale: Locale, notice: CostCenterNotice, firstPage = false): never {
  const filters = filtersOfCostCentersHref(form.get("back"));
  redirect(
    `/${locale}${costCentersHref(firstPage ? { ...filters, page: 1 } : filters, { notice })}`,
  );
}

/** "حفظ" of the add / edit dialog. Hidden fields: `locale`, `back` (the list href), `id` (edit). */
export async function saveCostCenterAction(
  prev: CostCenterFormState,
  form: FormData,
): Promise<CostCenterFormState> {
  const seq = (prev.seq ?? 0) + 1;
  const locale = localeOf(form.get("locale"));
  const id = text(form, "id") || null;
  const values = Object.fromEntries(
    COST_CENTER_FIELDS.map((field) => [field, text(form, field)]),
  ) as CostCenterValues;
  const errors = checkCostCenter(values);
  if (Object.keys(errors).length) return { error: "invalid", errors, values, seq };
  if (id !== null && !isUuid(id)) return { error: "not_found", values, seq };

  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq };
  const path = id ? `${COST_CENTERS_API}/${id}` : COST_CENTERS_API;
  const sent = await sendData(client, id ? "PUT" : "POST", path, costCenterBody(values));
  if (!sent.ok) {
    const failure = backendFailure(sent.status, sent.body, {});
    return {
      error: failure.error === "photos" ? "backend" : failure.error,
      message: failure.message,
      values,
      seq,
    };
  }
  back(form, locale, id ? "updated" : "created", !id);
}

/** The delete dialog's confirm button: `id` once per center, `back` the list href. */
export async function deleteCostCentersAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const ids = form.getAll("id").filter((id): id is string => typeof id === "string" && isUuid(id));
  const client = await businessClient(locale);
  if (!client || !ids.length) back(form, locale, "delete_failed");
  let failed = false;
  for (const id of ids) {
    const result = await removeCostCenter(client, id);
    if (!result.ok) failed = true;
  }
  back(form, locale, failed ? "delete_failed" : "deleted");
}
