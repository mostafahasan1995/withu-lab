/**
 * The two sign-in forms of the web app and where a guest is sent. A service provider is a
 * business account, so it signs in (and signs up) on the business side.
 * Pure: used by src/proxy.ts, the page guards and the /login chooser.
 */

export type LoginKind = "user" | "business";

/** `/ar/business/x` -> `/business/x` (paths without a known locale stay as they are). */
function withoutLocale(path: string): string {
  const match = /^\/(?:ar|en)(?=\/|$)(.*)$/.exec(path);
  return match ? match[1] || "/" : path;
}

const under = (page: string, prefix: string) => page === prefix || page.startsWith(`${prefix}/`);

/**
 * The form for a page that needs a session: the business area -> the business form,
 * the account pages -> the user form; null for any other page (the chooser decides).
 */
export function loginKindFor(path: string): LoginKind | null {
  const page = withoutLocale(path.split(/[?#]/)[0] ?? "");
  if (under(page, "/business")) return "business";
  if (under(page, "/account")) return "user";
  return null;
}

/** `/{locale}/login/{kind}`, with `?next=` when given (and `method=email` for the user form). */
export function loginHref(
  locale: string,
  kind: LoginKind,
  next?: string,
  method?: "email",
): string {
  const query = new URLSearchParams();
  if (method && kind === "user") query.set("method", method);
  if (next) query.set("next", next);
  const search = query.toString();
  return `/${locale}/login/${kind}${search ? `?${search}` : ""}`;
}

/** Where a guest asking for `path` signs in, coming back to `path` afterwards. */
export function guestRedirect(locale: string, path: string): string {
  return loginHref(locale, loginKindFor(path) ?? "user", path);
}

/**
 * `/{locale}/register/provider`: the business flow's sign-up form, for a business account that
 * signed in without a profile; `?next=` goes along to the end of the flow.
 */
export function providerSignupHref(locale: string, next?: string): string {
  return `/${locale}/register/provider${next ? `?${new URLSearchParams({ next })}` : ""}`;
}
