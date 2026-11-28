import { daysUntil, type CancelTerms } from '../common/cancel-terms';

export interface CancellationFacts {
  status: string;
  source: 'with_u' | 'reception';
  /** Start day of the reservation (`Y-m-d`). */
  startDay: string;
  today: string;
  terms: CancelTerms | null;
  /** The caller asks the lessor to cancel (true) or cancels now (false). */
  isRequest: boolean;
  actor: 'business' | 'ordinary';
}

/** Why a reservation cannot be cancelled now (the texts of the old `CancellationRequest`), or null. */
export function cancellationBlocker(facts: CancellationFacts): string | null {
  if (facts.today >= facts.startDay) {
    return 'The reservation date has passed and cannot be canceled.';
  }
  if (facts.status !== 'accept') {
    return null;
  }
  const days = facts.terms?.numberCancellationDaysValue ?? 0;
  if (
    facts.terms?.numberCancellationDays &&
    daysUntil(facts.startDay, facts.today) < days
  ) {
    return `The reservation cannot be canceled as it violates the lessor's terms and conditions. Cancellations are not allowed ${days} days before the booking start date.`;
  }
  if (!facts.isRequest && facts.source === 'with_u') {
    return 'You need to submit a cancellation request to cancel this reservation.';
  }
  if (facts.source === 'reception' && facts.actor === 'ordinary') {
    return 'This reservation cannot be canceled online as it was made through reception. Please visit the reception desk to cancel it.';
  }
  return null;
}
