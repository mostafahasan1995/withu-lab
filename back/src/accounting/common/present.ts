import Decimal from 'decimal.js';
import {
  toLaravelTimestamp,
  toSnakeCase,
} from '../../common/serialization/to-api-row';
import { formatDateOnly } from './validators';

export interface PresentOptions {
  /** Columns Laravel does not show (`$hidden`), by Prisma field name. */
  hidden?: readonly string[];
  /** `date` columns: shown as `YYYY-MM-DD`, not as timestamps. */
  dates?: readonly string[];
  /** Prisma field -> old column name where it is not the plain snake_case. */
  rename?: Readonly<Record<string, string>>;
  /** Show money like a JSON number (the old code returned PHP floats for some totals). */
  numbers?: readonly string[];
  /** Boolean columns MySQL returned as 0 and 1. */
  flags?: readonly string[];
}

const COLUMN_NAMES: Record<string, string> = {
  totalVat: 'total_VAT',
  totalIncludingVat: 'total_including_VAT',
};

/**
 * A Prisma row as the old Eloquent model serialised it: snake_case keys, money as
 * 2-decimal strings (MySQL decimals), `date` columns as `YYYY-MM-DD`, timestamps in
 * Laravel's ISO format.
 */
export function presentRow(
  row: object,
  options: PresentOptions = {},
): Record<string, unknown> {
  const {
    hidden = [],
    dates = [],
    rename = {},
    numbers = [],
    flags = [],
  } = options;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (hidden.includes(key)) continue;
    const column = rename[key] ?? COLUMN_NAMES[key] ?? toSnakeCase(key);
    if (dates.includes(key))
      result[column] = formatDateOnly(value as Date | null);
    else if (flags.includes(key)) result[column] = value ? 1 : 0;
    else if (Decimal.isDecimal(value))
      result[column] = numbers.includes(key)
        ? (value as Decimal).toNumber()
        : (value as Decimal).toFixed(2);
    else if (value instanceof Date) result[column] = toLaravelTimestamp(value);
    else result[column] = value;
  }
  return result;
}
