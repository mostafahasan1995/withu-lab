"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { getCustomer } from "./customers-data";
import { businessClient, getData, today } from "./data";
import {
  checkInvoice,
  checkPay,
  couponOf,
  filtersOfInvoiceHref,
  invoiceBackendFields,
  invoiceListHref,
  invoiceValuesOf,
  PAY_BACKEND_FIELDS,
  PAY_FIELDS,
  type InvoiceCoupon,
  type InvoiceFieldError,
  type InvoiceFormState,
  type PayField,
  type PayFormState,
  type PayValues,
} from "./e-invoices";
import { E_INVOICES, getInvoiceChoices, getPayDetails } from "./e-invoices-data";
import { sendData } from "./properties-data";
import { backendFailure } from "./properties-form";
import { isUuid } from "./query";

/**
 * Server actions of the e-invoice pages:
 * - create: POST electronicInvoices (the customer must be one of the owner's)
 * - pay:    PUT electronicInvoices/pay/:id (the invoice and the account must be the owner's)
 * After a write the list comes back with a notice.
 */

const localeOf = (value: FormDataEntryValue | null | string): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

type Failure = ReturnType<typeof backendFailure>;
const errorOf = (failure: Failure) => (failure.error === "photos" ? "backend" : failure.error);

function textErrors(failure: Failure): Record<string, InvoiceFieldError> {
  const out: Record<string, InvoiceFieldError> = {};
  for (const [field, error] of Object.entries(failure.fieldErrors ?? {})) {
    if ("text" in error) out[field] = { text: error.text };
  }
  return out;
}

/** "انشاء فاتورة": checks, then creates the invoice; back to the list with a notice. */
export async function createInvoiceAction(
  prev: InvoiceFormState,
  form: FormData,
): Promise<InvoiceFormState> {
  const locale = localeOf(form.get("locale"));
  const seq = (prev.seq ?? 0) + 1;
  const values = invoiceValuesOf(form.entries());
  const choices = await getInvoiceChoices(locale);
  if (choices.state !== "ok") return { error: "unavailable", values, seq };
  const checked = checkInvoice(values, choices.customers, today());
  if (!checked.ok) return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq };
  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq };
  const sent = await sendData(client, "POST", E_INVOICES, checked.body);
  if (!sent.ok) {
    const failure = backendFailure(
      sent.status,
      sent.body,
      invoiceBackendFields(values.lines.length),
    );
    return {
      error: errorOf(failure),
      message: failure.message,
      fieldErrors: textErrors(failure),
      values,
      seq,
    };
  }
  redirect(
    `/${locale}${invoiceListHref(filtersOfInvoiceHref(form.get("back")), { notice: "created" })}`,
  );
}

/** "تسجيل دفعة": records a payment on an invoice; back to the list with a notice. */
export async function payInvoiceAction(prev: PayFormState, form: FormData): Promise<PayFormState> {
  const locale = localeOf(form.get("locale"));
  const seq = (prev.seq ?? 0) + 1;
  const id = text(form, "id");
  const values: PayValues = Object.fromEntries(
    PAY_FIELDS.filter((key) => form.has(key)).map((key) => [key, text(form, key)]),
  );
  if (!isUuid(id)) return { error: "not_found", values, seq };
  const details = await getPayDetails(locale, id);
  if (details.state !== "ok") {
    return { error: details.state === "not_found" ? "not_found" : "unavailable", values, seq };
  }
  const checked = checkPay(values, details.details.balance);
  if (!checked.ok) return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq };
  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq };
  const sent = await sendData(client, "PUT", `${E_INVOICES}/pay/${id}`, checked.body);
  if (!sent.ok) {
    const failure = backendFailure(sent.status, sent.body, PAY_BACKEND_FIELDS);
    return {
      error: errorOf(failure),
      message: failure.message,
      fieldErrors: textErrors(failure) as Partial<Record<PayField, InvoiceFieldError>>,
      values,
      seq,
    };
  }
  redirect(
    `/${locale}${invoiceListHref(filtersOfInvoiceHref(form.get("back")), { notice: "paid" })}`,
  );
}

/** The client card's email: from the customer's WithU account (null when it has none). */
export async function customerEmailAction(
  locale: string,
  accountId: string,
): Promise<string | null> {
  if (!isUuid(accountId)) return null;
  const result = await getCustomer(localeOf(locale), accountId);
  return result.state === "ok" ? result.customer.email : null;
}

export type CouponCheck = { state: "ok"; coupon: InvoiceCoupon } | { state: "invalid" | "error" };

/**
 * The coupon field: is this one of the owner's coupons that can be used now (the booking rules:
 * active, in its period, uses left)? Its discount then shows in the summary.
 */
export async function checkCouponAction(locale: string, code: string): Promise<CouponCheck> {
  const text = code.trim();
  if (!text || text.length > 100) return { state: "invalid" };
  const client = await businessClient(localeOf(locale));
  if (!client) return { state: "error" };
  const result = await getData(client, `${E_INVOICES}/coupon/${encodeURIComponent(text)}`, "");
  if (!result.ok) return { state: result.status === 400 ? "invalid" : "error" };
  const coupon = couponOf(result.data);
  return coupon ? { state: "ok", coupon } : { state: "error" };
}
