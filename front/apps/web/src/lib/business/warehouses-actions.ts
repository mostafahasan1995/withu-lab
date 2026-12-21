"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient } from "./data";
import { sendData } from "./properties-data";
import { backendFailure } from "./properties-form";
import { isUuid } from "./query";
import {
  checkWarehouse,
  filtersOfWarehousesHref,
  WAREHOUSE_BACKEND_FIELDS,
  WAREHOUSE_FIELDS,
  warehousesListHref,
  type WarehouseField,
  type WarehouseFieldError,
  type WarehouseFormState,
  type WarehouseNotice,
  type WarehouseValues,
} from "./warehouses";
import { removeWarehouse, WAREHOUSES } from "./warehouses-data";

/**
 * Server actions of the warehouses list (they work without JavaScript). The backend only
 * touches the owner's own warehouses (400 "does not belong" otherwise):
 * - save:   POST wareHouse | PUT wareHouse/:id (body built by checkWarehouse)
 * - delete: DELETE wareHouse/:id
 * After a write the list comes back with the same filters and a notice.
 */

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const next = (prev: WarehouseFormState) => (prev.seq ?? 0) + 1;

function back(form: FormData, locale: Locale, notice: WarehouseNotice): never {
  const filters = filtersOfWarehousesHref(form.get("back"));
  redirect(`/${locale}${warehousesListHref(filters, { notice })}`);
}

/** The add / edit dialog. Hidden fields: `locale`, `back` (the list href), `id` (edit). */
export async function saveWarehouseAction(
  prev: WarehouseFormState,
  form: FormData,
): Promise<WarehouseFormState> {
  const locale = localeOf(form.get("locale"));
  const id = text(form, "id") || null;
  const values: WarehouseValues = Object.fromEntries(
    WAREHOUSE_FIELDS.filter((key) => form.has(key)).map((key) => [key, text(form, key)]),
  );
  const editing = id !== null;
  if (editing && !isUuid(id)) return { error: "not_found", values, seq: next(prev) };
  const checked = checkWarehouse(values);
  if (!checked.ok) {
    return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq: next(prev) };
  }
  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq: next(prev) };
  const sent = editing
    ? await sendData(client, "PUT", `${WAREHOUSES}/${id}`, checked.body)
    : await sendData(client, "POST", WAREHOUSES, checked.body);
  if (!sent.ok) {
    const failure = backendFailure(sent.status, sent.body, WAREHOUSE_BACKEND_FIELDS);
    const fieldErrors: Partial<Record<WarehouseField, WarehouseFieldError>> = {};
    for (const [field, error] of Object.entries(failure.fieldErrors ?? {})) {
      if ("text" in error) fieldErrors[field as WarehouseField] = { text: error.text };
    }
    // `photos` is a property-form state; this form never gets it.
    const error = failure.error === "photos" ? "backend" : failure.error;
    return { error, message: failure.message, fieldErrors, values, seq: next(prev) };
  }
  back(form, locale, editing ? "updated" : "created");
}

/** The delete dialog's confirm button (`id`: the warehouse id). */
export async function deleteWarehouseAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const id = text(form, "id");
  const client = await businessClient(locale);
  if (!client || !isUuid(id)) back(form, locale, "delete_failed");
  const result = await removeWarehouse(client, id);
  back(form, locale, result.ok ? "deleted" : "delete_failed");
}
