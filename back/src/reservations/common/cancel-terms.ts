const DAY_MS = 86_400_000;

/** The cancellation rule of a lessor's terms. */
export interface CancelTerms {
  numberCancellationDays: boolean;
  numberCancellationDaysValue: number;
}

/** Whole days from `today` to `startDay` (both `Y-m-d`). */
export function daysUntil(startDay: string, today: string): number {
  return Math.round(
    (Date.parse(`${startDay}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      DAY_MS,
  );
}

/**
 * The old `can_cancel` of a reservation in a list: not after the start day, and not inside
 * the lessor's "no cancellation in the last N days" window.
 */
export function canCancel(
  status: string,
  startDay: string | null,
  today: string,
  terms: CancelTerms | null,
): boolean {
  if (status === 'cancel' || !startDay || startDay <= today) {
    return false;
  }
  const blocked =
    terms?.numberCancellationDays &&
    daysUntil(startDay, today) < terms.numberCancellationDaysValue;
  return !blocked;
}
