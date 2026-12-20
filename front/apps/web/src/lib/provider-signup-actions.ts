"use server";

import { endSession, readSession, safeRedirectPath } from "@withu/auth";
import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { api, sessionConfig } from "./auth";
import { loginHref } from "./login-routes";
import {
  checkValues,
  fieldErrorsOf,
  profileBody,
  saveOutcomeOf,
  valuesOf,
  type SignupState,
} from "./provider-signup";

/** The route is newer than the generated schema (withunew-back `business/register/profile`). */
const PROFILE_ROUTE = "/api/v1/business/register/profile" as "/api/v1/business/checkCode";

type Saved = { ok: true } | { ok: false; status: number; body: unknown };

/** `POST business/register/profile` with the signed-in business account's token. */
async function saveProfile(
  locale: Locale,
  token: string,
  body: Record<string, string>,
): Promise<Saved> {
  try {
    const { error, response } = await api(locale, token).POST(PROFILE_ROUTE, {
      body: body as never,
    });
    return response.ok ? { ok: true } : { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/**
 * The sign-up form (design B04): checks the fields, then saves them on the signed-in business
 * account (`business/register/profile`) and opens `next` or the business dashboard. A refusal
 * keeps what was typed (a taken email or registration number, an unknown city); a lost session
 * goes back to the phone step. Works without JavaScript.
 */
export async function providerSignupAction(
  prev: SignupState,
  form: FormData,
): Promise<SignupState> {
  return { ...(await answer(form)), seq: (prev.seq ?? 0) + 1 };
}

async function answer(form: FormData): Promise<SignupState> {
  const rawLocale = form.get("locale");
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const rawNext = form.get("next");
  const next = safeRedirectPath(typeof rawNext === "string" ? rawNext : "", "");
  const values = valuesOf(form);

  const fieldErrors = checkValues(values);
  if (Object.keys(fieldErrors).length > 0) return { values, fieldErrors, error: "fields" };

  const session = await readSession(sessionConfig());
  if (session?.actor !== "business") redirect(loginHref(locale, "business", next || undefined));

  const saved = await saveProfile(locale, session.accessToken, profileBody(values));
  const done = next || `/${locale}/business`;
  if (saved.ok) redirect(done);
  if (saved.status === 422 || saved.status === 400) {
    const errors = fieldErrorsOf(saved.body);
    if (Object.keys(errors).length > 0) return { values, fieldErrors: errors, error: "fields" };
  }
  const outcome = saveOutcomeOf(saved.status);
  if (outcome === "login") {
    // The backend no longer takes the token: sign in again.
    await endSession(sessionConfig());
    redirect(loginHref(locale, "business", next || undefined));
  }
  if (outcome === "done") redirect(done);
  return { values, error: outcome };
}
