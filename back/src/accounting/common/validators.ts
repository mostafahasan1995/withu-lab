import { Transform } from 'class-transformer';
import { registerDecorator, ValidateIf } from 'class-validator';
import { isUuid } from '../../common/validation/is-uuid';

/**
 * Custom constraint named after a class-validator one, so `RULES` in
 * `to-validation-issues.ts` maps it to the same Laravel message.
 */
function rule(name: string, test: (value: unknown) => boolean) {
  return (target: object, property: string) =>
    registerDecorator({
      name,
      target: target.constructor,
      propertyName: property,
      validator: {
        validate: test,
        defaultMessage: () => `${property} is invalid`,
      },
    });
}

const isBlank = (value: unknown) =>
  value === undefined || value === null || value === '';

/** Laravel `numeric`: a number, or text that reads as one (multipart bodies are text). */
export const IsNumeric = () =>
  rule('isNumber', (value) =>
    typeof value === 'number'
      ? Number.isFinite(value)
      : typeof value === 'string' &&
        value.trim() !== '' &&
        Number.isFinite(Number(value)),
  );

/** Laravel `min:n` for numbers that may arrive as text. A non-number is left to `IsNumeric`. */
export const NumericMin = (min: number) => (target: object, property: string) =>
  registerDecorator({
    name: 'min',
    target: target.constructor,
    propertyName: property,
    constraints: [min],
    validator: {
      validate: (value: unknown) =>
        !Number.isFinite(Number(value)) || Number(value) >= min,
      defaultMessage: () => `must be at least ${min}`,
    },
  });

export const IsUuidValue = () =>
  rule('isUUID', (value) => typeof value === 'string' && isUuid(value));

/** Laravel `exists` for an id: a malformed id cannot exist (the database lookup is done by the service). */
export const IsExistingId = () =>
  rule('exists', (value) => typeof value === 'string' && isUuid(value));

/** Laravel `date`: anything `Date` can read. */
export const IsDateValue = () =>
  rule(
    'isDateString',
    (value) =>
      typeof value === 'string' && !Number.isNaN(Date.parse(value.trim())),
  );

/** Laravel `boolean`: true, false, 1, 0, "1", "0". Normalised to a real boolean. */
export function IsLaravelBoolean() {
  const normalise = Transform(({ value }: { value: unknown }) => {
    if (value === true || value === 1 || value === '1') return true;
    if (value === false || value === 0 || value === '0') return false;
    return value;
  });
  const check = rule('isBoolean', (value) => typeof value === 'boolean');
  return (target: object, property: string) => {
    normalise(target, property);
    check(target, property);
  };
}

/** Laravel `nullable` (plus the empty-string-to-null middleware): empty values skip the other rules. */
export const Nullable = () => ValidateIf((_object, value) => !isBlank(value));

/** Laravel `sometimes`: rules run only when the key is sent. */
export const Sometimes = () =>
  ValidateIf((_object, value) => value !== undefined);

/** `YYYY-MM-DD` of a date input, for `@db.Date` columns. */
export function toDateOnly(value: string | Date): Date {
  const text = typeof value === 'string' ? value.trim() : value.toISOString();
  const day = /^\d{4}-\d{2}-\d{2}/.exec(text)?.[0];
  return new Date(day ?? new Date(text).toISOString().slice(0, 10));
}

/** Date as the string Laravel sent for a `date` column. */
export const formatDateOnly = (date: Date | null): string | null =>
  date ? date.toISOString().slice(0, 10) : null;
