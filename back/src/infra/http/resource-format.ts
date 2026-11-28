/** Eloquent timestamp: ISO-8601 UTC with microseconds, e.g. `2024-05-01T09:30:00.000000Z`. */
export function isoDate(date: Date): string {
  return date.toISOString().replace('Z', '000Z');
}

/** Plain `Y-m-d H:i:s` column in the app timezone (UTC+3, like Asia/Damascus and Riyadh). */
export function dbDateTime(date: Date | null): string | null {
  if (!date) {
    return null;
  }
  return new Date(date.getTime() + 3 * 3_600_000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
}
