/**
 * «قيّم إقامتك» (the guest rates a finished booking's unit and host, once per booking).
 *
 * A booking is finished when it is confirmed (`accept`) and its check-out time has passed: the
 * same "over" rule as the lessor's booking edit (reservation-edit.service.ts) and the web's.
 * It can be reviewed when it is finished, not reviewed yet, and still has a lessor and a unit.
 */
export interface ReviewableBooking {
  status: string;
  to: Date | null;
  /** The lessor (host). */
  userId: string | null;
}

export function hasStayEnded(
  booking: Pick<ReviewableBooking, 'status' | 'to'>,
  now = new Date(),
): boolean {
  return (
    booking.status === 'accept' &&
    booking.to !== null &&
    booking.to.getTime() <= now.getTime()
  );
}

/** `reviewed` and `can_review` of the guest's booking answers (list and details). */
export function reviewFlags(
  booking: ReviewableBooking,
  reviewed: boolean,
  hasUnit: boolean,
  now = new Date(),
): { reviewed: boolean; can_review: boolean } {
  return {
    reviewed,
    can_review:
      !reviewed &&
      hasUnit &&
      booking.userId !== null &&
      hasStayEnded(booking, now),
  };
}
