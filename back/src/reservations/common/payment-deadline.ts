import type { Prisma } from '../../generated/prisma/client';

/**
 * The payment deadline of a reservation that waits for its payment (`payment_pending`), in one
 * place: how long the tenant has, when the time starts, and which bookings are overdue.
 *
 * - The time starts when the booking starts to wait for its payment: when the lessor accepts a
 *   request, or when an instant booking is made without its payment (`payment_due_at`).
 * - Rows from before `payment_due_at` existed count from their creation.
 */

/** Hours the tenant has to pay before the booking is cancelled. */
export const UNPAID_HOURS = 24;

const HOUR_MS = 3_600_000;

/** The deadline of a booking that starts to wait for its payment at `start`. */
export const paymentDueFrom = (start: Date): Date =>
  new Date(start.getTime() + UNPAID_HOURS * HOUR_MS);

interface Waiting {
  status: string;
  paymentDueAt: Date | null;
  createdAt: Date;
}

/** When the booking must be paid by; null when it does not wait for a payment. */
export function paymentDeadlineOf(reservation: Waiting): Date | null {
  if (reservation.status !== 'payment_pending') return null;
  return reservation.paymentDueAt ?? paymentDueFrom(reservation.createdAt);
}

/** Whole seconds left until the deadline at `now` (0 once it passed); null without one. */
export function secondsLeft(
  reservation: Waiting,
  now = new Date(),
): number | null {
  const due = paymentDeadlineOf(reservation);
  return due
    ? Math.max(0, Math.floor((due.getTime() - now.getTime()) / 1000))
    : null;
}

/** Bookings still waiting for their payment whose deadline is `now` or earlier. */
export function overdueWhere(now: Date): Prisma.ReservationWhereInput {
  return {
    status: 'payment_pending',
    deletedAt: null,
    OR: [
      { paymentDueAt: { lte: now } },
      {
        paymentDueAt: null,
        createdAt: { lte: new Date(now.getTime() - UNPAID_HOURS * HOUR_MS) },
      },
    ],
  };
}

/** Whether a booking is overdue at `now` (the same rule as `overdueWhere`). */
export function isOverdue(reservation: Waiting, now: Date): boolean {
  const due = paymentDeadlineOf(reservation);
  return due !== null && due.getTime() <= now.getTime();
}
