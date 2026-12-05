"use server";

import { defaultLocale, isLocale } from "@withu/i18n";
import { businessClient } from "./data";
import {
  parsePriceForm,
  PRICE_BACKEND_FIELDS,
  priceFormErrors,
  updatePricesBody,
  type PriceErrors,
} from "./prices";
import { PRICES_API } from "./prices-data";
import { sendData } from "./properties-data";
import { backendFailure, type FieldError, type FormError } from "./properties-form";
import { isUuid } from "./query";

export type SavePricesResult =
  | { ok: true }
  | {
      ok: false;
      error: FormError;
      /** Backend text that matches no field (already in the request language). */
      message?: string;
      /** The form's own checks (should not happen: the page checks first). */
      errors?: PriceErrors;
      /** Backend texts by form field. */
      fieldErrors?: Record<string, FieldError>;
    };

/**
 * Saves one unit's prices: the browser sends the form (JSON) and the ids of every promotion it
 * showed; the action checks them again and sends one `updateUnitPrice` with the owner's token.
 */
export async function savePricesAction(form: FormData): Promise<SavePricesResult> {
  const raw = form.get("locale");
  const locale = isLocale(raw) ? raw : defaultLocale;
  const unitId = form.get("unitId");
  const state = form.get("form");
  const parsed = parsePriceForm(typeof state === "string" ? state : null);
  if (typeof unitId !== "string" || !isUuid(unitId) || !parsed) {
    return { ok: false, error: "invalid" };
  }
  const errors = priceFormErrors(parsed);
  if (Object.keys(errors).length > 0) return { ok: false, error: "invalid", errors };

  const client = await businessClient(locale);
  if (!client) return { ok: false, error: "session" };
  const sent = await sendData(
    client,
    "POST",
    `${PRICES_API}/updateUnitPrice/${unitId}`,
    updatePricesBody(parsed, Object.keys(parsed.promos)),
  );
  if (sent.ok) return { ok: true };
  const failure = backendFailure(sent.status, sent.body, PRICE_BACKEND_FIELDS);
  return {
    ok: false,
    error: failure.error ?? "backend",
    ...(failure.message ? { message: failure.message } : {}),
    ...(failure.fieldErrors ? { fieldErrors: failure.fieldErrors } : {}),
  };
}
