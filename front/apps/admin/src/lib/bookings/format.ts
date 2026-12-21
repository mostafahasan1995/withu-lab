const riyadhDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Riyadh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** ISO timestamp -> its day in Riyadh, `YYYY-MM-DD`, or null. */
export function riyadhDayOf(iso: string | null): string | null {
  const date = iso ? new Date(iso.replace(/(\.\d{3})\d+Z$/, "$1Z")) : null;
  return date && !Number.isNaN(date.getTime()) ? riyadhDay.format(date) : null;
}

/** Latin digits in both languages, as on the dashboard; halalas only when there are some. */
const amountFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** `1,450` / `1,450.5`. */
export const amountText = (amount: number) => amountFormat.format(amount);

/** `1,450 SAR` / `1,450.5 SAR`; "-" without an amount. */
export const money = (amount: number | null, currency: string) =>
  amount === null ? "-" : `${amountText(amount)} ${currency}`;

/** A day of the booking `YYYY-MM-DD` (with the time for hourly bookings), or "-". */
export function stayTime(value: string | null, hourly: boolean): string {
  if (!value) return "-";
  return hourly ? value.slice(0, 16) : value.slice(0, 10);
}
