import "server-only";
import { safeRedirectPath, startSession, type LoginResult } from "@withu/auth";
import type { Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { sessionConfig } from "./auth";
import { providerSignupHref } from "./login-routes";

/**
 * Starts the web session and opens `next` (same-site only) or the account's home: business
 * accounts their dashboard, users their account page. `signUpFirst` (a business account without
 * a profile) opens the provider sign-up form first, `next` kept for after it. Used by the sign-in
 * forms and the provider sign-up (server only: not a Server Action).
 */
export async function finishLogin(
  login: LoginResult,
  locale: Locale,
  next?: string,
  { signUpFirst = false }: { signUpFirst?: boolean } = {},
): Promise<never> {
  if (login.actor !== "business" && login.actor !== "ordinary") {
    throw new Error("Unexpected actor for the web app");
  }
  await startSession(sessionConfig(), { ...login, actor: login.actor });
  if (signUpFirst && login.actor === "business") {
    redirect(providerSignupHref(locale, safeRedirectPath(next, "") || undefined));
  }
  const home = login.actor === "business" ? "business" : "account";
  redirect(safeRedirectPath(next, `/${locale}/${home}`));
}
