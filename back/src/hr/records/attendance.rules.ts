/** `%H:%I` of the old `$exit->diff($entry)`: the gap between two `H:i` times. */
export function attendanceDuration(entry: string, exit: string): string {
  const minutes = (time: string) =>
    Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const gap = Math.abs(minutes(exit) - minutes(entry));
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(gap / 60))}:${pad(gap % 60)}`;
}
