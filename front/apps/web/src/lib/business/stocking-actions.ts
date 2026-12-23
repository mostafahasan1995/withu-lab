"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient } from "./data";
import { backendFailure } from "./properties-form";
import { isUuid } from "./query";
import { approveStocking, createStocking, removeStocking } from "./stocking-data";
import { filtersOfStockingsHref, stockingsHref } from "./stocking";

/**
 * Server actions of the stock-count pages. The backend prices the lines, adjusts the stock and
 * posts the journal (at once for "حفظ", on "اعتماد" for a draft):
 * - create:  POST stocking (multipart: the image and products[i][...])
 * - approve: PATCH stocking/:id/approve
 * - delete:  DELETE stocking/:id
 * On success the list comes back with a notice.
 */

export type StockingFormState = {
  error?: "invalid" | "backend" | "not_found" | "unavailable" | "rate_limited" | "session";
  /** Backend message (400 `{ message }`, already in the request language). */
  message?: string;
  seq?: number;
};

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const isTruthy = (value: string) => ["1", "true", "on"].includes(value);

/** "حفظ" / "حفظ كمسودة" of the create form: fields `locale`, `back`, `is_draft` and the count body. */
export async function saveStockingAction(
  prev: StockingFormState,
  form: FormData,
): Promise<StockingFormState> {
  const seq = (prev.seq ?? 0) + 1;
  const locale = localeOf(form.get("locale"));
  const back = form.get("back");
  const draft = isTruthy(text(form, "is_draft"));
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "invalid", message: undefined, seq };
  }

  const client = await businessClient(locale);
  if (!client) return { error: "session", seq };
  // The backend whitelists its own fields, so the form's `locale`/`back` are ignored.
  form.delete("locale");
  form.delete("back");
  const sent = await createStocking(client, form);
  if (!sent.ok) {
    const failure = backendFailure(sent.status, sent.body, {});
    return {
      error: failure.error === "photos" ? "backend" : failure.error,
      message: failure.message,
      seq,
    };
  }
  const filters = filtersOfStockingsHref(back);
  redirect(
    `/${locale}${stockingsHref({ ...filters, page: 1 }, { notice: draft ? "draft" : "created" })}`,
  );
}

/** "اعتماد" on a draft's detail page (`id`, `locale`, `back`). */
export async function approveStockingAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const filters = filtersOfStockingsHref(form.get("back"));
  const id = text(form, "id");
  const client = await businessClient(locale);
  const result = client && isUuid(id) ? await approveStocking(client, id) : null;
  const notice = result?.ok ? "approved" : "approve_failed";
  redirect(`/${locale}${stockingsHref(filters, { notice })}`);
}

/** The delete dialog's confirm button (`id`, `back`). */
export async function deleteStockingAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const filters = filtersOfStockingsHref(form.get("back"));
  const id = text(form, "id");
  const client = await businessClient(locale);
  const result = client && isUuid(id) ? await removeStocking(client, id) : null;
  const notice = result?.ok ? "deleted" : "delete_failed";
  redirect(`/${locale}${stockingsHref(filters, { notice })}`);
}
