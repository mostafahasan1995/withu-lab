"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient } from "./data";
import {
  LOOKUP_API,
  LOOKUP_FIELDS,
  brandBody,
  brandImageProblem,
  checkLookup,
  filtersOfLookupHref,
  isLookupKind,
  lookupBody,
  lookupHref,
  type BrandImageProblem,
  type LookupErrors,
  type LookupKind,
  type LookupNotice,
  type LookupValues,
} from "./product-settings";
import { removeLookup, sendBrand } from "./product-settings-data";
import { sendData } from "./properties-data";
import { backendFailure } from "./properties-form";
import { isUuid } from "./query";

/**
 * Server actions of the product settings lists (they work without JavaScript). The backend only
 * touches the owner's own rows:
 * - save:   POST … | PUT …/:id (units and categories as JSON, brands as multipart with the image)
 * - delete: DELETE …/:id; a refusal keeps the dialog open with the backend's message
 * After a write the list comes back with the same filters and a notice.
 */

export type LookupFailure =
  "invalid" | "backend" | "not_found" | "unavailable" | "rate_limited" | "session";

export type LookupFormState = {
  error?: LookupFailure;
  /** Backend message (400 `{ message }`, already in the request language). */
  message?: string;
  errors?: LookupErrors;
  /** The brand image's problem (type or size). */
  image?: BrandImageProblem;
  values?: LookupValues;
  /** Changes on every answer, so the dialog is drawn again with the returned values. */
  seq?: number;
};

export type LookupDeleteState = { error?: LookupFailure; message?: string; seq?: number };

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

function back(
  form: FormData,
  locale: Locale,
  kind: LookupKind,
  notice: LookupNotice,
  firstPage = false,
): never {
  const filters = filtersOfLookupHref(kind, form.get("back"));
  redirect(
    `/${locale}${lookupHref(kind, firstPage ? { ...filters, page: 1 } : filters, { notice })}`,
  );
}

const failureOf = (status: number, body: unknown) => {
  const failure = backendFailure(status, body, {});
  return {
    error: (failure.error === "photos" ? "backend" : failure.error) as LookupFailure,
    message: failure.message,
  };
};

/**
 * "حفظ" of the add / edit dialog. Hidden fields: `kind`, `locale`, `back` (the list href), `id`
 * (edit); brands also send the `image` file and `removeImage=1`.
 */
export async function saveLookupAction(
  prev: LookupFormState,
  form: FormData,
): Promise<LookupFormState> {
  const seq = (prev.seq ?? 0) + 1;
  const kind = text(form, "kind");
  if (!isLookupKind(kind)) return { error: "not_found", seq };
  const locale = localeOf(form.get("locale"));
  const id = text(form, "id") || null;
  const editing = id !== null;
  const values: LookupValues = { name: "", symbol: "", description: "" };
  for (const field of LOOKUP_FIELDS[kind]) values[field] = text(form, field);
  const errors = checkLookup(kind, values, editing);
  const file = form.get("image");
  const image =
    kind === "brands" && file instanceof File && (file.size > 0 || file.name !== "") ? file : null;
  const problem = image ? brandImageProblem(image) : null;
  if (Object.keys(errors).length || problem) {
    return { error: "invalid", errors, ...(problem ? { image: problem } : {}), values, seq };
  }
  if (id !== null && !isUuid(id)) return { error: "not_found", values, seq };

  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq };
  const path = id ? `${LOOKUP_API[kind]}/${id}` : LOOKUP_API[kind];
  const method = id ? "PUT" : "POST";
  const sent =
    kind === "brands"
      ? await sendBrand(
          client,
          method,
          path,
          brandBody(values, image, text(form, "removeImage") === "1", editing),
        )
      : await sendData(client, method, path, lookupBody(kind, values));
  if (!sent.ok) return { ...failureOf(sent.status, sent.body), values, seq };
  back(form, locale, kind, id ? "updated" : "created", !id);
}

/** The delete dialog's confirm button: `kind`, `id`, `locale`, `back` (the list href). */
export async function deleteLookupAction(
  prev: LookupDeleteState,
  form: FormData,
): Promise<LookupDeleteState> {
  const seq = (prev.seq ?? 0) + 1;
  const kind = text(form, "kind");
  const id = text(form, "id");
  if (!isLookupKind(kind) || !isUuid(id)) return { error: "not_found", seq };
  const locale = localeOf(form.get("locale"));
  const client = await businessClient(locale);
  if (!client) return { error: "session", seq };
  const result = await removeLookup(client, kind, id);
  if (!result.ok) return { ...failureOf(result.status, result.body), seq };
  back(form, locale, kind, "deleted");
}
