import Decimal from 'decimal.js';

/** PHP loose `$result != null` for array results: `[]` and `false` count as empty. */
export const isPhpEmpty = (value: unknown): boolean =>
  value === null ||
  value === undefined ||
  value === false ||
  (Array.isArray(value) && value.length === 0);

/** Laravel `DecimalCast:2`: two decimals, trailing zeros removed (`"100.50"` -> `"100.5"`). */
export function trimDecimal(
  value: Decimal.Value | { toString(): string } | null | undefined,
): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const fixed = new Decimal(value.toString()).toFixed(2);
  return fixed.replace(/0+$/, '').replace(/\.$/, '');
}

/** MySQL `time` column as Laravel returns it (`14:00:00`). */
export function timeToString(value: Date | null): string | null {
  return value ? value.toISOString().slice(11, 19) : null;
}

/** `H:i` request value as a `time` column value. */
export function parseTime(value: string): Date {
  return new Date(`1970-01-01T${value}:00.000Z`);
}

/** Laravel `Y-m-d` of a `date` column. */
export function dateToString(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** `0`/`1` of a boolean column: Laravel returned tinyint without a cast. */
export const flag = (value: boolean): number => (value ? 1 : 0);

/** Laravel `in:1` for flags: true, 1 and "1" are accepted. */
export const isOne = (value: unknown): boolean =>
  value === true || value === 1 || value === '1';

/** Text of a parsed request value (string, number or boolean); anything else is not text. */
export function toText(value: unknown): string {
  return typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
    ? String(value)
    : '';
}
