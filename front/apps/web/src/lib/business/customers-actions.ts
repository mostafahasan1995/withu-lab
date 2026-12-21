"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import {
  checkCustomer,
  CUSTOMER_BACKEND_FIELDS,
  CUSTOMER_FIELDS,
  customersListHref,
  filtersOfCustomersHref,
  normalizeCustomerPhone,
  valuesOfAccount,
  type CustomerField,
  type CustomerFieldError,
  type CustomerFormState,
  type CustomerNotice,
  type CustomerValues,
  type PhoneCheck,
} from "./customers";
import { CUSTOMERS, removeCustomer } from "./customers-data";
import { businessClient, getData } from "./data";
import { isRow, str } from "./map";
import { sendData } from "./properties-data";
import { backendFailure } from "./properties-form";
import { isUuid } from "./query";

/**
 * Server actions of the customer list (they work without JavaScript). The backend only touches
 * the owner's own customers (400 "customer not in your customers" otherwise):
 * - save:   POST CustomerList/add | PUT CustomerList/updateCustomerInfo/:user_ordinary_id
 * - delete: DELETE CustomerList/:user_ordinary_id
 * - check:  GET CustomerList/search?type=1&phone= (already listed) then search?phone= (an
 *           active WithU tenant account whose details can fill the dialog)
 * After a write the list comes back with the same filters and a notice.
 */

const localeOf = (value: FormDataEntryValue | null | string): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const next = (prev: CustomerFormState) => (prev.seq ?? 0) + 1;

function back(form: FormData, locale: Locale, notice: CustomerNotice): never {
  const filters = filtersOfCustomersHref(form.get("back"));
  redirect(`/${locale}${customersListHref(filters, { notice })}`);
}

/** The add / edit dialog. Hidden fields: `locale`, `back` (the list href), `id` (edit). */
export async function saveCustomerAction(
  prev: CustomerFormState,
  form: FormData,
): Promise<CustomerFormState> {
  const locale = localeOf(form.get("locale"));
  const id = text(form, "id") || null;
  const values: CustomerValues = Object.fromEntries(
    CUSTOMER_FIELDS.filter((key) => form.has(key)).map((key) => [key, text(form, key)]),
  );
  if (!form.has("hasTax")) values.hasTax = "0";
  const editing = id !== null;
  if (editing && !isUuid(id)) return { error: "not_found", values, seq: next(prev) };
  const checked = checkCustomer(values, editing);
  if (!checked.ok) {
    return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq: next(prev) };
  }
  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq: next(prev) };
  const sent = editing
    ? await sendData(client, "PUT", `${CUSTOMERS}/updateCustomerInfo/${id}`, checked.body)
    : await sendData(client, "POST", `${CUSTOMERS}/add`, checked.body);
  if (!sent.ok) {
    const failure = backendFailure(sent.status, sent.body, CUSTOMER_BACKEND_FIELDS);
    const fieldErrors: Partial<Record<CustomerField, CustomerFieldError>> = {};
    for (const [field, error] of Object.entries(failure.fieldErrors ?? {})) {
      if ("text" in error) fieldErrors[field as CustomerField] = { text: error.text };
    }
    // `photos` is a property-form state; the customer form never gets it.
    const error = failure.error === "photos" ? "backend" : failure.error;
    return { error, message: failure.message, fieldErrors, values, seq: next(prev) };
  }
  back(form, locale, editing ? "updated" : "created");
}

/** The delete dialog's confirm button (`id`: the tenant account id). */
export async function deleteCustomerAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const id = text(form, "id");
  const client = await businessClient(locale);
  if (!client || !isUuid(id)) back(form, locale, "delete_failed");
  const result = await removeCustomer(client, id);
  back(form, locale, result.ok ? "deleted" : "delete_failed");
}

/** The "تحقق" button: is the phone already a customer, a WithU account, or new? */
export async function checkCustomerPhoneAction(locale: string, phone: string): Promise<PhoneCheck> {
  const normalized = normalizeCustomerPhone(phone);
  if (!normalized) return { state: "invalid" };
  const client = await businessClient(localeOf(locale));
  if (!client) return { state: "error" };
  const query = new URLSearchParams({ phone: normalized });
  const listed = await getData(client, `${CUSTOMERS}/search`, `type=1&${query}`);
  if (!listed.ok || !Array.isArray(listed.data)) return { state: "error" };
  const own = listed.data.find(isRow);
  if (own) return { state: "listed", accountId: str(own.user_ordinary_id) };
  const accounts = await getData(client, `${CUSTOMERS}/search`, query.toString());
  if (!accounts.ok || !Array.isArray(accounts.data)) return { state: "error" };
  const account = accounts.data.find(isRow);
  return account ? { state: "account", values: valuesOfAccount(account) } : { state: "new" };
}
