"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient } from "./data";
import { sendData } from "./properties-data";
import { backendFailure } from "./properties-form";
import {
  INVOICES_API,
  checkInvoiceDraft,
  filtersOfInvoicesHref,
  invoiceBody,
  invoicesHref,
  parseInvoiceDraft,
  type DraftErrors,
  type InvoiceDraft,
  type InvoiceKind,
} from "./purchases";
import { getTaxes, removeInvoice } from "./purchases-data";
import { isUuid } from "./query";

/**
 * Server actions of the purchases pages. The backend checks that the supplier, products and
 * accounts are the owner's (400 otherwise), adds (purchase) or removes (returned) the stock and
 * posts the journal entry:
 * - purchase: POST accountingInvoice/purchases  (the add page)
 * - returned: POST accountingInvoice/returned   (the returned list's dialog)
 * - edit:     PUT accountingInvoice/purchases/:id (the edit page, same body)
 * - delete:   DELETE accountingInvoice/purchases/:id (400 once a payment was made on it)
 * Bodies: invoiceBody in ./purchases.ts. On success the list comes back with a notice.
 */

export type InvoiceFormState = {
  error?: "invalid" | "backend" | "not_found" | "unavailable" | "rate_limited" | "session";
  /** Backend message (400 `{ message }`, already in the request language). */
  message?: string;
  errors?: DraftErrors;
  draft?: InvoiceDraft;
  seq?: number;
};

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * "حفظ" of the add page (`kind=purchases`) or the returned dialog (`kind=returned`). Fields:
 * `locale`, `kind`, `back` (the list href) and `draft` (the form values as JSON).
 */
export async function saveInvoiceAction(
  prev: InvoiceFormState,
  form: FormData,
): Promise<InvoiceFormState> {
  const seq = (prev.seq ?? 0) + 1;
  const locale = localeOf(form.get("locale"));
  const kind: InvoiceKind = text(form, "kind") === "returned" ? "returned" : "purchases";
  const draft = parseInvoiceDraft(text(form, "draft"));
  if (!draft) return { error: "invalid", seq };
  const errors = checkInvoiceDraft(draft, kind);
  if (Object.keys(errors).length) return { error: "invalid", errors, draft, seq };

  const client = await businessClient(locale);
  if (!client) return { error: "session", draft, seq };
  const taxes = await getTaxes(locale);
  const rates = new Map(taxes.map((tax) => [tax.id, tax.rate]));
  // Edit: purchase invoices only (PUT takes the same body).
  const id = kind === "purchases" ? text(form, "id") : "";
  if (id && !isUuid(id)) return { error: "not_found", draft, seq };
  const sent = id
    ? await sendData(
        client,
        "PUT",
        `${INVOICES_API}/purchases/${id}`,
        invoiceBody(draft, kind, rates),
      )
    : await sendData(client, "POST", `${INVOICES_API}/${kind}`, invoiceBody(draft, kind, rates));
  if (!sent.ok) {
    const failure = backendFailure(sent.status, sent.body, {});
    return {
      error: failure.error === "photos" ? "backend" : failure.error,
      message: failure.message,
      draft,
      seq,
    };
  }
  const filters = filtersOfInvoicesHref(kind, form.get("back"));
  redirect(
    `/${locale}${invoicesHref(kind, id ? filters : { ...filters, page: 1 }, { notice: id ? "updated" : "created" })}`,
  );
}

/**
 * The delete dialog's confirm button (`id`: the purchase invoice, `back`: the list href). The
 * backend refuses (400) once a payment was made on the invoice.
 */
export async function deleteInvoiceAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const filters = filtersOfInvoicesHref("purchases", form.get("back"));
  const id = text(form, "id");
  const client = await businessClient(locale);
  const result = client && isUuid(id) ? await removeInvoice(client, id) : null;
  const notice = result?.ok ? "deleted" : result?.status === 400 ? "delete_paid" : "delete_failed";
  redirect(`/${locale}${invoicesHref("purchases", filters, { notice })}`);
}
