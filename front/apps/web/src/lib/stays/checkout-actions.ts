"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { env } from "@/env";
import { ordinaryClient, RESERVATIONS } from "@/lib/account/data";
import { send } from "@/lib/business/bookings-backend";
import { isRow, str } from "@/lib/business/map";
import { isUuid } from "@/lib/business/query";
import {
  checkGift,
  COUPON_MAX,
  isPayChoice,
  isPayReturn,
  myBookingsReturnUrl,
  NOTE_MAX,
  paymentReturnUrl,
  problemOf,
  receivedAmountOf,
  safeCheckoutUrl,
  toCheckoutQuote,
  type BookingProblem,
  type CheckoutQuote,
  type GiftInput,
  type PayChoice,
  type PayReturn,
} from "./checkout";
import type { RentMode } from "./stay-details";

/**
 * Server actions of the checkout page, the result pages and "ادفع الآن". Each one calls the
 * backend with the signed-in ordinary user's token, so it only ever books, gifts or pays the
 * user's own reservations (routes in ./checkout.ts).
 */

const localeOf = (value: unknown): Locale => (isLocale(value) ? value : defaultLocale);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_HOUR = /^\d{4}-\d{2}-\d{2} \d{2}:00:00$/;
const count = (v: unknown, min: number) =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= 99 ? (v as number) : null;

export type Problem = { problem: BookingProblem | "invalid"; message?: string };

export type CheckoutQuoteInput = {
  locale: string;
  unitId: string;
  mode: RentMode;
  from: string;
  to: string;
  adults: number;
  children: number;
  services: string[];
  /** The coupon to apply (null: none). */
  coupon: string | null;
};

export type CheckoutQuoteResult = { ok: true; quote: CheckoutQuote } | ({ ok: false } & Problem);

/** The quote of the checkout (with the coupon when given), as a price snapshot of the user. */
export async function quoteCheckoutAction(input: CheckoutQuoteInput): Promise<CheckoutQuoteResult> {
  const pattern = input.mode === "hour" ? DATE_HOUR : DAY;
  const adults = count(input.adults, 1);
  const children = count(input.children, 0);
  const services = Array.isArray(input.services) ? input.services : [];
  const coupon = typeof input.coupon === "string" ? input.coupon.trim() : "";
  if (
    !isUuid(String(input.unitId)) ||
    (input.mode !== "day" && input.mode !== "hour") ||
    typeof input.from !== "string" ||
    typeof input.to !== "string" ||
    !pattern.test(input.from) ||
    !pattern.test(input.to) ||
    input.to <= input.from ||
    adults === null ||
    children === null ||
    services.length > 20 ||
    !services.every((id) => typeof id === "string" && isUuid(id)) ||
    coupon.length > COUPON_MAX
  ) {
    return { ok: false, problem: "invalid" };
  }
  const client = await ordinaryClient(localeOf(input.locale));
  if (!client) return { ok: false, problem: "session" };
  const sent = await send(client, "POST", `${RESERVATIONS}/CalculateTheReservationPrice`, {
    reservation_source: "with_u",
    status: input.mode,
    unit_ids: [input.unitId],
    additional_services: services,
    from: input.from,
    to: input.to,
    escorts: adults,
    escorts_child: children,
    ...(coupon ? { code_coupon: coupon } : {}),
  });
  if (!sent.ok) return { ok: false, ...problemOf(sent.status, sent.body) };
  const quote = toCheckoutQuote(sent.data);
  return quote ? { ok: true, quote } : { ok: false, problem: "unavailable" };
}

export type BookInput = {
  locale: string;
  snapshotId: string;
  adults: number;
  children: number;
  /** Instant units: deposit or full; null for a unit that books on request. */
  pay: PayChoice | null;
  note: string;
  gift: GiftInput | null;
};

export type BookResult =
  | {
      ok: true;
      reservationId: string;
      /** The provider's page to open (instant units); null for a request. */
      checkoutUrl: string | null;
      /** The booking exists but the gift could not be saved: the backend's text. */
      giftProblem?: Problem;
    }
  | ({ ok: false } & Problem);

/**
 * "دفع" / "طلب حجز": books the quote (`add`), then gives it to the other person when the gift form
 * is filled (`bookingGift`). An instant booking comes back with the provider's checkout page, whose
 * return URL is the payment result page.
 */
export async function bookStayAction(input: BookInput): Promise<BookResult> {
  const locale = localeOf(input.locale);
  const adults = count(input.adults, 1);
  const children = count(input.children, 0);
  const note = typeof input.note === "string" ? input.note.trim() : "";
  const gift = input.gift ? checkGift(input.gift) : null;
  if (
    !isUuid(String(input.snapshotId)) ||
    adults === null ||
    children === null ||
    (input.pay !== null && !isPayChoice(input.pay)) ||
    note.length > NOTE_MAX ||
    (gift && !gift.ok)
  ) {
    return { ok: false, problem: "invalid" };
  }
  const client = await ordinaryClient(locale);
  if (!client) return { ok: false, problem: "session" };
  const sent = await send(client, "POST", `${RESERVATIONS}/add`, {
    reservationPrice_id: input.snapshotId,
    escorts: adults,
    escorts_child: children,
    received_amount_tenant: receivedAmountOf(input.pay),
    ...(note ? { note } : {}),
    ...(input.pay ? { return_url: paymentReturnUrl(env().APP_URL, locale, input.pay) } : {}),
  });
  if (!sent.ok) return { ok: false, ...problemOf(sent.status, sent.body) };
  const data = isRow(sent.data) ? sent.data : {};
  const reservationId = str(data.id);
  if (!reservationId) return { ok: false, problem: "unavailable" };
  const checkoutUrl = isRow(data.payment) ? safeCheckoutUrl(data.payment.checkout_url) : null;
  if (input.pay && !checkoutUrl) return { ok: false, problem: "gateway" };

  if (gift?.ok) {
    const gifted = await send(client, "POST", `${RESERVATIONS}/bookingGift`, {
      id: reservationId,
      ...gift.body,
    });
    if (!gifted.ok) {
      return {
        ok: true,
        reservationId,
        checkoutUrl,
        giftProblem: problemOf(gifted.status, gifted.body),
      };
    }
  }
  return { ok: true, reservationId, checkoutUrl };
}

export type PayResult = { ok: true; checkoutUrl: string } | ({ ok: false } & Problem);

/**
 * "ادفع الآن" (My Bookings) and "حاول مرة أخرى" (failed payment): opens a new online payment of a
 * booking that waits for it (`complete`), the deposit or the full amount. The provider sends the
 * guest back to the result page, or to My Bookings (its result window) when paid from there.
 */
export async function payBookingAction(input: {
  locale: string;
  reservationId: string;
  pay: PayChoice;
  /** Default: the result page. */
  back?: PayReturn;
}): Promise<PayResult> {
  const locale = localeOf(input.locale);
  const back = input.back ?? "result";
  if (!isUuid(String(input.reservationId)) || !isPayChoice(input.pay) || !isPayReturn(back)) {
    return { ok: false, problem: "invalid" };
  }
  const client = await ordinaryClient(locale);
  if (!client) return { ok: false, problem: "session" };
  const returnUrl = (back === "bookings" ? myBookingsReturnUrl : paymentReturnUrl)(
    env().APP_URL,
    locale,
    input.pay,
  );
  const sent = await send(client, "PUT", `${RESERVATIONS}/complete/${input.reservationId}`, {
    received_amount_tenant: input.pay === "full",
    return_url: returnUrl,
  });
  if (!sent.ok) return { ok: false, ...problemOf(sent.status, sent.body) };
  const checkoutUrl = isRow(sent.data) ? safeCheckoutUrl(sent.data.checkout_url) : null;
  return checkoutUrl ? { ok: true, checkoutUrl } : { ok: false, problem: "gateway" };
}
