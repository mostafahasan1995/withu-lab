import "server-only";
import { createApiClient } from "@withu/api-client";
import type { SessionConfig } from "@withu/auth";
import type { Locale } from "@withu/i18n";
import { env } from "@/env";

/** Web session cookie: SameSite=Lax, 7-day cap (packages/auth). */
export function sessionConfig(): SessionConfig & { app: "web" } {
  const e = env();
  return { app: "web", secret: e.SESSION_SECRET, insecureDevCookie: e.NODE_ENV !== "production" };
}

/** Backend client for this request, server side only. */
export function api(lang: Locale, accessToken?: string) {
  return createApiClient({ apiUrl: env().API_URL, lang, accessToken });
}
