import { MoneyInput, round2 } from '../../common/money';

/**
 * Old `DecimalCast`: 2 decimals, trailing zeros and the dot removed ("100.5", "100").
 * Used by journal amounts.
 */
export function trimmedMoney(value: MoneyInput): string {
  const fixed = round2(value).toFixed(2);
  return fixed.replace(/\.?0+$/, '') || '0';
}
