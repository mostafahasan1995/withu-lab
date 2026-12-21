"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { api } from "@/lib/auth";
import {
  apiErrorsOf,
  checkContact,
  contactBody,
  contactValuesOf,
  EMPTY_CONTACT,
  type ContactState,
} from "./contact";

const TIMEOUT_MS = 8000;

type Sent = { ok: true } | { ok: false; status: number; body: unknown };

/** `POST contact-us/messages` (public, not in the generated schema yet). */
async function sendMessage(locale: Locale, body: Record<string, string>): Promise<Sent> {
  try {
    const { error, response } = await api(locale).POST(
      "/api/v1/contact-us/messages" as "/api/v1/business/checkCode",
      { body: body as never, signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    return response.ok ? { ok: true } : { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/**
 * The contact form: checks the fields, then sends the message. A sent message clears the form;
 * on a failure the user's text stays. Works without JavaScript.
 */
export async function sendContactMessageAction(
  prev: ContactState,
  form: FormData,
): Promise<ContactState> {
  const seq = (prev.seq ?? 0) + 1;
  const rawLocale = form.get("locale");
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const values = contactValuesOf(form);

  const fieldErrors = checkContact(values);
  if (Object.keys(fieldErrors).length > 0) {
    return { values, fieldErrors, result: "fields", seq };
  }

  const sent = await sendMessage(locale, contactBody(values));
  if (sent.ok) return { values: EMPTY_CONTACT, result: "sent", seq };
  if (sent.status === 422 || sent.status === 400) {
    const apiErrors = apiErrorsOf(sent.body);
    if (Object.keys(apiErrors).length > 0) return { values, apiErrors, result: "fields", seq };
  }
  return { values, result: sent.status === 429 ? "rate_limited" : "unavailable", seq };
}
