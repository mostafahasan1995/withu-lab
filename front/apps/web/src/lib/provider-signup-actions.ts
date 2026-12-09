"use server";

import { parseLogin, requestPhoneCode, type LoginResult } from "@withu/auth";
import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { api } from "./auth";
import { finishLogin } from "./login-session";
import {
  checkValues,
  fieldErrorsOf,
  registerBody,
  registerErrorOf,
  valuesOf,
  type SignupError,
  type SignupState,
} from "./provider-signup";

type Registered = { ok: true; data: LoginResult } | { ok: false; status: number; body: unknown };

/** `POST business/register` (not in the generated schema yet): the login answer or the failure. */
async function registerBusiness(
  client: ReturnType<typeof api>,
  body: Record<string, string>,
): Promise<Registered> {
  try {
    const { data, error, response } = await client.POST(
      "/api/v1/business/register" as "/api/v1/business/checkCode",
      { body: body as never },
    );
    if (!response.ok) return { ok: false, status: response.status, body: error };
    const login = parseLogin("business", data);
    return login ? { ok: true, data: login } : { ok: false, status: 0, body: null };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

const sendErrorOf = (code: string): SignupError =>
  code === "deactivated" || code === "rate_limited" ? code : "unavailable";

/**
 * The sign-up form's three buttons: `send` (check the fields, then `business/login` sends the
 * code), `register` (`business/register` with the code -> signed in as the business account,
 * then `next` or the business dashboard) and `edit` (back to the fields). Works without JS.
 */
export async function providerSignupAction(
  prev: SignupState,
  form: FormData,
): Promise<SignupState> {
  return { ...(await answer(prev, form)), seq: (prev.seq ?? 0) + 1 };
}

async function answer(prev: SignupState, form: FormData): Promise<SignupState> {
  const rawLocale = form.get("locale");
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const rawNext = form.get("next");
  const next = typeof rawNext === "string" && rawNext ? rawNext : undefined;
  const intent = form.get("intent");
  const values = valuesOf(form);
  if (intent === "edit") return { values };

  const fieldErrors = checkValues(values);
  if (Object.keys(fieldErrors).length > 0) return { values, fieldErrors, error: "fields" };
  const client = api(locale);

  if (intent !== "register") {
    const sent = await requestPhoneCode(client, "business", {
      phone: values.phone,
      type_message: values.channel,
    });
    if (sent.ok) return { step: "code", values, sentTo: sent.data.phone };
    // 400 (not a Saudi mobile) or 422 (length, characters).
    if (sent.code === "invalid_input") {
      return { values, fieldErrors: { phone: "invalid" }, error: "fields" };
    }
    return { values, error: sendErrorOf(sent.code) };
  }

  const codeStep = { step: "code" as const, values, sentTo: prev.sentTo };
  const code = typeof form.get("code") === "string" ? String(form.get("code")).trim() : "";
  if (!/^\d{4}$/.test(code)) return { ...codeStep, fieldErrors: { code: "required" } };

  const result = await registerBusiness(client, registerBody(values, code));
  if (result.ok) return finishLogin(result.data, locale, next);
  if (result.status === 422 || result.status === 400) {
    const errors = fieldErrorsOf(result.body);
    if (Object.keys(errors).length > 0) return { values, fieldErrors: errors, error: "fields" };
  }
  return { ...codeStep, error: registerErrorOf(result.status) };
}
