import Decimal from 'decimal.js';
import { MoneyInput, money, round2, sum } from '../../common/money';
import {
  ValidationFailedException,
  ValidationIssue,
} from '../../common/validation/validation-failed.exception';

export interface JournalLineInput {
  accountTreeId: string;
  debit: MoneyInput;
  credit: MoneyInput;
  comment?: string | null;
  costCenterId?: string | null;
}

/** A line as it is stored: both amounts rounded to the 2 decimals of the column. */
export interface NormalizedLine extends Omit<
  JournalLineInput,
  'debit' | 'credit'
> {
  debit: Decimal;
  credit: Decimal;
}

export const LINE_NEEDS_AMOUNT =
  'Each journal line must have either debit or credit.';
export const NOT_BALANCED = 'Total debit must equal total credit.';

const issue = (path: string, message: string): ValidationIssue => ({
  path,
  rule: 'journal_balance',
  args: {},
  fallback: message,
});

/**
 * The one place that decides whether a journal may be written (debit = credit).
 * Amounts are rounded per line first, because that is what the database keeps:
 * checking unrounded sums could accept a journal that is out of balance once stored.
 * Errors and texts are the old `StoreJournalRequest` ones.
 */
export function normalizeBalancedLines(
  lines: readonly JournalLineInput[],
): NormalizedLine[] {
  const normalized = lines.map((line) => ({
    ...line,
    debit: round2(line.debit),
    credit: round2(line.credit),
  }));
  const issues = normalized.flatMap((line, index) =>
    line.debit.isZero() && line.credit.isZero()
      ? [issue(`lines.${index}`, LINE_NEEDS_AMOUNT)]
      : [],
  );
  if (
    !sum(normalized.map((l) => l.debit)).eq(
      sum(normalized.map((l) => l.credit)),
    )
  ) {
    issues.push(issue('lines', NOT_BALANCED));
  }
  if (issues.length) {
    throw new ValidationFailedException(issues);
  }
  return normalized;
}

/** Journal amount: the total of the debit side. */
export const journalAmount = (lines: readonly NormalizedLine[]): Decimal =>
  sum(lines.map((line) => line.debit));

export const isPositive = (value: MoneyInput): boolean => money(value).gt(0);
