/** PHP `filter_var($value, FILTER_VALIDATE_BOOLEAN)`: "1", "true", "on" and "yes" are true. */
export function isTruthyFlag(value: string | undefined): boolean {
  return ['1', 'true', 'on', 'yes'].includes((value ?? '').toLowerCase());
}
