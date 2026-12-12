import "server-only";
import { safeRedirectPath, startSession, type LoginResult } from "@withu/auth";
import type { Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { sessionConfig } from "./auth";

/**
 * Starts the web session and opens `next` (same-site only) or the account's home: business
 * accounts their dashboard, users their account page. Used by the sign-in forms and the
 * provider sign-up (server only: not a Server Action).
 */
export async function finishLogin(
  login: LoginResult,
  locale: Locale,
  next?: string,
): Promise<never> {
  if (login.actor !== "business" && login.actor !== "ordinary") {
    throw new Error("Unexpected actor for the web app");
  }
  await startSession(sessionConfig(), { ...login, actor: login.actor });
  const home = login.actor === "business" ? "business" : "account";
  redirect(safeRedirectPath(next, `/${locale}/${home}`));
}
