// The old app ran in Asia/Damascus (UTC+3, same as Riyadh) and formatted times in it.
const APP_UTC_OFFSET_HOURS = 3;

/** `Y-m-d H:i:s` in the app time zone, like Carbon's `toDateTimeString()`. */
export function toAppDateTime(date: Date): string {
  const shifted = new Date(date.getTime() + APP_UTC_OFFSET_HOURS * 3_600_000);
  return shifted.toISOString().slice(0, 19).replace('T', ' ');
}

/** Reads `Y-m-d` or `Y-m-d H:i[:s]` as a time in the app time zone; null when it is not a date. */
export function fromAppDateTime(text: string): Date | null {
  const match = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2})(?::(\d{2}))?)?/.exec(
    text.trim(),
  );
  if (!match) {
    return null;
  }
  const iso = `${match[1]}T${match[2] ?? '00:00'}:${match[3] ?? '00'}Z`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? null
    : new Date(date.getTime() - APP_UTC_OFFSET_HOURS * 3_600_000);
}
