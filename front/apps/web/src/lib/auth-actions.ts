"use server";

import {
  backendLogout,
  checkPhoneCode,
  endSession,
  ordinaryEmailLogin,
  readSession,
  requestPhoneCode,
  type AuthErrorCode,
} from "@withu/auth";
import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { z } from "zod";
import { api, sessionConfig } from "./auth";
import { saudiMobile } from "./saudi-phone";
import { finishLogin } from "./login-session";

export type PhoneActor = "business" | "ordinary";
export type Channel = "sms" | "whatsapp";

/** Why a field of a sign-in form is refused (each has its own message in `web.login.errors`). */
export type LoginFieldError = "required" | "invalid";
export type LoginField = "phone" | "email" | "password" | "code";

export type LoginState = {
  /** A failure of the backend call (wrong code or password, too many requests, ...). */
  error?: AuthErrorCode;
  /** Fields refused before the backend is called, or the phone the backend refused. */
  fields?: Partial<Record<LoginField, LoginFieldError>>;
  step?: "code";
  actor?: PhoneActor;
  channel?: Channel;
  /** The phone that was sent (business `05…`, user `9665…`): `verify` and a resend post it. */
  phone?: string;
  /** The phone the backend says the code went to (`9665…`); shown only. */
  sentTo?: string;
  /** New on every code sent: the resend button waits a minute again. */
  sentAt?: number;
  email?: string;
};

const common = { locale: z.string(), next: z.string().optional() };
const actor = z.enum(["business", "ordinary"]);
const channel = z.enum(["sms", "whatsapp"]).catch("sms");
const text = z.string().catch("");
const loginForm = z.discriminatedUnion("intent", [
  z.object({ ...common, intent: z.literal("send"), actor, channel, phone: text }),
  z.object({ ...common, intent: z.literal("verify"), actor, channel, phone: text, code: text }),
  z.object({ ...common, intent: z.literal("email"), email: text, password: text }),
]);
const emailFormat = z.email().max(100);

function localeOf(value: unknown): Locale {
  return isLocale(value) ? value : defaultLocale;
}

/** `required` / `invalid` of the phone as typed, or the phone to send for this kind of account. */
function phoneToSend(
  typed: string,
  actor: PhoneActor,
): { ok: true; phone: string } | { ok: false; error: LoginFieldError } {
  if (typed.trim() === "") return { ok: false, error: "required" };
  const mobile = saudiMobile(typed);
  if (!mobile) return { ok: false, error: "invalid" };
  // `business/login` takes 10-11 characters (05…); users are stored as 9665…, as the app sends.
  return { ok: true, phone: actor === "business" ? mobile.local : mobile.international };
}

/**
 * One action for the three steps of the two sign-in forms (user, business); the form sends
 * its actor in a hidden field: `send` (phone -> code), `verify` (phone + code -> session) and
 * `email` (email + password, users only). Each field gets its own message (required, bad
 * format); the typed values stay in the form (client state), and the email comes back too.
 */
export async function loginAction(prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = loginForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ...prev, error: "invalid_input" };
  const input = parsed.data;
  const locale = localeOf(input.locale);
  const client = api(locale);

  if (input.intent === "send") {
    const base = { actor: input.actor, channel: input.channel };
    const target = phoneToSend(input.phone, input.actor);
    // A resend from the code step keeps that step.
    const keep = prev.step === "code" ? { ...prev, fields: undefined, error: undefined } : base;
    if (!target.ok) return { ...keep, fields: { phone: target.error } };
    const sent = await requestPhoneCode(client, input.actor, {
      phone: target.phone,
      type_message: input.channel,
    });
    if (!sent.ok) {
      // 400 / 422: the backend refused the number.
      if (sent.code === "invalid_input") return { ...keep, fields: { phone: "invalid" } };
      return { ...keep, error: sent.code };
    }
    return {
      ...base,
      step: "code",
      phone: target.phone,
      sentTo: sent.data.phone,
      sentAt: Date.now(),
    };
  }

  if (input.intent === "verify") {
    const codeStep = {
      step: "code" as const,
      actor: input.actor,
      channel: input.channel,
      phone: input.phone,
      sentTo: prev.sentTo,
      sentAt: prev.sentAt,
    };
    const code = input.code.trim();
    if (code === "") return { ...codeStep, fields: { code: "required" } };
    if (!/^\d{4}$/.test(code)) return { ...codeStep, fields: { code: "invalid" } };
    const result = await checkPhoneCode(client, input.actor, { phone: input.phone, code });
    if (!result.ok) return { ...codeStep, error: result.code };
    return finishLogin(result.data, locale, input.next);
  }

  const email = input.email.trim();
  const fields: LoginState["fields"] = {};
  if (email === "") fields.email = "required";
  else if (!emailFormat.safeParse(email).success) fields.email = "invalid";
  if (input.password === "") fields.password = "required";
  if (fields.email || fields.password) return { fields, email };

  const result = await ordinaryEmailLogin(client, { email, password: input.password });
  // An unknown email answers 400 (`exists` rule); show it like a wrong password.
  if (!result.ok) {
    const error = result.code === "invalid_input" ? "invalid_credentials" : result.code;
    return { error, email };
  }
  return finishLogin(result.data, locale, input.next);
}

/** Revokes the backend token (business/ordinary logout routes), then drops the cookie. */
export async function logoutAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const config = sessionConfig();
  const session = await readSession(config);
  if (session) await backendLogout(api(locale, session.accessToken), session.actor);
  await endSession(config);
  redirect(`/${locale}/login`);
}
