import { cookieNameOf } from "@withu/auth/cookie";
import { buildCsp, createNonce } from "@withu/config/next";
import { defaultLocale, isLocale } from "@withu/i18n";
import { NextResponse, type NextRequest } from "next/server";

/** Pages reachable without a session. Everything else in admin is protected. */
const PUBLIC_PAGES = new Set(["/login"]);

/**
 * 1. Paths without a language prefix go to the Arabic version (`/` -> `/ar`).
 * 2. No session cookie -> login page, keeping the requested path in `?next=`.
 *    (Only a first gate: the session is decrypted and checked on the server, and the
 *    backend stays the final judge of permissions.)
 * 3. Every page gets a Content-Security-Policy with a fresh nonce.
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
  if (!PUBLIC_PAGES.has(page) && !request.cookies.has(cookieNameOf("admin", dev))) {
    const url = request.nextUrl.clone();
    url.pathname = `/${first}/login`;
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  const nonce = createNonce();
  const csp = buildCsp({ nonce, app: "admin", dev });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("content-security-policy", csp);
  // Admin pages are per user: never store them in a shared cache.
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  // Not for static files, Next.js internals or the health check.
  matcher: ["/((?!_next/|healthz|.*\\..*).*)"],
};
