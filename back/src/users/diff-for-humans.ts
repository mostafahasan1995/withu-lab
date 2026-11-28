const UNITS: [name: string, seconds: number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
];

/**
 * Carbon's English `diffForHumans()` for a past date, e.g. "3 minutes ago".
 * The old ordinary user JSON exposes `last_update_password` this way
 * (a missing date counts as now). Months and years are approximate.
 */
export function diffForHumans(date: Date | null, now = new Date()): string {
  const elapsed = date
    ? Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000))
    : 0;
  const [name, size] =
    UNITS.find(([, seconds]) => elapsed >= seconds) ?? UNITS[UNITS.length - 1];
  const count = Math.max(1, Math.floor(elapsed / size));
  return `${count} ${name}${count === 1 ? '' : 's'} ago`;
}
