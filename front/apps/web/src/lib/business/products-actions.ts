"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient } from "./data";
import {
  PRODUCTS_API,
  PRODUCT_BACKEND_FIELDS,
  checkProduct,
  filtersOfProductsHref,
  isProductId,
  productBody,
  productValuesFrom,
  productsHref,
  type ProductErrors,
  type ProductField,
  type ProductNotice,
  type ProductValues,
} from "./products";
import { removeProduct } from "./products-data";
import { sendData } from "./properties-data";
import { backendFailure } from "./properties-form";

/**
 * Server actions of the products list (they work without JavaScript). The backend only touches
 * the owner's own products:
 * - save:   POST product | PUT product/:id (JSON)
 * - delete: DELETE product/:id; a refusal keeps the dialog open with the backend's message
 * After a write the list comes back with the same filters and a notice.
 */

export type ProductFailure =
  "invalid" | "backend" | "not_found" | "unavailable" | "rate_limited" | "session";

export type ProductFormState = {
  error?: ProductFailure;
  /** Backend message (400 `{ message }`, already in the request language). */
  message?: string;
  errors?: ProductErrors;
  /** Backend texts next to their fields (already in the request language). */
  fieldTexts?: Partial<Record<ProductField, string>>;
  values?: ProductValues;
  /** Changes on every answer, so the dialog is drawn again with the returned values. */
  seq?: number;
};

export type ProductDeleteState = { error?: ProductFailure; message?: string; seq?: number };

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

function back(form: FormData, locale: Locale, notice: ProductNotice, firstPage = false): never {
  const filters = filtersOfProductsHref(form.get("back"));
  redirect(`/${locale}${productsHref(firstPage ? { ...filters, page: 1 } : filters, { notice })}`);
}

function failureOf(status: number, body: unknown) {
  const failure = backendFailure(status, body, PRODUCT_BACKEND_FIELDS);
  const fieldTexts: Partial<Record<ProductField, string>> = {};
  for (const [field, error] of Object.entries(failure.fieldErrors ?? {})) {
    if ("text" in error) fieldTexts[field as ProductField] = error.text;
  }
  return {
    error: (failure.error === "photos" ? "backend" : failure.error) as ProductFailure,
    message: failure.message,
    ...(Object.keys(fieldTexts).length ? { fieldTexts } : {}),
  };
}

/**
 * "حفظ" of the add / edit dialog. Hidden fields: `locale`, `back` (the list href), and on an
 * edit `id` and `productType` (kept as it is).
 */
export async function saveProductAction(
  prev: ProductFormState,
  form: FormData,
): Promise<ProductFormState> {
  const seq = (prev.seq ?? 0) + 1;
  const locale = localeOf(form.get("locale"));
  const id = text(form, "id") || null;
  const values = productValuesFrom(form);
  const errors = checkProduct(values);
  if (Object.keys(errors).length) return { error: "invalid", errors, values, seq };
  if (id !== null && !isProductId(id)) return { error: "not_found", values, seq };

  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq };
  const productType = id ? text(form, "productType") || "product" : "product";
  const sent = await sendData(
    client,
    id ? "PUT" : "POST",
    id ? `${PRODUCTS_API}/${id}` : PRODUCTS_API,
    productBody(values, productType === "combined" ? "combined" : "product"),
  );
  if (!sent.ok) return { ...failureOf(sent.status, sent.body), values, seq };
  back(form, locale, id ? "updated" : "created", !id);
}

/** The delete dialog's confirm button: `id`, `locale`, `back` (the list href). */
export async function deleteProductAction(
  prev: ProductDeleteState,
  form: FormData,
): Promise<ProductDeleteState> {
  const seq = (prev.seq ?? 0) + 1;
  const id = text(form, "id");
  if (!isProductId(id)) return { error: "not_found", seq };
  const locale = localeOf(form.get("locale"));
  const client = await businessClient(locale);
  if (!client) return { error: "session", seq };
  const result = await removeProduct(client, id);
  if (!result.ok) return { ...failureOf(result.status, result.body), seq };
  back(form, locale, "deleted");
}
