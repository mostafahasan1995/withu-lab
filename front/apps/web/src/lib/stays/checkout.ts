import type { Locale } from "@withu/i18n";
import { payOptionsOf, payUnitOf, type PayOptions, type PayUnit } from "@/lib/account/bookings";
import { isRow, num, obj, str, toBookingFull } from "@/lib/business/map";
import type { BookingFull, BookingStatus } from "@/lib/business/types";
import { unitCoverOf } from "@/lib/media";
import { toStayQuote, type BookingChoice, type QuoteLine, type RentMode } from "./stay-details";

/**
 * The checkout page (/[locale]/stays/[id]/checkout), the "request sent" and payment result pages
 * (/[locale]/booking/requested, /[locale]/booking/payment) and "ادفع الآن" of My Bookings: view
 * models built from the backend answers and the rules of these pages. Pure (no fetching):
 * ./checkout-data.ts reads the backend, ./checkout-actions.ts writes to it.
 *
 * Backend routes (ordinary user token; each one only reads or changes the user's own data):
 * - POST ordinaries/reservation/CalculateTheReservationPrice   the quote (+ `code_coupon`)
 * - POST ordinaries/reservation/add                            `{reservationPrice_id, escorts,
 *        escorts_child, received_amount_tenant (0 request, 1 deposit, 2 full), note, return_url}`
 * - POST ordinaries/reservation/bookingGift                    `{id, username, company_name, phone,
 *        identity_residence}` after `add`
 * - PUT  ordinaries/reservation/complete/:id                   `{received_amount_tenant, return_url}`
 * - GET  ordinaries/reservation/payments/:paymentId            the payment the result page waits on
 * - GET  ordinaries/reservation/:id                            the booking of the result pages
 */

type Row = Record<string, unknown>;
const list = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);
const cents = (n: number) => Math.round(n * 100) / 100;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_HOUR = /^(\d{4}-\d{2}-\d{2}) (\d{2}):00:00$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* ---------- the checkout query ---------- */

/** What the checkout books: the stay page's choice, as its link carries it. */
export type CheckoutChoice = {
  mode: RentMode;
  /** `YYYY-MM-DD` (day) or `YYYY-MM-DD HH:00:00` (hour), as the quote route takes them. */
  from: string;
  to: string;
  adults: number;
  children: number;
  /** Optional services the guest picked (the required ones are always in the quote). */
  services: string[];
};

type Query = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const guests = (v: string, min: number) => {
  const n = /^\d{1,2}$/.test(v) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= min ? n : null;
};

/**
 * `?mode=day|hour&from=&to=&adults=&children=&services=a,b` (see `checkoutHref`) -> the choice;
 * null when the link is not usable (the page then sends the guest back to the stay page).
 */
export function parseCheckout(query: Query): CheckoutChoice | null {
  const mode = one(query.mode);
  const from = one(query.from);
  const to = one(query.to);
  const adults = guests(one(query.adults), 1);
  const children = guests(one(query.children) || "0", 0);
  const services = one(query.services)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const pattern = mode === "hour" ? DATE_HOUR : DAY;
  if (
    (mode !== "day" && mode !== "hour") ||
    !pattern.test(from) ||
    !pattern.test(to) ||
    to <= from ||
    adults === null ||
    children === null ||
    services.length > 20 ||
    !services.every((id) => UUID.test(id))
  ) {
    return null;
  }
  return { mode, from, to, adults, children, services: [...new Set(services)] };
}

/** The choice in the stay page's shape (for the editor's pickers): hours as numbers, 24 = midnight. */
export function toBookingChoice(c: CheckoutChoice): BookingChoice {
  if (c.mode === "day") {
    return { ...c, startHour: null, endHour: null };
  }
  const start = DATE_HOUR.exec(c.from);
  const end = DATE_HOUR.exec(c.to);
  const day = start?.[1] ?? null;
  const endHour = end ? (end[1] === day ? Number(end[2]) : 24) : null;
  return {
    mode: "hour",
    from: day,
    to: null,
    startHour: start ? Number(start[2]) : null,
    endHour,
    adults: c.adults,
    children: c.children,
    services: c.services,
  };
}

/* ---------- the quote ---------- */

export type CheckoutService = { name: string; amount: number; required: boolean };

/**
 * The checkout's price, its lines in the backend's order: nights (or hours), the automatic
 * discounts, the extra services (added after the discounts), the coupon, the WithU fee, VAT and the
 * total (`final_price`). The refundable insurance is not in the total and is not paid online.
 */
export type CheckoutQuote = {
  snapshotId: string | null;
  rent: Exclude<QuoteLine, { kind: "service" }>[];
  /** Offers, deals, long stay, new property: a positive amount. */
  discount: number;
  services: CheckoutService[];
  couponCode: string | null;
  /** Coupon discount, positive (0 without a coupon). */
  coupon: number;
  fee: number;
  feePercent: number;
  vat: number;
  vatPercent: number;
  total: number;
  /** Refundable insurance of the host (0: none); shown under the total, never in it. */
  insurance: number;
  /** Paid online when the guest pays the deposit (`partial_amount`); null when the unit has none. */
  deposit: number | null;
  /** Left after the deposit, paid to the host on arrival (`balance`). */
  balance: number;
};

/** `CalculateTheReservationPrice` `data` -> the checkout's price; null when it is not one. */
export function toCheckoutQuote(data: unknown): CheckoutQuote | null {
  const base = toStayQuote(data);
  if (!base || !isRow(data)) return null;
  const units = list(data.details_unit_prices);
  let discount = 0;
  let coupon = 0;
  const services: CheckoutService[] = [];
  for (const unit of units) {
    discount += (num(unit.total_unit_price_before) ?? 0) - (num(unit.total_unit_price_after) ?? 0);
    coupon += (num(unit.total_unit_price) ?? 0) - (num(unit.price_after_coupon) ?? 0);
    for (const service of list(unit.services)) {
      services.push({
        name: str(service.name) ?? "",
        amount: num(service.price) ?? 0,
        required: service.required === 1 || service.required === true,
      });
    }
  }
  const depositPercent = num(units[0]?.deposit) ?? 0;
  const id = data.reservation_price_id;
  return {
    snapshotId: typeof id === "string" ? id : null,
    rent: base.lines.filter(
      (line): line is Exclude<QuoteLine, { kind: "service" }> => line.kind !== "service",
    ),
    discount: Math.max(0, cents(discount)),
    services,
    couponCode: str(data.code_coupon),
    coupon: Math.max(0, cents(coupon)),
    fee: base.fee,
    feePercent: base.feePercent,
    vat: base.vat,
    vatPercent: base.vatPercent,
    total: base.total,
    insurance: Math.max(0, num(data.insurance) ?? 0),
    deposit: depositPercent > 0 ? base.now : null,
    balance: base.later,
  };
}

/* ---------- paying ---------- */

/** What the guest pays online now: the deposit (the rest to the host on arrival) or everything. */
export type PayChoice = "deposit" | "full";
export const isPayChoice = (v: unknown): v is PayChoice => v === "deposit" || v === "full";

/** `received_amount_tenant` of `add`: 1 deposit, 2 full; 0 for a request (nothing paid now). */
export const receivedAmountOf = (choice: PayChoice | null) =>
  choice === null ? 0 : choice === "full" ? 2 : 1;

/** Where the payment provider sends the guest back (the backend adds the ids to the query). */
export const paymentReturnUrl = (appUrl: string, locale: string, choice: PayChoice) =>
  `${appUrl.replace(/\/+$/, "")}/${locale}/booking/payment?choice=${choice}`;

/**
 * Where a payment opened from My Bookings ("ادفع الآن", or "إعادة المحاولة" of its window) comes
 * back: My Bookings, which shows the result in a window (owner decision: a new booking from the
 * stay page keeps the full result page).
 */
export const myBookingsReturnUrl = (appUrl: string, locale: string, choice: PayChoice) =>
  `${appUrl.replace(/\/+$/, "")}/${locale}/account/bookings?choice=${choice}`;

/** Where the guest comes back to after paying: the result page, or the My Bookings window. */
export type PayReturn = "result" | "bookings";
export const isPayReturn = (v: unknown): v is PayReturn => v === "result" || v === "bookings";

/** Only an http(s) checkout page of the provider is opened. */
export function safeCheckoutUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/* ---------- problems ---------- */

/**
 * Why the backend refused a quote, a booking or a payment, for the page's own texts:
 * - `coupon`: the coupon is unknown, used up or expired ("الكوبون لم يعد متاحًا");
 * - `expired`: the price snapshot is over 30 minutes old, or an offer / deal of it ended
 *   ("تحديث السعر" quotes again);
 * - `taken`: someone else just booked these dates;
 * - `not_payable`: the booking no longer waits for its payment (paid, cancelled or ended);
 * - `gateway`: the payment provider did not answer (502);
 * - `session`, `rate_limited`, `unavailable` (no answer), `backend` (another refusal: its text).
 */
export type BookingProblem =
  | "coupon"
  | "expired"
  | "taken"
  | "not_payable"
  | "gateway"
  | "session"
  | "rate_limited"
  | "unavailable"
  | "backend";

const PROBLEM_TEXTS: [BookingProblem, RegExp][] = [
  ["coupon", /coupon is no longer available/i],
  ["expired", /price is no longer valid|(offer|deal)\(s\) are no longer available/i],
  // The backend answers a booked or blocked unit in the request language (validation
  // units_not_available / reservation_units_taken): the English text or the Arabic one.
  [
    "taken",
    /no longer available for reservation|غير متاحة للحجز في هذه الفترة|لم تعد متاحة للحجز في هذه التواريخ/i,
  ],
  ["not_payable", /no longer available for completion|completion is no longer possible/i],
];

/** A failed backend answer (status 0: no answer) -> the problem, with the backend's text. */
export function problemOf(
  status: number,
  body: unknown,
): { problem: BookingProblem; message?: string } {
  const message = isRow(body) ? (str(body.message) ?? undefined) : undefined;
  if (status === 0) return { problem: "unavailable" };
  if (status === 401 || status === 403) return { problem: "session" };
  if (status === 429) return { problem: "rate_limited" };
  if (status === 502) return { problem: "gateway" };
  if (status === 404) return { problem: "not_payable" };
  if (status === 400 || status === 422) {
    const known = PROBLEM_TEXTS.find(([, pattern]) => message && pattern.test(message));
    if (known) return { problem: known[0], message };
    return { problem: "backend", ...(message ? { message } : {}) };
  }
  return { problem: "unavailable" };
}

/* ---------- book for someone else ---------- */

/** "الحجز لشخص آخر": name and company optional; the phone and the ID / iqama number required. */
export type GiftInput = { name: string; company: string; phone: string; identity: string };
export type GiftField = "phone" | "identity";
export const GIFT_MAX = 100;

/**
 * Checks the gift form. The phone is a Saudi mobile typed after `+966` (`5XXXXXXXX`, a leading 0
 * is dropped) and is sent as `9665XXXXXXXX`, the ordinary accounts' phone format.
 */
export function checkGift(
  input: GiftInput,
):
  | { ok: true; body: Record<string, string> }
  | { ok: false; errors: Partial<Record<GiftField, "required" | "invalid">> } {
  const digits = input.phone.replace(/[\s-]/g, "").replace(/^0+/, "");
  const identity = input.identity.trim();
  const errors: Partial<Record<GiftField, "required" | "invalid">> = {};
  if (!digits) errors.phone = "required";
  else if (!/^5\d{8}$/.test(digits)) errors.phone = "invalid";
  if (!identity) errors.identity = "required";
  else if (identity.length > GIFT_MAX) errors.identity = "invalid";
  if (errors.phone || errors.identity) return { ok: false, errors };
  const name = input.name.trim().slice(0, GIFT_MAX);
  const company = input.company.trim().slice(0, GIFT_MAX);
  return {
    ok: true,
    body: {
      phone: `966${digits}`,
      identity_residence: identity,
      ...(name ? { username: name } : {}),
      ...(company ? { company_name: company } : {}),
    },
  };
}

/** Longest note to the host. */
export const NOTE_MAX = 1000;
/** Longest coupon code typed. */
export const COUPON_MAX = 50;

/* ---------- the result pages ---------- */

/** The booking as the result pages show it (GET ordinaries/reservation/:id). */
export type ResultBooking = BookingFull & {
  unitId: string | null;
  photo: string | null;
  hostName: string;
  /** What "ادفع الآن" / "إعادة المحاولة" can pay: the deposit (null without one) or everything. */
  pay: PayOptions | null;
  /** The unit as the pay window shows it. */
  unitCard: PayUnit | null;
};

/** `GET ordinaries/reservation/:id` `data` -> the result pages' booking; null when it is not one. */
export function toResultBooking(data: unknown, locale: Locale): ResultBooking | null {
  if (!isRow(data)) return null;
  const full = toBookingFull(data, locale);
  if (!full) return null;
  const unit = list(data.units)[0] ?? {};
  const host = obj(obj(data.property).user);
  return {
    ...full,
    unitId: str(unit.id),
    photo: unitCoverOf(unit),
    hostName: str(host.company_name) ?? str(host.username) ?? "",
    pay: payOptionsOf(data),
    unitCard: payUnitOf(data, locale),
  };
}

/** The payment the result page waits on (GET ordinaries/reservation/payments/:id). */
export type PaymentState = {
  id: string;
  status: "pending" | "paid" | "failed" | "cancelled";
  amount: number | null;
  failureReason: string | null;
};

export function toPaymentState(data: unknown): PaymentState | null {
  if (!isRow(data)) return null;
  const id = str(data.id);
  const status = data.status;
  if (
    !id ||
    !(status === "pending" || status === "paid" || status === "failed" || status === "cancelled")
  ) {
    return null;
  }
  return { id, status, amount: num(data.amount), failureReason: str(data.failure_reason) };
}

/**
 * What the result page shows: `success` once the booking is confirmed; `cancelled` when it was
 * cancelled (24 hours without payment, or by the host); `failed` when the payment failed or was
 * cancelled (the booking still waits: "حاول مرة أخرى"); `pending` while the provider has not
 * answered (the page asks again every few seconds).
 */
export type ResultState = "pending" | "success" | "failed" | "cancelled";

export function resultStateOf(
  booking: { status: BookingStatus },
  payment: PaymentState | null,
): ResultState {
  if (booking.status === "accept") return "success";
  if (booking.status === "cancel") return "cancelled";
  if (!payment) return "failed";
  if (payment.status === "failed" || payment.status === "cancelled") return "failed";
  return "pending";
}

/**
 * What the result page or window says for the booking and the payment read (`missing`: none or
 * another booking's; `error`: the backend could not be read, the page asks again).
 */
export function resultViewOf(
  booking: { status: BookingStatus },
  paid: PaymentState | "missing" | "error",
): ResultState | "requested" {
  if (booking.status === "pending") return "requested";
  if (paid === "error" && booking.status === "payment_pending") return "pending";
  return resultStateOf(booking, typeof paid === "object" ? paid : null);
}

/** The choice of a retry: the one in the return URL, else the one the failed amount shows. */
export function retryChoiceOf(
  query: string | null,
  payment: PaymentState | null,
  booking: Pick<ResultBooking, "price" | "pay">,
): PayChoice {
  const deposit = booking.pay?.deposit ?? null;
  if (isPayChoice(query)) return query === "deposit" && deposit === null ? "full" : query;
  if (deposit === null) return "full";
  return payment?.amount !== null &&
    payment?.amount !== undefined &&
    booking.price.final !== null &&
    payment.amount < booking.price.final
    ? "deposit"
    : "full";
}

/** Failure reasons the page names; anything else gets the general text. */
export const FAILURE_REASONS = ["checkout_failed", "amount_mismatch", "card_declined"] as const;
export type FailureReason = (typeof FAILURE_REASONS)[number];
export const failureReasonOf = (value: string | null): FailureReason | null =>
  (FAILURE_REASONS as readonly string[]).includes(value ?? "") ? (value as FailureReason) : null;

/** Hours a booking may wait for its payment before it is cancelled (backend `UNPAID_HOURS`). */
export const UNPAID_HOURS = 24;
/** How often the pending page asks again, and for how long. */
export const POLL_MS = 3000;
export const POLL_MAX = 60;
