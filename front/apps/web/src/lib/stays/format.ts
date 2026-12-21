/**
 * Formatting of the stay page: Latin digits in both languages (as the designs), Arabic or English
 * words; `ص` / `م` (AM / PM) clock times.
 */

const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const oneDecimal = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** `1600` -> `1,600`; `26.4` -> `26.4`. */
export const formatAmount = (value: number) => amount.format(value);

/** A rating with one decimal: `4` -> `4.0`, `4.08` -> `4.1`. */
export const formatRating = (value: number) => oneDecimal.format(value);

const localeTag = (locale: string) => (locale === "ar" ? "ar-u-nu-latn" : "en-US");

/** `15:00` -> `3:00 م` / `3:00 PM`. */
export function formatClock(time: string, locale: string): string {
  const [h, m] = time.split(":").map(Number) as [number, number];
  return new Intl.DateTimeFormat(localeTag(locale), {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2000, 0, 1, h, m)));
}

/** An hour of the box (0-24): `16` -> `4:00 م`, `24` -> `12:00 ص`. */
export const formatHour = (hour: number, locale: string) =>
  formatClock(`${String(hour % 24).padStart(2, "0")}:00`, locale);

/** `2026-12-31` -> `31 ديسمبر` / `31 December`. */
export function formatDayMonth(day: string, locale: string): string {
  const date = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat(localeTag(locale), {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(date);
}

/** `2026-12-31` -> `31/12/2026`. */
export function formatDate(day: string | null): string {
  const match = day ? /^(\d{4})-(\d{2})-(\d{2})/.exec(day) : null;
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}
