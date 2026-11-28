import type { AppName } from "./actors";

/**
 * One cookie name per app; the `__Host-` prefix keeps sub-domains from setting or reading it.
 * No `server-only` here so proxy.ts can check for the cookie.
 */
export function cookieNameOf(app: AppName, insecureDevCookie = false): string {
  return `${insecureDevCookie ? "" : "__Host-"}withu_${app}_session`;
}
