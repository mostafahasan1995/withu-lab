import "server-only";
import type { Locale } from "@withu/i18n";
import { getData, settingsClient } from "./backend";
import { footerOf, type FooterInfo } from "./footer";

export type FooterResult = { state: "ok"; footer: FooterInfo } | { state: "error" };

/** The footer the site shows, as the admin edits it. */
export async function getFooter(locale: Locale): Promise<FooterResult> {
  const client = await settingsClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, "/api/v1/admin/settings/footer/index");
  return result.ok ? { state: "ok", footer: footerOf(result.data) } : { state: "error" };
}
