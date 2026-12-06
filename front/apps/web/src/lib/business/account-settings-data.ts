import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { toAccountProfile, type AccountProfile } from "./account-settings";
import { businessClient, getData, type Client } from "./data";
import { isRow } from "./map";
import type { Sent } from "./properties-data";

/** Reads of the account settings pages (routes in ./account-settings.ts). */

export const PROFILE = "/api/v1/business/profile";
export const UPDATE_PROFILE = "/api/v1/business/updateProfileBusiness";

export type ProfileResult = { state: "ok"; profile: AccountProfile } | { state: "error" };

/** The owner's own profile. Cached per request. */
export const getAccountProfile = cache(async (locale: Locale): Promise<ProfileResult> => {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, PROFILE, "");
  const profile = result.ok ? toAccountProfile(result.data) : null;
  return profile ? { state: "ok", profile } : { state: "error" };
});

const TIMEOUT_MS = 8000;
const FILES_TIMEOUT_MS = 30_000;

/** POST updateProfileBusiness as multipart (the logo / seal files). */
export async function sendProfileFiles(client: Client, body: FormData): Promise<Sent> {
  try {
    const { data, error, response } = await client.POST(UPDATE_PROFILE, {
      body: body as never,
      signal: AbortSignal.timeout(FILES_TIMEOUT_MS),
    });
    const ok: unknown = data;
    if (response.ok) return { ok: true, data: isRow(ok) ? ok.data : null };
    return { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/** DELETE business/stopAccount: ok, or the status (0: no answer). */
export async function stopAccount(client: Client): Promise<{ ok: boolean; status: number }> {
  try {
    const { response } = await client.DELETE("/api/v1/business/stopAccount", {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { ok: response.ok, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
