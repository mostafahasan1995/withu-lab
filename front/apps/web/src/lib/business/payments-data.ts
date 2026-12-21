import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData } from "./data";
import {
  paymentPaths,
  paymentsListQuery,
  type PaymentFilters,
  type PaymentsResult,
} from "./payments";
import {
  toPaymentDetails,
  toPaymentRow,
  type PaymentDetails,
  type PaymentRow,
} from "./payments-rows";
import { promoPageOf } from "./promos";
import { isUuid } from "./query";

/**
 * The customer payments list and one payment, read with the signed-in owner's token (routes in
 * ./payments.ts). View only — there is no write path on this page.
 */

/** The owner's customer payments ("المدفوعات"); the error state when the backend cannot be read. */
export async function getPaymentsList(
  locale: Locale,
  f: PaymentFilters,
): Promise<PaymentsResult<PaymentRow>> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, paymentPaths.list, paymentsListQuery(f));
  const page = result.ok ? promoPageOf(result.data, toPaymentRow) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

export type PaymentResult =
  | { state: "ok"; payment: PaymentDetails }
  | { state: "not_found" }
  | { state: "error" };

/** One payment of the owner (the backend answers an empty `data` for another owner's id). */
export const getPayment = cache(
  async (locale: Locale, id: string): Promise<PaymentResult> => {
    if (!isUuid(id)) return { state: "not_found" };
    const client = await businessClient(locale);
    if (!client) return { state: "error" };
    const result = await getData(client, `${paymentPaths.list}/${id}`, "");
    if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
    const payment = toPaymentDetails(result.data);
    return payment ? { state: "ok", payment } : { state: "not_found" };
  },
);
