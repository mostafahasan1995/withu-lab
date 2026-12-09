import "server-only";
import type { Locale } from "@withu/i18n";
import { businessClient, getData } from "./data";
import { toTerms, type TermsResult } from "./terms";

/** `GET /business/terms`: the owner's terms (see ./terms.ts). */
export const TERMS = "/api/v1/business/terms";

export async function getTerms(locale: Locale): Promise<TermsResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, TERMS, "");
  return result.ok ? { state: "ok", terms: toTerms(result.data) } : { state: "error" };
}
