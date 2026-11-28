/** Text of a form value; anything that is not a string or a number counts as empty. */
export const asText = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';
