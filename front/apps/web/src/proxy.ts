import { cookieNameOf } from "@withu/auth/cookie";
import { buildCsp, createNonce } from "@withu/config/next";
import { defaultLocale, isLocale } from "@withu/i18n";
import { NextResponse, type NextRequest } from "next/server";
import { loginKindFor } from "@/lib/login-routes";

/** Pages that need a session. The rest of the site is public. */
const PROTECTED_PREFIXES = ["/account", "/business"];

const isProtected = (page: string) =>
  PROTECTED_PREFIXES.some((p) => page === p || page.startsWith(`${p}/`));

/**
 * 1. Paths without a language prefix go to the Arabic version (`/` -> `/ar`).
 * 2. Protected pages without a session cookie -> their sign-in form (business area -> business,
 *    account -> user), keeping the path in `?next=`.
 *    (Only a first gate: the session is decrypted and checked on the server.)
 * 3. Every page gets a Content-Security-Policy with a fresh nonce; Next.js reads the
 *    nonce from the request header and puts it on its own scripts.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const [, first, ...rest] = pathname.split("/");
  if (!isLocale(first)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${defaultLocale}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }

  const dev = process.env.NODE_ENV !== "production";
  const page = `/${rest.join("/")}`.replace(/\/+$/, "") || "/";
  if (isProtected(page) && !request.cookies.has(cookieNameOf("web", dev))) {
    const url = request.nextUrl.clone();
    url.pathname = `/${first}/login/${loginKindFor(page) ?? "user"}`;
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  const nonce = createNonce();
  const csp = buildCsp({ nonce, app: "web", dev });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("content-security-policy", csp);
  return response;
}

export const config = {
  // Not for static files, Next.js internals or the health check.
  matcher: ["/((?!_next/|healthz|.*\\..*).*)"],
};
