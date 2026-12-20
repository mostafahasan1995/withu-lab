"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient } from "./data";
import {
  checkHrForm,
  HR_BACKEND_FIELDS,
  HR_FORM_FIELDS,
  type HrFieldError,
  type HrFormState,
  type HrValues,
} from "./hr-adjustment-forms";
import {
  filtersOfHrAdjustHref,
  hrAdjustHref,
  hrAdjustPaths,
  isHrAdjustKind,
  type HrAdjustKind,
  type HrAdjustNotice,
} from "./hr-adjustments";
import { getEmployeeOptions, removeHrAdjustment } from "./hr-adjustments-data";
import { sendData, type Sent } from "./properties-data";
import { backendFailure } from "./properties-form";
import { isUuid } from "./query";

/**
 * Server actions of the bonuses, deductions and advances lists (they work without JavaScript).
 * The backend only touches the owner's own rows and employees (400 otherwise):
 * - save:   POST reward | discount | advance; PUT reward/:id | discount/:id | advance/:id
 *           (bodies in ./hr-adjustment-forms.ts)
 * - delete: DELETE reward/:id | discount/:id | advance/:id
 * After a write the list comes back with the same search, columns and page, and a notice.
 */

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const next = (prev: HrFormState) => (prev.seq ?? 0) + 1;

/** Back to the list the form was posted from, with a notice. */
function back(kind: HrAdjustKind, form: FormData, locale: Locale, notice?: HrAdjustNotice): never {
  const filters = filtersOfHrAdjustHref(kind, form.get("back"));
  redirect(`/${locale}${hrAdjustHref(kind, filters, notice ? { notice } : {})}`);
}

/** Only the backend's texts are kept as field errors. */
function failureOf(sent: Extract<Sent, { ok: false }>, fields: Record<string, string>) {
  const failure = backendFailure(sent.status, sent.body, fields);
  const fieldErrors: Record<string, HrFieldError> = {};
  for (const [field, error] of Object.entries(failure.fieldErrors ?? {})) {
    if ("text" in error) fieldErrors[field] = { text: error.text };
  }
  return { error: failure.error, message: failure.message, fieldErrors };
}

/**
 * The add / edit dialog of a list. Hidden fields: `kind`, `locale`, `back` (the list href) and
 * `id` (edit: the row id).
 */
export async function saveHrAdjustmentAction(
  prev: HrFormState,
  form: FormData,
): Promise<HrFormState> {
  const locale = localeOf(form.get("locale"));
  const rawKind = text(form, "kind");
  if (!isHrAdjustKind(rawKind)) return { error: "invalid", seq: next(prev) };
  const kind = rawKind;
  const id = text(form, "id") || null;
  const values: HrValues = Object.fromEntries(
    HR_FORM_FIELDS[kind].filter((key) => form.has(key)).map((key) => [key, text(form, key)]),
  );
  const checked = checkHrForm(kind, values);
  if (!checked.ok) {
    return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq: next(prev) };
  }
  if (id !== null && !isUuid(id)) return { error: "not_found", values, seq: next(prev) };
  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq: next(prev) };

  let body: Record<string, unknown> = checked.body;
  if (kind === "advances") {
    // The advance keeps the employee's name; it is the chosen employee's.
    const employee = (await getEmployeeOptions(locale)).find(
      (option) => option.id === values.employeeId,
    );
    if (!employee) {
      return {
        error: "invalid",
        fieldErrors: { employeeId: { code: "employee" } },
        values,
        seq: next(prev),
      };
    }
    body = { ...body, employee_name: employee.name };
  }
  const path = id ? `${hrAdjustPaths[kind]}/${id}` : hrAdjustPaths[kind];
  const sent = await sendData(client, id ? "PUT" : "POST", path, body);
  if (!sent.ok) return { ...failureOf(sent, HR_BACKEND_FIELDS[kind]), values, seq: next(prev) };
  back(kind, form, locale, id ? "updated" : "created");
}

/** The delete dialog's confirm button: `id` is the row. */
export async function deleteHrAdjustmentAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const kind = text(form, "kind");
  if (!isHrAdjustKind(kind)) redirect(`/${locale}`);
  const id = text(form, "id");
  const client = await businessClient(locale);
  if (!client || !isUuid(id)) back(kind, form, locale, "delete_failed");
  const result = await removeHrAdjustment(client, kind, id);
  back(kind, form, locale, result.ok ? "deleted" : "delete_failed");
}
