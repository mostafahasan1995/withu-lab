"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient } from "./data";
import {
  EMPLOYEE_BACKEND_FIELDS,
  employeeBody,
  employeesHref,
  filtersOfEmployeesHref,
  firstInvalidStep,
  parseEmployeeDraft,
  type EmployeeDraft,
  type EmployeeStep,
} from "./hr-employees";
import { EMPLOYEES, removeEmployee } from "./hr-employees-data";
import { isRow, str } from "./map";
import { sendData } from "./properties-data";
import { isUuid } from "./query";

/**
 * Server actions of the employees page. The backend only touches the owner's own employees
 * (400 otherwise):
 * - save:   POST employee/add | employee/update/:id   (body: employeeBody in ./hr-employees.ts)
 * - delete: DELETE employee/delete/:id/0               (400 while the employee manages others)
 */

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

export type SaveEmployeeResult =
  | { ok: true; href: string }
  | {
      ok: false;
      error: "invalid" | "backend" | "not_found" | "unavailable" | "rate_limited" | "session";
      /** Backend message (already in the request language). */
      message?: string;
      /** The step to show (the first one with an error). */
      step?: EmployeeStep;
      field?: keyof EmployeeDraft;
    };

/** A failed backend answer -> the dialog's error (and the step of the field when it is known). */
function failureOf(status: number, body: unknown): Extract<SaveEmployeeResult, { ok: false }> {
  if (status === 0) return { ok: false, error: "unavailable" };
  if (status === 401 || status === 403) return { ok: false, error: "session" };
  if (status === 404) return { ok: false, error: "not_found" };
  if (status === 429) return { ok: false, error: "rate_limited" };
  if (status === 400 || status === 422) {
    const message = isRow(body) ? str(body.message) : null;
    const errors = isRow(body) && isRow(body.errors) ? body.errors : null;
    const key = errors ? Object.keys(errors)[0]?.split(".")[0] : undefined;
    const target = key ? EMPLOYEE_BACKEND_FIELDS[key] : undefined;
    return {
      ok: false,
      error: "backend",
      ...(message ? { message } : {}),
      ...(target ? { step: target.step, field: target.field } : {}),
    };
  }
  return { ok: false, error: "unavailable" };
}

/**
 * "حفظ" of the six-step dialog. Form fields: `locale`, `back` (the list href), `id` (edit) and
 * `draft` (the dialog values as JSON). On success the list comes back with a notice.
 */
export async function saveEmployeeAction(form: FormData): Promise<SaveEmployeeResult> {
  const locale = localeOf(form.get("locale"));
  const id = text(form, "id") || null;
  const draft = parseEmployeeDraft(text(form, "draft"));
  if (!draft) return { ok: false, error: "invalid" };
  if (id !== null && !isUuid(id)) return { ok: false, error: "not_found" };
  const hasLogin = text(form, "hasLogin") === "1";
  const invalid = firstInvalidStep(draft, { hasLogin });
  if (invalid) return { ok: false, error: "invalid", step: invalid };

  const client = await businessClient(locale);
  if (!client) return { ok: false, error: "session" };
  const path = id ? `${EMPLOYEES}/update/${id}` : `${EMPLOYEES}/add`;
  const sent = await sendData(client, "POST", path, employeeBody(draft));
  if (!sent.ok) return failureOf(sent.status, sent.body);
  const filters = filtersOfEmployeesHref(form.get("back"));
  return {
    ok: true,
    href: employeesHref(id ? filters : { ...filters, page: 1 }, {
      notice: id ? "updated" : "created",
    }),
  };
}

/** The delete dialog's confirm button: `id` of the employee, `back` the list href. */
export async function deleteEmployeeAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const filters = filtersOfEmployeesHref(form.get("back"));
  const id = text(form, "id");
  const client = await businessClient(locale);
  if (!client || !isUuid(id)) {
    redirect(`/${locale}${employeesHref(filters, { notice: "delete_failed" })}`);
  }
  const result = await removeEmployee(client, id);
  // The one refusal of the backend for the owner's own employee: it manages other employees.
  const notice = result.ok ? "deleted" : result.status === 400 ? "delete_manager" : "delete_failed";
  redirect(`/${locale}${employeesHref(filters, { notice })}`);
}
