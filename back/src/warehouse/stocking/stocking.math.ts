import Decimal from 'decimal.js';
import { money, MoneyInput, round2, sum } from '../../common/money';

export interface StockLine {
  /** Quantity the system holds. */
  currentQuantity: MoneyInput;
  /** Quantity counted on the shelf. */
  actualQuantity: MoneyInput;
  /** Purchase price of the product when the count is saved. */
  price: MoneyInput;
}

export interface CountedLine {
  difference: Decimal;
  price: Decimal;
}

/** Difference of a counted line: counted quantity minus system quantity. */
export const stockDifference = (line: StockLine): Decimal =>
  money(line.actualQuantity).minus(money(line.currentQuantity));

/**
 * Value of the excess and of the missing quantities of a stock count:
 * `price * difference`, summed over the lines with a positive difference (excess)
 * and over the others (missing, so a negative or zero amount). Rounded to 2 decimals.
 */
export function stockingAmounts(lines: CountedLine[]): {
  excess: Decimal;
  missing: Decimal;
} {
  const value = (line: CountedLine) => money(line.price).times(line.difference);
  return {
    excess: round2(sum(lines.filter((l) => l.difference.gt(0)).map(value))),
    missing: round2(sum(lines.filter((l) => !l.difference.gt(0)).map(value))),
  };
}
