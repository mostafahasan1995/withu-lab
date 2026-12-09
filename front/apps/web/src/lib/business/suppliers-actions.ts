"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient } from "./data";
import { sendData } from "./properties-data";
import { backendFailure } from "./properties-form";
import { isUuid } from "./query";
import {
  SUPPLIER_FIELDS,
  SUPPLIERS_API,
  checkSupplier,
  filtersOfSuppliersHref,
  supplierBody,
  suppliersHref,
  type SupplierErrors,
  type SupplierNotice,
  type SupplierValues,
} from "./suppliers";
import { removeSupplier } from "./suppliers-data";

/**
 * Server actions of the suppliers page (they work without JavaScript). The backend only touches
 * the owner's own suppliers:
 * - save:   POST supplier | PUT supplier/:id   (body: supplierBody in ./suppliers.ts; the edit
 *           dialog has no payment method, the supplier keeps its own)
 * - delete: DELETE supplier/:id, once per ticked row
 * After a write the list comes back with the same filters and a notice.
 */

export type SupplierFormState = {
  error?: "invalid" | "backend" | "not_found" | "unavailable" | "rate_limited" | "session";
  /** Backend message (400 `{ message }`, already in the request language). */
  message?: string;
  errors?: SupplierErrors;
  values?: SupplierValues;
  /** Changes on every answer, so the dialog is drawn again with the returned values. */
  seq?: number;
};

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

function back(form: FormData, locale: Locale, notice: SupplierNotice, firstPage = false): never {
  const filters = filtersOfSuppliersHref(form.get("back"));
  redirect(`/${locale}${suppliersHref(firstPage ? { ...filters, page: 1 } : filters, { notice })}`);
}

/** "حفظ" of the add / edit dialog. Hidden fields: `locale`, `back` (the list href), `id` (edit). */
export async function saveSupplierAction(
  prev: SupplierFormState,
  form: FormData,
): Promise<SupplierFormState> {
  const seq = (prev.seq ?? 0) + 1;
  const locale = localeOf(form.get("locale"));
  const id = text(form, "id") || null;
  const values = Object.fromEntries(
    SUPPLIER_FIELDS.map((field) => [field, text(form, field)]),
  ) as SupplierValues;
  const editing = id !== null;
  const errors = checkSupplier(values, editing);
  if (Object.keys(errors).length) return { error: "invalid", errors, values, seq };
  if (id !== null && !isUuid(id)) return { error: "not_found", values, seq };

  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq };
  const path = id ? `${SUPPLIERS_API}/${id}` : SUPPLIERS_API;
  const sent = await sendData(client, id ? "PUT" : "POST", path, supplierBody(values, editing));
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

/** The delete dialog's confirm button: `id` once per supplier, `back` the list href. */
export async function deleteSuppliersAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const ids = form.getAll("id").filter((id): id is string => typeof id === "string" && isUuid(id));
  const client = await businessClient(locale);
  if (!client || !ids.length) back(form, locale, "delete_failed");
  let failed = false;
  for (const id of ids) {
    const result = await removeSupplier(client, id);
    if (!result.ok) failed = true;
  }
  back(form, locale, failed ? "delete_failed" : "deleted");
}
