import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { ordinaryClient, RESERVATIONS } from "@/lib/account/data";
import { getData } from "@/lib/business/data";
import { isUuid } from "@/lib/business/query";
import { toPaymentState, toResultBooking, type PaymentState, type ResultBooking } from "./checkout";

/**
 * Reads of the "request sent" and payment result pages, with the signed-in ordinary user's token
 * (another user's booking or payment is "not found": the backend answers 404).
 */

export type ResultBookingRead =
  { state: "ok"; booking: ResultBooking } | { state: "not_found" } | { state: "error" };

/** GET ordinaries/reservation/:id. Cached per request. */
export const getResultBooking = cache(
  async (locale: Locale, id: string): Promise<ResultBookingRead> => {
    if (!isUuid(id)) return { state: "not_found" };
    const client = await ordinaryClient(locale);
    if (!client) return { state: "error" };
    const result = await getData(client, `${RESERVATIONS}/${id}`, "");
    if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
    const booking = toResultBooking(result.data, locale);
    return booking ? { state: "ok", booking } : { state: "not_found" };
  },
);

/**
 * GET ordinaries/reservation/payments/:id: the payment; `missing` for an unknown id or another
 * user's payment, `error` when the backend cannot be read (the page then asks again).
 */
export async function getPaymentState(
  locale: Locale,
  id: string,
): Promise<PaymentState | "missing" | "error"> {
  if (!isUuid(id)) return "missing";
  const client = await ordinaryClient(locale);
  if (!client) return "error";
  const result = await getData(client, `${RESERVATIONS}/payments/${id}`, "");
  if (!result.ok) return result.status === 404 ? "missing" : "error";
  return toPaymentState(result.data) ?? "missing";
}
