"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient } from "./data";
import {
  EASY_FIELDS,
  JOURNALS_EASY_API,
  checkEasy,
  easyBody,
  easyHref,
  filtersOfEasyHref,
  type EasyErrors,
  type EasyNotice,
  type EasyValues,
} from "./journals-easy";
import { sendData } from "./properties-data";
import { backendFailure } from "./properties-form";
import { isUuid } from "./query";

/**
 * Server action of the easy journals page (works without JavaScript). The backend only touches the
 * owner's own entries:
 * - save: POST JournalsEasy | PUT JournalsEasy/:id   (body: easyBody in ./journals-easy.ts)
 * After a write the list comes back with the same filters and a notice; a 422 is shown in the
 * dialog's failure box.
 */

export type EasyFormState = {
  error?: "invalid" | "backend" | "not_found" | "unavailable" | "rate_limited" | "session";
  message?: string;
  errors?: EasyErrors;
  values?: EasyValues;
  /** Changes on every answer, so the dialog is drawn again with the returned values. */
  seq?: number;
};

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

function back(form: FormData, locale: Locale, notice: EasyNotice, firstPage = false): never {
  const filters = filtersOfEasyHref(form.get("back"));
  redirect(`/${locale}${easyHref(firstPage ? { ...filters, page: 1 } : filters, { notice })}`);
}

/** "حفظ" of the add / edit dialog. Hidden fields: `locale`, `back` (the list href), `id` (edit). */
export async function saveJournalEasyAction(
  prev: EasyFormState,
  form: FormData,
): Promise<EasyFormState> {
  const seq = (prev.seq ?? 0) + 1;
  const locale = localeOf(form.get("locale"));
  const id = text(form, "id") || null;
  const values = Object.fromEntries(
    EASY_FIELDS.map((field) => [field, text(form, field)]),
  ) as EasyValues;
  const errors = checkEasy(values);
  if (Object.keys(errors).length) return { error: "invalid", errors, values, seq };
  if (id !== null && !isUuid(id)) return { error: "not_found", values, seq };

  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq };
  const path = id ? `${JOURNALS_EASY_API}/${id}` : JOURNALS_EASY_API;
  const sent = await sendData(client, id ? "PUT" : "POST", path, easyBody(values));
  if (!sent.ok) {
    const failure = backendFailure(sent.status, sent.body, {});
    return {
      error: failure.error === "photos" ? "backend" : failure.error,
      message: failure.message,
      values,
      seq,
    };
  }
  back(form, locale, id ? "updated" : "created", !id);
}
