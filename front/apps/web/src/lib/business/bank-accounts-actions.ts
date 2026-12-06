"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import {
  BANK_BACKEND_FIELDS,
  BANK_FIELDS,
  bankListHref,
  checkBank,
  filtersOfBankHref,
  type BankField,
  type BankFieldError,
  type BankFormState,
  type BankNotice,
  type BankValues,
} from "./bank-accounts";
import { BANK_ACCOUNTS, removeBankAccount } from "./bank-accounts-data";
import { businessClient } from "./data";
import { sendData } from "./properties-data";
import { backendFailure } from "./properties-form";
import { isUuid } from "./query";

/**
 * Server actions of the bank accounts page (they work without JavaScript). The backend only
 * touches the owner's own accounts:
 * - save:   POST bankAccounts | PUT bankAccounts/:id (400 when it is not yours)
 * - delete: DELETE bankAccounts/:id (nothing happens when it is not yours)
 * After a write the list comes back with the same filters and a notice.
 */

const localeOf = (value: FormDataEntryValue | null | string): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const next = (prev: BankFormState) => (prev.seq ?? 0) + 1;

function back(form: FormData, locale: Locale, notice: BankNotice): never {
  const filters = filtersOfBankHref(form.get("back"));
  redirect(`/${locale}${bankListHref(filters, { notice })}`);
}

/** The add / edit dialog. Hidden fields: `locale`, `back` (the list href), `id` (edit). */
export async function saveBankAccountAction(
  prev: BankFormState,
  form: FormData,
): Promise<BankFormState> {
  const locale = localeOf(form.get("locale"));
  const id = text(form, "id") || null;
  const values: BankValues = Object.fromEntries(
    BANK_FIELDS.filter((key) => form.has(key)).map((key) => [key, text(form, key)]),
  );
  const editing = id !== null;
  if (editing && !isUuid(id)) return { error: "not_found", values, seq: next(prev) };
  const checked = checkBank(values);
  if (!checked.ok) {
    return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq: next(prev) };
  }
  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq: next(prev) };
  const sent = editing
    ? await sendData(client, "PUT", `${BANK_ACCOUNTS}/${id}`, checked.body)
    : await sendData(client, "POST", BANK_ACCOUNTS, checked.body);
  if (!sent.ok) {
    const failure = backendFailure(sent.status, sent.body, BANK_BACKEND_FIELDS);
    const fieldErrors: Partial<Record<BankField, BankFieldError>> = {};
    for (const [field, error] of Object.entries(failure.fieldErrors ?? {})) {
      if ("text" in error) fieldErrors[field as BankField] = { text: error.text };
    }
    const error = failure.error === "photos" ? "backend" : failure.error;
    return { error, message: failure.message, fieldErrors, values, seq: next(prev) };
  }
  back(form, locale, editing ? "updated" : "created");
}

/** The delete dialog's confirm button. */
export async function deleteBankAccountAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const id = text(form, "id");
  const client = await businessClient(locale);
  if (!client || !isUuid(id)) back(form, locale, "delete_failed");
  const result = await removeBankAccount(client, id);
  back(form, locale, result.ok ? "deleted" : "delete_failed");
}
