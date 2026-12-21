"use server";

import { defaultLocale, isLocale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient } from "./data";
import { sendData } from "./properties-data";
import { backendFailure } from "./properties-form";
import { businessRoutes } from "./routes";
import { parseTermsForm, termsBody, TERMS_BACKEND_FIELDS, type TermsState } from "./terms";
import { TERMS } from "./terms-data";

/**
 * Saves the owner's terms: POST /business/terms with the owner's token, then back to the page
 * (`?saved=1`), which reads them again (the backend's sanitized HTML). Errors come back as the
 * form state with the typed values.
 */
export async function saveTermsAction(prev: TermsState, form: FormData): Promise<TermsState> {
  const raw = form.get("locale");
  const locale = isLocale(raw) ? raw : defaultLocale;
  const seq = (prev.seq ?? 0) + 1;
  const parsed = parseTermsForm(form);
  if (!parsed.ok) return { ...parsed.state, seq };
  const values = Object.fromEntries(
    Object.entries(parsed.data).map(([k, v]) => [
      k,
      typeof v === "boolean" ? (v ? "1" : "0") : String(v),
    ]),
  );

  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq };
  const sent = await sendData(client, "POST", TERMS, termsBody(parsed.data));
  if (!sent.ok)
    return { ...backendFailure(sent.status, sent.body, TERMS_BACKEND_FIELDS), values, seq };
  redirect(`/${locale}${businessRoutes.terms}?saved=1`);
}
