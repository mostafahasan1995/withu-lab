"use server";

import {
  backendLogout,
  checkPhoneCode,
  endSession,
  ordinaryEmailLogin,
  readSession,
  requestPhoneCode,
  safeRedirectPath,
  startSession,
  type AuthErrorCode,
  type LoginResult,
} from "@withu/auth";
import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { z } from "zod";
import { api, sessionConfig } from "./auth";

export type PhoneActor = "business" | "ordinary";
export type Channel = "sms" | "whatsapp";

export type LoginState = {
  error?: AuthErrorCode;
  step?: "code";
  actor?: PhoneActor;
  channel?: Channel;
  /** The phone as the user typed it: `verify` (and a resend) must post this one. */
  phone?: string;
  /** The phone the backend says the code went to (business: 9665...); shown only. */
  sentTo?: string;
  email?: string;
};

const common = { locale: z.string(), next: z.string().optional() };
const sendForm = z.object({
  ...common,
  intent: z.literal("send"),
  actor: z.enum(["business", "ordinary"]),
  channel: z.enum(["sms", "whatsapp"]).default("sms"),
  phone: z.string().trim().min(5).max(20),
});
const verifyForm = z.object({
  ...common,
  intent: z.literal("verify"),
  actor: z.enum(["business", "ordinary"]),
  channel: z.enum(["sms", "whatsapp"]).default("sms"),
  phone: z.string().trim().min(5).max(20),
  code: z
    .string()
    .trim()
    .regex(/^\d{4}$/),
});
const emailForm = z.object({
  ...common,
  intent: z.literal("email"),
  email: z.email().max(100),
  password: z.string().min(6).max(255),
});
const loginForm = z.discriminatedUnion("intent", [sendForm, verifyForm, emailForm]);

function localeOf(value: unknown): Locale {
  return isLocale(value) ? value : defaultLocale;
}

async function finish(login: LoginResult, locale: Locale, next?: string): Promise<never> {
  if (login.actor !== "business" && login.actor !== "ordinary") {
    throw new Error("Unexpected actor for the web app");
  }
  await startSession(sessionConfig(), { ...login, actor: login.actor });
  redirect(safeRedirectPath(next, `/${locale}/account`));
}

/**
 * One action for the three steps of the login form:
 * `send` (phone -> code), `verify` (phone + code -> session) and `email` (email + password).
 */
export async function loginAction(prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = loginForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const email = form.get("email");
    return { ...prev, error: "invalid_input", ...(typeof email === "string" ? { email } : {}) };
  }
  const input = parsed.data;
  const locale = localeOf(input.locale);
  const client = api(locale);

  if (input.intent === "send") {
    const sent = await requestPhoneCode(client, input.actor, {
      phone: input.phone,
      type_message: input.channel,
    });
    if (!sent.ok) return { error: sent.code, actor: input.actor, channel: input.channel };
    return {
      step: "code",
      actor: input.actor,
      channel: input.channel,
      phone: input.phone,
      sentTo: sent.data.phone,
    };
  }

  if (input.intent === "verify") {
    const result = await checkPhoneCode(client, input.actor, {
      phone: input.phone,
      code: input.code,
    });
    if (!result.ok) {
      return {
        error: result.code,
        step: "code",
        actor: input.actor,
        channel: input.channel,
        phone: input.phone,
        sentTo: prev.sentTo,
      };
    }
    return finish(result.data, locale, input.next);
  }

  const result = await ordinaryEmailLogin(client, {
    email: input.email,
    password: input.password,
  });
  // An unknown email answers 400 (`exists` rule); show it like a wrong password.
  if (!result.ok) {
    const error = result.code === "invalid_input" ? "invalid_credentials" : result.code;
    return { error, email: input.email };
  }
  return finish(result.data, locale, input.next);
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
