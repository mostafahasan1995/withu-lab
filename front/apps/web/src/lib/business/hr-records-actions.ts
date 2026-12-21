"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient } from "./data";
import { filtersOfHrHref, hrHref, type HrKind, type HrNotice } from "./hr-records";
import { HR_SECTION, removePlan } from "./hr-records-data";
import {
  ATTENDANCE_FIELDS,
  BENEFIT_FIELDS,
  checkAttendance,
  checkBenefit,
  checkPlan,
  PLAN_FIELDS,
  type HrFieldError,
  type HrFormState,
  type HrValues,
} from "./hr-records-forms";
import { sendData, type Sent } from "./properties-data";
import { backendFailure } from "./properties-form";
import { isUuid } from "./query";

/**
 * Server actions of the HR record lists (they work without JavaScript). The backend only
 * touches the owner's own records and employees (400 otherwise):
 * - attendance: POST employeeAttendance
 * - benefit:    POST endOfService
 * - plan:       POST socialInsurance | PUT socialInsurance/:id; DELETE socialInsurance/:id
 * (bodies in ./hr-records-forms.ts). After a write the list comes back with the same filters
 * and a notice.
 */

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

type FormKind = Exclude<HrKind, "salaries">;
const kindOf = (value: string): FormKind | null =>
  value === "attendance" || value === "entitlements" || value === "insurance" ? value : null;

const next = (prev: HrFormState) => (prev.seq ?? 0) + 1;

const FORM_KEYS = [
  "employeeId",
  "date",
  "entry",
  "exit",
  "entryLat",
  "entryLng",
  "exitLat",
  "exitLng",
  "reason",
  "amount",
  "note",
  "name",
  "employeeShare",
  "companyShare",
  "deductionsAccount",
  "expensesAccount",
];

/** Back to the list the form was posted from, with a notice. */
function back(kind: HrKind, form: FormData, locale: Locale, notice?: HrNotice): never {
  const filters = filtersOfHrHref(kind, form.get("back"));
  redirect(`/${locale}${hrHref(kind, filters, notice ? { notice } : {})}`);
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

const CHECKS = {
  attendance: { check: checkAttendance, fields: ATTENDANCE_FIELDS, path: "employeeAttendance" },
  entitlements: { check: checkBenefit, fields: BENEFIT_FIELDS, path: "endOfService" },
  insurance: { check: checkPlan, fields: PLAN_FIELDS, path: "socialInsurance" },
} as const;

/**
 * The add / edit dialog of a list. Hidden fields: `kind`, `locale`, `back` (the list href) and
 * `id` (edit: the plan id).
 */
export async function saveHrAction(prev: HrFormState, form: FormData): Promise<HrFormState> {
  const locale = localeOf(form.get("locale"));
  const kind = kindOf(text(form, "kind"));
  const id = text(form, "id") || null;
  const values: HrValues = Object.fromEntries(
    FORM_KEYS.filter((key) => form.has(key)).map((key) => [key, text(form, key)]),
  );
  if (!kind) return { error: "invalid", values, seq: next(prev) };
  const { check, fields, path } = CHECKS[kind];
  const checked = check(values);
  if (!checked.ok) {
    return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq: next(prev) };
  }
  // Only plans are edited.
  if (id !== null && (kind !== "insurance" || !isUuid(id))) {
    return { error: "not_found", values, seq: next(prev) };
  }
  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq: next(prev) };
  const sent = id
    ? await sendData(client, "PUT", `${HR_SECTION}/${path}/${id}`, checked.body)
    : await sendData(client, "POST", `${HR_SECTION}/${path}`, checked.body);
  if (!sent.ok) return { ...failureOf(sent, fields), values, seq: next(prev) };
  back(kind, form, locale, id ? "updated" : "created");
}

/** The delete dialog's confirm button (`id`: the plan). */
export async function deleteHrAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const kind = kindOf(text(form, "kind"));
  if (kind !== "insurance") redirect(`/${locale}`);
  const id = text(form, "id");
  const client = await businessClient(locale);
  if (!client || !isUuid(id)) back(kind, form, locale, "delete_failed");
  const result = await removePlan(client, id);
  back(kind, form, locale, result.ok ? "deleted" : "delete_failed");
}
