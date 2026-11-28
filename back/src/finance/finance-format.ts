import type Decimal from 'decimal.js';

/** A MySQL `decimal(_, 2)` column without a cast: always two decimals, as text. */
export const fixed2 = (value: Decimal.Value | { toString(): string }): string =>
  Number(value.toString()).toFixed(2);

/** The lessor payment status texts of the old enum column. */
export const LESSOR_PAYMENT_STATUS = {
  paid_in_full: 'Paid in Full',
  partially_paid: 'Partially Paid',
} as const;

export type LessorPaymentStatusKey = keyof typeof LESSOR_PAYMENT_STATUS;

export const lessorStatusKey = (
  text: string,
): LessorPaymentStatusKey | undefined =>
  (Object.keys(LESSOR_PAYMENT_STATUS) as LessorPaymentStatusKey[]).find(
    (key) => LESSOR_PAYMENT_STATUS[key] === text,
  );
