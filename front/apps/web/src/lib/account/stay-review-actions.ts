"use server";

import { defaultLocale, isLocale } from "@withu/i18n";
import { failureOf, send } from "@/lib/business/bookings-backend";
import { isRow, str } from "@/lib/business/map";
import { isUuid } from "@/lib/business/query";
import { ordinaryClient, RESERVATIONS } from "./data";
import { checkStayReview, type StayReviewResult, type StayReviewValues } from "./stay-review";

/**
 * «ارسال» of the «قيّم إقامتك» window: the unit's and the host's review of one of the signed-in
 * user's bookings, with the user's token (the backend refuses another user's booking, a booking
 * that is not finished and a second review). Checked here first, like the window does.
 */
export async function reviewMyStayAction(
  locale: string,
  id: string,
  values: StayReviewValues,
): Promise<StayReviewResult> {
  if (!isUuid(id)) return { ok: false, error: "not_found" };
  const checked = checkStayReview(values);
  if (!checked.ok) return { ok: false, error: "invalid", missing: checked.missing };
  const client = await ordinaryClient(isLocale(locale) ? locale : defaultLocale);
  if (!client) return { ok: false, error: "session" };
  const sent = await send(client, "POST", `${RESERVATIONS}/${id}/review`, checked.body);
  if (sent.ok) return { ok: true };
  // Already reviewed (another tab, or sent twice): the backend's translated text.
  if (sent.status === 409) {
    const message = isRow(sent.body) ? str(sent.body.message) : null;
    return { ok: false, error: "already", ...(message ? { message } : {}) };
  }
  const failure = failureOf(sent.status, sent.body);
  return { ok: false, error: failure.error, ...(failure.message && { message: failure.message }) };
}
