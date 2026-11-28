import "server-only";
import { createApiClient } from "@withu/api-client";
import type { SessionConfig } from "@withu/auth";
import type { Locale } from "@withu/i18n";
import { env } from "@/env";

/** Admin session cookie: SameSite=Strict, 12-hour cap (packages/auth). */
export function sessionConfig(): SessionConfig & { app: "admin" } {
  const e = env();
  return { app: "admin", secret: e.SESSION_SECRET, insecureDevCookie: e.NODE_ENV !== "production" };
}

/** Backend client for this request, server side only. */
export function api(lang: Locale, accessToken?: string) {
  return createApiClient({ apiUrl: env().API_URL, lang, accessToken });
}
