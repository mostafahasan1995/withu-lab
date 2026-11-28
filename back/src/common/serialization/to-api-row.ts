/**
 * Turns a Prisma row into the shape Laravel serialises: snake_case keys,
 * timestamps like `2024-05-01T09:30:00.000000Z`, hidden attributes removed.
 * Only the top level is converted; relations and JSON columns are left to the caller.
 */
export function toApiRow(
  row: object,
  hidden: readonly string[] = [],
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (!hidden.includes(key)) {
      result[toSnakeCase(key)] = toApiValue(value);
    }
  }
  return result;
}

export function toSnakeCase(key: string): string {
  return key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/** Laravel's ISO-8601 timestamp, with microseconds. */
export function toLaravelTimestamp(date: Date): string {
  return date.toISOString().replace('Z', '000Z');
}

function toApiValue(value: unknown): unknown {
  if (value instanceof Date) {
    return toLaravelTimestamp(value);
  }
  // Prisma Decimal serialises to a string, like MySQL decimals in Laravel.
  if (value && typeof value === 'object' && 'toJSON' in value) {
    return (value as { toJSON(): unknown }).toJSON();
  }
  return value;
}

export function toCamelCase(key: string): string {
  return key.replace(/_([a-z])/g, (_match, letter: string) =>
    letter.toUpperCase(),
  );
}
