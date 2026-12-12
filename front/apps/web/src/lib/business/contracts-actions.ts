"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { z } from "zod";
import { cleanContractHtml, isBlankContract } from "./contract-html";
import { contractsHref, filtersOfHref, noContractFilters, type ContractNotice } from "./contracts";
import { CONTRACTS, removeContract } from "./contracts-data";
import { businessClient } from "./data";
import { sendData } from "./properties-data";
import { backendFailure, type FieldError, type FormState } from "./properties-form";
import { isUuid } from "./query";

/**
 * Server actions of the contracts pages (they work without JavaScript):
 * - add:    POST /business/contract/add          `{ name, description, content, active: true }`
 * - edit:   POST /business/contract/update/:id   `{ name, description, content }`
 * - status: POST /business/contract/update/:id   `{ active }`   (the list's switch)
 * - delete: DELETE /business/contract/:id                       (the list's dialog)
 * The backend only touches the owner's own contracts (404 otherwise). The content is cleaned
 * (./contract-html.ts) before it is sent.
 */

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const next = (prev: FormState) => (prev.seq ?? 0) + 1;

/** Backend keys -> form fields (the same names). */
const FIELDS = { name: "name", description: "description", content: "content" };

const TEXT_MAX = 255;
const requiredText = z.string().trim().min(1, "required").max(TEXT_MAX, "too_long");
const schema = z.object({ name: requiredText, description: requiredText });

/** New contracts start active (the form has no status; the list's switch changes it). */
export async function saveContractAction(prev: FormState, form: FormData): Promise<FormState> {
  const locale = localeOf(form.get("locale"));
  const contractId = text(form, "contractId") || null;
  const content = cleanContractHtml(text(form, "content"));
  const values = { name: text(form, "name"), description: text(form, "description"), content };

  const parsed = schema.safeParse(values);
  const fieldErrors: Record<string, FieldError> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      fieldErrors[field] ??= { code: issue.message === "too_long" ? "too_long" : "required" };
    }
  }
  if (isBlankContract(content)) fieldErrors.content = { code: "required" };
  if (!parsed.success || fieldErrors.content) {
    return { error: "invalid", fieldErrors, values, seq: next(prev) };
  }

  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq: next(prev) };
  if (contractId !== null && !isUuid(contractId)) {
    return { error: "not_found", values, seq: next(prev) };
  }

  const body = { ...parsed.data, content };
  const sent = contractId
    ? await sendData(client, "POST", `${CONTRACTS}/update/${contractId}`, body)
    : await sendData(client, "POST", `${CONTRACTS}/add`, { ...body, active: true });
  if (!sent.ok) {
    return { ...backendFailure(sent.status, sent.body, FIELDS), values, seq: next(prev) };
  }
  redirect(
    `/${locale}${contractsHref(noContractFilters, { notice: contractId ? "updated" : "created" })}`,
  );
}

/** Back to the list the row form was posted from, with a notice. */
function back(form: FormData, locale: Locale, notice?: ContractNotice): never {
  const filters = filtersOfHref(form.get("back"));
  redirect(`/${locale}${contractsHref(filters, notice ? { notice } : {})}`);
}

/** The list's status switch: `active` is the new state ("1" or "0"). */
export async function toggleContractAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const id = text(form, "contractId");
  const active = text(form, "active");
  const client = await businessClient(locale);
  if (!client || !isUuid(id) || (active !== "1" && active !== "0")) {
    back(form, locale, "update_failed");
  }
  const sent = await sendData(client, "POST", `${CONTRACTS}/update/${id}`, {
    active: active === "1",
  });
  back(form, locale, sent.ok ? undefined : "update_failed");
}

/** The delete dialog's confirm button. */
export async function deleteContractAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const id = text(form, "contractId");
  const client = await businessClient(locale);
  if (!client || !isUuid(id)) back(form, locale, "delete_failed");
  const removed = await removeContract(client, id);
  back(form, locale, removed.ok ? "deleted" : "delete_failed");
}
