import { Transform } from 'class-transformer';
import { ValidateBy, type ValidationOptions } from 'class-validator';

/** Laravel `ConvertEmptyStringsToNull`: "" becomes null. */
export const EmptyToNull = () =>
  Transform(({ value }: { value: unknown }) => (value === '' ? null : value));

const time = (value: unknown): number =>
  typeof value === 'string' ? Date.parse(value) : NaN;

/** Laravel `before_or_equal:<field>` for two dates. */
export function IsDateOnOrBefore(field: string, options?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'beforeOrEqual',
      constraints: [field],
      validator: {
        validate: (value: unknown, args) => {
          const object = (args?.object ?? {}) as Record<string, unknown>;
          const other = time(object[field]);
          const own = time(value);
          return Number.isNaN(own) || Number.isNaN(other) || own <= other;
        },
        defaultMessage: () =>
          `$property must be a date before or equal to ${field}`,
      },
    },
    options,
  );
}

/**
 * A closure rule of the old requests: a fixed message, checked with the whole object.
 * The constraint name has no translation, so the literal `message` is returned.
 */
export function Check(
  test: (value: unknown, object: Record<string, unknown>) => boolean,
  message: string,
  options?: ValidationOptions,
) {
  return ValidateBy(
    {
      name: 'customRule',
      validator: {
        validate: (value: unknown, args) =>
          test(value, (args?.object ?? {}) as Record<string, unknown>),
        defaultMessage: () => message,
      },
    },
    options,
  );
}
