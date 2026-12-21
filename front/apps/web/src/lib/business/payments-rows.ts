import { isRow, str } from "./map";
import { amountOf, readableNumber } from "./promos";

/**
 * Rows of the customer payments page, from the backend JSON (snake_case, `YYYY-MM-DD` days,
 * amounts as `"10.00"`):
 * - customer-payments: `{ id, trx_ref, party, phone, description, amount_paid, remaining,
 *   method, status, booking_date }`
 * - customer-payments/:id: the same plus `{ transfer_reference, amount_word, total }`
 */

export const PAYMENT_STATUSES = ["paid", "partiallyPaid", "unpaid"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export type PaymentRow = {
  id: string;
  /** The readable transfer reference of the voucher (`PYT…`), shown under the "#" column. */
  trxRef: string | null;
  /** The customer who paid. */
  party: string | null;
  phone: string | null;
  description: string | null;
  amountPaid: number | null;
  remaining: number | null;
  /** The raw method name (`Cash`, `Bank`, `Network`, …); labelled in the UI. */
  method: string | null;
  status: PaymentStatus;
  /** `YYYY-MM-DD`, or null. */
  bookingDate: string | null;
};

export type PaymentDetails = PaymentRow & {
  transferReference: string | null;
  amountWord: string | null;
  /** Paid + remaining, for the progress bar. */
  total: number | null;
};

const day = (value: unknown) => {
  const text = str(value);
  return text && /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : null;
};

const statusOf = (value: unknown): PaymentStatus =>
  (PAYMENT_STATUSES as readonly string[]).includes(str(value) ?? "")
    ? (value as PaymentStatus)
    : "paid";

export function toPaymentRow(raw: unknown): PaymentRow | null {
  if (!isRow(raw) || !str(raw.id)) return null;
  return {
    id: String(raw.id),
    trxRef: readableNumber(raw.trx_ref),
    party: str(raw.party),
    phone: str(raw.phone),
    description: str(raw.description),
    amountPaid: amountOf(raw.amount_paid),
    remaining: amountOf(raw.remaining),
    method: str(raw.method),
    status: statusOf(raw.status),
    bookingDate: day(raw.booking_date),
  };
}

export function toPaymentDetails(raw: unknown): PaymentDetails | null {
  const row = toPaymentRow(raw);
  if (!row || !isRow(raw)) return null;
  return {
    ...row,
    transferReference: str(raw.transfer_reference),
    amountWord: str(raw.amount_word),
    total: amountOf(raw.total),
  };
}
