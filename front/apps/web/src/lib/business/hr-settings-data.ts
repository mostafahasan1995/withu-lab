import "server-only";
import type { Locale } from "@withu/i18n";
import { businessClient, getData, type Client } from "./data";
import { HR_SECTION } from "./hr-employees-data";
import { hrSettingsOf, type HrSettingsResult } from "./hr-settings";
import type { Sent } from "./properties-data";
import { isRow } from "./map";

/**
 * The owner's HR settings, read with the signed-in owner's token (routes in ./hr-settings.ts).
 * Writes are the server action in ./hr-settings-actions.ts.
 */

export const HR_SETTINGS = `${HR_SECTION}/settings`;
/** Files take longer than JSON writes (up to 50 MB over the internal network). */
const FILES_TIMEOUT_MS = 60_000;
const TIMEOUT_MS = 8000;

export async function getHrSettings(locale: Locale): Promise<HrSettingsResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, HR_SETTINGS, "");
  const settings = result.ok ? hrSettingsOf(result.data) : null;
  return settings ? { state: "ok", ...settings } : { state: "error" };
}

/** POST settings/files as multipart/form-data (openapi-fetch sends FormData as it is). */
export async function sendHrFiles(client: Client, body: FormData): Promise<Sent> {
  try {
    const { data, error, response } = await client.POST(
      `${HR_SETTINGS}/files` as "/api/v1/business/property/add",
      { body: body as never, signal: AbortSignal.timeout(FILES_TIMEOUT_MS) },
    );
    const ok: unknown = data;
    if (response.ok) return { ok: true, data: isRow(ok) ? ok.data : null };
    return { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/** DELETE settings/files/:id: ok, or the status (0: no answer). */
export async function removeHrFile(client: Client, id: string): Promise<boolean> {
  try {
    const { response } = await client.DELETE(
      `${HR_SETTINGS}/files/${encodeURIComponent(id)}` as "/api/v1/business/deal/{id}",
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    return response.ok;
  } catch {
    return false;
  }
}
