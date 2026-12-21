"use server";

import { defaultLocale, isLocale } from "@withu/i18n";
import { redirect } from "next/navigation";
import {
  ACCOUNTING_BACKEND_FIELDS,
  hexToColor,
  parseAccountingForm,
  SIGNATURE_MAX_BYTES,
  SIGNATURE_TYPES,
  type AccountingState,
} from "./accounting-settings";
import { PAYMENT_ACCOUNTS_UPDATE, POLICY, sendGeneral } from "./accounting-settings-data";
import { businessClient } from "./data";
import { sendData } from "./properties-data";
import { backendFailure } from "./properties-form";
import { accountingRoutes } from "./routes";

/**
 * Saves the whole accounting-settings page with one button: the general settings (multipart, so
 * the signature file is included), then the sale/return policy, then the payment-method accounts.
 * On success it redirects back with `?saved=1`, where the page reads the stored values again.
 */
export async function saveAccountingSettingsAction(
  prev: AccountingState,
  form: FormData,
): Promise<AccountingState> {
  const raw = form.get("locale");
  const locale = isLocale(raw) ? raw : defaultLocale;
  const seq = (prev.seq ?? 0) + 1;

  const parsed = parseAccountingForm(form);
  if (!parsed.ok) return { ...parsed.state, seq };

  // Kept values to redraw the form after an error.
  const formValues = {
    accountingManager: parsed.general.manager,
    documentColor: parsed.general.color,
    salesPolicy: parsed.general.policy,
    ...Object.fromEntries(parsed.payments.map((p) => [`account_${p.id}`, p.account_id])),
  };

  const signature = form.get("signature");
  const hasSignature = signature instanceof File && signature.size > 0;
  if (hasSignature) {
    if (!SIGNATURE_TYPES.includes(signature.type)) {
      return {
        error: "invalid",
        fieldErrors: { signature: { code: "photo_type" } },
        values: formValues,
        seq,
      };
    }
    if (signature.size > SIGNATURE_MAX_BYTES) {
      return {
        error: "invalid",
        fieldErrors: { signature: { code: "photo_size" } },
        values: formValues,
        seq,
      };
    }
  }

  const client = await businessClient(locale);
  if (!client) return { error: "session", values: formValues, seq };

  // 1) Documents card (multipart).
  const general = new FormData();
  general.set("accounting_manager", parsed.general.manager);
  general.set("document_header_footer_color", hexToColor(parsed.general.color));
  if (hasSignature) general.set("signature", signature);
  const sentGeneral = await sendGeneral(client, general);
  if (!sentGeneral.ok) {
    return {
      ...backendFailure(sentGeneral.status, sentGeneral.body, ACCOUNTING_BACKEND_FIELDS),
      values: formValues,
      seq,
    };
  }

  // 2) Sale/return policy card.
  const sentPolicy = await sendData(client, "POST", POLICY, {
    sales_and_return_policy: parsed.general.policy,
  });
  if (!sentPolicy.ok) {
    return {
      ...backendFailure(sentPolicy.status, sentPolicy.body, ACCOUNTING_BACKEND_FIELDS),
      values: formValues,
      seq,
    };
  }

  // 3) Payment accounts card (only methods with a chosen account).
  if (parsed.payments.length) {
    const sentPayments = await sendData(client, "PUT", PAYMENT_ACCOUNTS_UPDATE, {
      payment_account: parsed.payments,
    });
    if (!sentPayments.ok) {
      return {
        ...backendFailure(sentPayments.status, sentPayments.body, ACCOUNTING_BACKEND_FIELDS),
        values: formValues,
        seq,
      };
    }
  }

  redirect(`/${locale}${accountingRoutes.accountingSettings}?saved=1`);
}
