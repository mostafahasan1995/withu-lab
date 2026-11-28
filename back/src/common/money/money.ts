import Decimal from 'decimal.js';

export type MoneyInput = Decimal.Value | null | undefined;

const SCALE = 2;

/** Decimal from any numeric input; null and undefined count as 0. */
export function money(value: MoneyInput): Decimal {
  return new Decimal(value ?? 0);
}

/** Rounds to 2 decimals, ties away from zero, like PHP `round($x, 2)` in the old code. */
export function round2(value: MoneyInput): Decimal {
  return money(value).toDecimalPlaces(SCALE, Decimal.ROUND_HALF_UP);
}

/** Fixed 2-decimal string, e.g. for API fields and database values. */
export function toMoneyString(value: MoneyInput): string {
  return round2(value).toFixed(SCALE);
}

export function sum(values: readonly MoneyInput[]): Decimal {
  return values.reduce<Decimal>(
    (total, value) => total.plus(money(value)),
    money(0),
  );
}

/** `percent`% of `amount`, not rounded. */
export function percentOf(amount: MoneyInput, percent: MoneyInput): Decimal {
  return money(amount).times(money(percent)).div(100);
}
