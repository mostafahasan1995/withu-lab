import type { Locale } from "@withu/i18n";
import { loginHref } from "@/lib/login-routes";

/** The part of a web session the guards look at. */
type SessionLike = { actor: string } | null;

/**
 * Where a request for the business area goes instead, or null when it may stay:
 * guests -> the business sign-in form (back here afterwards), other accounts (ordinary users) ->
 * their account page.
 * src/proxy.ts already sends requests without a session cookie to the login page.
 */
export function businessRedirect(
  session: SessionLike,
  locale: Locale,
  path: string,
): string | null {
  if (!session) return loginHref(locale, "business", path);
  if (session.actor !== "business") return `/${locale}/account`;
  return null;
}

/** The account page sends business accounts to their own area. */
export function accountRedirect(session: SessionLike, locale: Locale): string | null {
  return session?.actor === "business" ? `/${locale}/business` : null;
}
