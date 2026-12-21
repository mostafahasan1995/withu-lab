"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import {
  checkCustodyForm,
  CUSTODY_BACKEND_FIELDS,
  parseCustodyForm,
  type CustodyFieldError,
  type CustodyFormState,
} from "./custody-form";
import { businessClient } from "./data";
import { ecHref, ecPaths, filtersOfEcHref } from "./entries-custody";
import { getEmployeeOptions } from "./hr-adjustments-data";
import { sendData } from "./properties-data";
import { backendFailure } from "./properties-form";

/**
 * Server action of the add custody dialog (works without JavaScript): POST ERP/Accounting/pledge
 * (body in ./custody-form.ts). The backend checks that the employee is the owner's (400
 * otherwise). After saving, the custody list comes back with the same search, columns and page,
 * and a notice.
 */

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const next = (prev: CustodyFormState) => (prev.seq ?? 0) + 1;

/** Hidden fields: `locale` and `back` (the list href). */
export async function saveCustodyAction(
  prev: CustodyFormState,
  form: FormData,
): Promise<CustodyFormState> {
  const locale = localeOf(form.get("locale"));
  const values = parseCustodyForm(form);
  const checked = checkCustodyForm(values);
  if (!checked.ok) {
    return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq: next(prev) };
  }
  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq: next(prev) };

  let body = checked.body;
  if (values.isHr) {
    // The custody keeps the employee's name and job title: the chosen employee's.
    const employee = (await getEmployeeOptions(locale)).find(
      (option) => option.id === body.employee_id,
    );
    if (!employee) {
      return {
        error: "invalid",
        fieldErrors: { employeeId: { code: "employee" } },
        values,
        seq: next(prev),
      };
    }
    body = {
      ...body,
      employee_name: employee.name,
      ...(employee.jobTitle ? { job_title: employee.jobTitle } : {}),
    };
  }

  const sent = await sendData(client, "POST", ecPaths.custody, body);
  if (!sent.ok) {
    const failure = backendFailure(sent.status, sent.body, CUSTODY_BACKEND_FIELDS);
    const fieldErrors: Record<string, CustodyFieldError> = {};
    for (const [field, error] of Object.entries(failure.fieldErrors ?? {})) {
      if ("text" in error) fieldErrors[field] = { text: error.text };
    }
    return {
      error: failure.error,
      message: failure.message,
      fieldErrors,
      values,
      seq: next(prev),
    };
  }
  const filters = filtersOfEcHref("custody", form.get("back"));
  redirect(`/${locale}${ecHref("custody", filters, { notice: "created" })}`);
}
