import Decimal from 'decimal.js';

/**
 * The old `DecimalCast`: fixed decimals with trailing zeros removed, as text
 * (`12.50` -> "12.5", `3.00` -> "3").
 */
export function decimalCast(
  value: Decimal.Value | { toString(): string },
  precision = 2,
): string {
  const fixed = new Decimal(value.toString()).toFixed(precision);
  return fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed;
}
