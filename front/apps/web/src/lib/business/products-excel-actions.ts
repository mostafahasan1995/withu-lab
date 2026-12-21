"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient } from "./data";
import { filtersOfProductsHref, productsHref } from "./products";
import { importProducts } from "./products-data";
import { excelProblem } from "./products-excel";
import type { ProductFailure } from "./products-actions";

/**
 * "استيراد EXCEL": the picked `.xlsx` is checked in the browser and again here, then POSTed to
 * `importProduct` as multipart `file`. On success the list comes back with the `imported` notice;
 * a refusal keeps the toolbar with its message.
 */

export type ProductImportState = {
  error?: ProductFailure | "type" | "size" | "required";
  message?: string;
  seq?: number;
};

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

export async function importProductsAction(
  prev: ProductImportState,
  form: FormData,
): Promise<ProductImportState> {
  const seq = (prev.seq ?? 0) + 1;
  const locale = localeOf(form.get("locale"));
  const entry = form.get("file");
  const file = entry instanceof File ? entry : null;
  const problem = excelProblem(file);
  if (problem || !file) return { error: problem ?? "required", seq };

  const client = await businessClient(locale);
  if (!client) return { error: "session", seq };
  const sent = await importProducts(client, file);
  if (!sent.ok) {
    const message =
      sent.body && typeof sent.body === "object" && "message" in sent.body
        ? String((sent.body as { message: unknown }).message)
        : undefined;
    const error: ProductImportState["error"] =
      sent.status === 401 ? "session" : sent.status === 0 ? "unavailable" : "backend";
    return { error, message, seq };
  }
  const filters = filtersOfProductsHref(form.get("back"));
  redirect(`/${locale}${productsHref({ ...filters, page: 1 }, { notice: "imported" })}`);
}
