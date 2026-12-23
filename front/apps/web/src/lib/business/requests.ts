import type { BookingRow } from "./types";

/**
 * Booking requests of the owner (design A-12): a booking "بالانتظار" (`pending`) is a request the
 * owner accepts ("قبول": it then waits 24 hours for the guest's payment) or refuses ("رفض": the
 * cancellation, with an optional reason). Server actions: ./bookings-actions.ts.
 */

/** Longest reason sent with a refusal. */
export const REFUSAL_REASON_MAX = 500;

/** Only a request that still waits for the owner can be accepted or refused. */
export const isOpenRequest = (b: Pick<BookingRow, "status">) => b.status === "pending";

/** What the accept / refuse dialogs show of the booking. */
export type RequestSummary = Pick<
  BookingRow,
  "id" | "code" | "guest" | "checkIn" | "checkOut" | "amount"
> & { hourly?: boolean };

/**
 * Why the backend refused a refusal (the cancellation's English texts), for the dialog's own text;
 * the accept refusals come translated from the backend.
 */
export const REFUSE_PROBLEMS = ["passed", "already_cancelled"] as const;
export type RefuseProblem = (typeof REFUSE_PROBLEMS)[number];

export function refuseProblemOf(message: string | undefined): RefuseProblem | null {
  if (!message) return null;
  if (/date has passed/i.test(message)) return "passed";
  if (/already been canceled/i.test(message)) return "already_cancelled";
  return null;
}
