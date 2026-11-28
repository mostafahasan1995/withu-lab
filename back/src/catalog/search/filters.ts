export type Filters = Record<string, unknown>;

/** PHP truthiness, which `array_filter` used to drop empty filter values ("", "0", 0, null, false, []). */
export const isFilled = (value: unknown): boolean =>
  !(
    value === undefined ||
    value === null ||
    value === '' ||
    value === '0' ||
    value === 0 ||
    value === false ||
    (Array.isArray(value) && value.length === 0)
  );

/** `array_filter(request()->only([...]))`: the listed keys that carry a value. */
export const filled = (source: object, keys: string[]): Filters =>
  Object.fromEntries(
    Object.entries(source as Filters).filter(
      ([key, value]) => keys.includes(key) && isFilled(value),
    ),
  );

/** A filter that may arrive as one value or as `name[]=a&name[]=b`. */
export const asList = (value: unknown): string[] =>
  (Array.isArray(value) ? value : value === undefined ? [] : [value]).map(
    String,
  );
