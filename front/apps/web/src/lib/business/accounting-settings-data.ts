import "server-only";
import type { Locale } from "@withu/i18n";
import { businessClient, getData, type Client } from "./data";
import { isRow } from "./map";
import type { Sent } from "./properties-data";
import { toGeneral, toPayments, type AccountingSettingsResult } from "./accounting-settings";

const ROOT = "/api/v1/business/ERP/Accounting/settings";
export const GENERAL = `${ROOT}/general-settings`;
export const POLICY = `${ROOT}/salesAndReturnPolicy`;
export const PAYMENT_ACCOUNTS = `${ROOT}/payment-account`;
export const PAYMENT_ACCOUNTS_UPDATE = `${ROOT}/payment-account/update`;

const TIMEOUT_MS = 8000;

/** Everything the settings page shows: the general row + the payment-method accounts. */
export async function getAccountingSettings(locale: Locale): Promise<AccountingSettingsResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const [general, payments] = await Promise.all([
    getData(client, GENERAL, ""),
    getData(client, PAYMENT_ACCOUNTS, ""),
  ]);
  if (!general.ok || !payments.ok) return { state: "error" };
  const doc = toGeneral(general.data);
  return {
    state: "ok",
    settings: { ...doc, payments: toPayments(payments.data) },
  };
}

/**
 * POST general-settings as multipart/form-data (openapi-fetch sends a FormData body as it is,
 * with the boundary) so the signature file rides along with the text fields.
 */
export async function sendGeneral(client: Client, body: FormData): Promise<Sent> {
  try {
    const { data, error, response } = await client.POST(
      GENERAL as "/api/v1/business/property/add",
      {
        body: body as never,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    const ok: unknown = data;
    if (response.ok) return { ok: true, data: isRow(ok) ? ok.data : null };
    return { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}
