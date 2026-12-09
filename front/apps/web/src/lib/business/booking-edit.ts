import type { BookingFull } from "./types";

/**
 * The "edit booking" dialog (new dates and the note) and the refund of the cancel dialog. Pure:
 * used by the dialogs and by their server actions. Backend (withunew-back):
 * - PUT  /business/reservation/update/:id   `{ from?, to?, note? }`; dates in the quote format
 *        (`Y-m-d` for days, `Y-m-d H:i:s` for hours, `to` = check-out); only reception bookings
 *        change dates (priced again, invoice updated); cancelled / ended bookings are refused
 * - POST /business/reservation/cancellation/:id/false `{ payment_methods: [{ id, amount, bank_id }] }`
 *        what is paid back (at most the received amount): the credit note of the invoice
 */

export type EditValues = { from: string; to: string; note: string };
export type EditInput = { from?: string; to?: string; note?: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Backend time `Y-m-d H:i:s` -> the value of a date (days) or datetime-local (hours) input. */
export function inputOf(value: string | null, hourly: boolean): string {
  if (!value) return "";
  return hourly ? value.slice(0, 16).replace(" ", "T") : value.slice(0, 10);
}

/** An input value -> the backend format; null when it is not one. */
export function backendOf(value: string, hourly: boolean): string | null {
  if (hourly) return DAY_TIME.test(value) ? `${value.replace("T", " ")}:00` : null;
  return DAY.test(value) ? value : null;
}

/** The values the dialog opens with. */
export function editValuesOf(
  booking: Pick<BookingFull, "checkIn" | "checkOut" | "rentType" | "notes">,
): EditValues {
  const hourly = booking.rentType === "hour";
  return {
    from: inputOf(booking.checkIn, hourly),
    to: inputOf(booking.checkOut, hourly),
    note: booking.notes[0] ?? "",
  };
}

export type EditProblem = "from" | "to" | "order" | null;

/**
 * Body of the update: only what changed (a note alone never prices the booking again), or the
 * field with a problem.
 */
export function editBody(
  start: EditValues,
  values: EditValues,
  hourly: boolean,
  datesAllowed: boolean,
): { body: EditInput } | { problem: Exclude<EditProblem, null> } {
  const body: EditInput = {};
  const moved = datesAllowed && (values.from !== start.from || values.to !== start.to);
  if (moved) {
    const from = backendOf(values.from, hourly);
    const to = backendOf(values.to, hourly);
    if (!from) return { problem: "from" };
    if (!to) return { problem: "to" };
    if (values.to <= values.from) return { problem: "order" };
    body.from = from;
    body.to = to;
  }
  if (values.note.trim() !== start.note.trim()) body.note = values.note.trim().slice(0, 5000);
  return { body };
}

export type RefundInput = { methodId: string; bankId: string; amount: string };

const MONEY = /^\d{1,9}(\.\d{1,2})?$/;

/**
 * The refund lines of a cancel: one line (method, amount, bank) when something is paid back,
 * none for 0. Null when the amount is not a number between 0 and what was received.
 */
export function refundLines(
  refund: RefundInput | null,
  received: number,
): { id: string; amount: number; bank_id?: string }[] | null {
  if (!refund) return [];
  const text = refund.amount.trim();
  if (!MONEY.test(text)) return null;
  const amount = Number(text);
  if (amount > received) return null;
  if (amount === 0) return [];
  if (!refund.methodId) return null;
  return [{ id: refund.methodId, amount, ...(refund.bankId ? { bank_id: refund.bankId } : {}) }];
}

/** Not cancelled and the check-out (app time, Riyadh) still ahead: the edit button shows. */
export function isEditable(
  booking: Pick<BookingFull, "status" | "checkOut">,
  now: number,
): boolean {
  if (booking.status === "cancel" || !booking.checkOut) return false;
  const end = Date.parse(`${booking.checkOut.slice(0, 19).replace(" ", "T")}+03:00`);
  return Number.isFinite(end) && end > now;
}

/** True when the refund cannot be sent as typed (the dialog shows its error while it is so). */
export const refundProblem = (refund: RefundInput, received: number): boolean =>
  refundLines(refund, received) === null;
