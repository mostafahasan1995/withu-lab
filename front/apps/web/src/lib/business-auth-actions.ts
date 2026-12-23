"use server";

import {
  errorCodeOf,
  parseLogin,
  requestPhoneCode,
  type AuthErrorCode,
  type LoginResult,
} from "@withu/auth";
import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { api } from "./auth";
import { codeOf, CODE_LENGTH, hasBusinessProfile, type Channel } from "./business-auth";
import { finishLogin } from "./login-session";
import { saudiMobile } from "./saudi-phone";

export type BusinessAuthError =
  "phoneRequired" | "phoneInvalid" | "codeRequired" | "codeWrong" | AuthStepError;
type AuthStepError = "rate_limited" | "deactivated" | "unavailable";

export type BusinessAuthState = {
  step?: "code";
  /** The phone as typed (kept when going back with «تعديل»). */
  typed?: string;
  /** The phone sent to `business/login` (`05…`); the code step posts it back. */
  phone?: string;
  /** The phone the backend sent the code to (`9665…`), shown in the code box. */
  sentTo?: string;
  channel?: Channel;
  /** New on every code sent: the countdown starts over. */
  sentAt?: number;
  error?: BusinessAuthError;
  /** Counts the answers: the boxes are drawn empty again after a wrong code. */
  seq?: number;
};

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const stepError = (code: AuthErrorCode): AuthStepError =>
  code === "rate_limited" || code === "deactivated" ? code : "unavailable";

/**
 * `POST business/checkCode`: the login (token) and whether the account has a business profile
 * (the answer is the account row, see `hasBusinessProfile`).
 */
async function checkBusinessCode(
  locale: Locale,
  phone: string,
  code: string,
): Promise<
  { ok: true; login: LoginResult; hasProfile: boolean } | { ok: false; code: AuthErrorCode }
> {
  try {
    const { data, response } = await api(locale).POST("/api/v1/business/checkCode", {
      body: { phone, code },
    });
    if (!response.ok) return { ok: false, code: errorCodeOf(response.status) };
    const login = parseLogin("business", data);
    if (!login) return { ok: false, code: "unavailable" };
    const account = typeof data === "object" && data !== null && "data" in data ? data.data : null;
    return { ok: true, login, hasProfile: hasBusinessProfile(account) };
  } catch {
    return { ok: false, code: "unavailable" };
  }
}

/**
 * The business flow's form (design B03): `send` (phone + the pressed channel -> `business/login`
 * sends the code), `resend` (the same phone and channel again), `edit` (back to the phone) and
 * `verify` (the 4 boxes -> `business/checkCode` -> signed in -> the dashboard or `next`, or the
 * sign-up form first for an account without a business profile). Works without JavaScript.
 */
export async function businessAuthAction(
  prev: BusinessAuthState,
  form: FormData,
): Promise<BusinessAuthState> {
  return { ...(await answer(prev, form)), seq: (prev.seq ?? 0) + 1 };
}

async function answer(prev: BusinessAuthState, form: FormData): Promise<BusinessAuthState> {
  const rawLocale = form.get("locale");
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const next = text(form, "next") || undefined;
  const intent = text(form, "intent");
  const channel: Channel = text(form, "channel") === "whatsapp" ? "whatsapp" : "sms";

  if (intent === "edit") return { typed: text(form, "typed") || prev.typed, channel };

  if (intent === "send" || intent === "resend") {
    const typed =
      intent === "resend" ? text(form, "typed") || text(form, "phone") : text(form, "phone");
    const back = { typed, channel };
    if (typed.trim() === "") return { ...back, error: "phoneRequired" };
    const mobile = saudiMobile(typed);
    if (!mobile) return { ...back, error: "phoneInvalid" };
    const sent = await requestPhoneCode(api(locale), "business", {
      phone: mobile.local,
      type_message: channel,
    });
    if (!sent.ok) {
      // 400 / 422: the backend refused the number.
      if (sent.code === "invalid_input") return { ...back, error: "phoneInvalid" };
      const error = stepError(sent.code);
      // A resend refused (too soon) stays on the code step.
      return intent === "resend" && prev.step === "code" ? { ...prev, error } : { ...back, error };
    }
    return {
      step: "code",
      typed,
      phone: mobile.local,
      sentTo: sent.data.phone,
      channel,
      sentAt: Date.now(),
    };
  }

  // verify
  const codeStep: BusinessAuthState = {
    step: "code",
    typed: text(form, "typed"),
    phone: text(form, "phone"),
    sentTo: text(form, "sentTo") || prev.sentTo,
    channel,
    sentAt: prev.sentAt,
  };
  const code = codeOf(form);
  if (code.length !== CODE_LENGTH) return { ...codeStep, error: "codeRequired" };
  const result = await checkBusinessCode(locale, codeStep.phone ?? "", code);
  if (!result.ok) {
    const error =
      result.code === "invalid_credentials" || result.code === "invalid_input"
        ? "codeWrong"
        : stepError(result.code);
    return { ...codeStep, error };
  }
  return finishLogin(result.login, locale, next, { signUpFirst: !result.hasProfile });
}
