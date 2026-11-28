import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { ValidationOptions, ValidateBy } from 'class-validator';

const toNumber = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() !== '' && !isNaN(Number(value))
    ? Number(value)
    : value;

/** Numbers sent as multipart text (`"12"`) become numbers, also in arrays; anything else is left for the validator. */
export const ToNumber = () =>
  Transform(({ value }: { value: unknown }) =>
    Array.isArray(value) ? value.map(toNumber) : toNumber(value),
  );

/** Laravel `boolean`: true, false, 1, 0, "1" and "0". */
export function IsLaravelBoolean(options?: ValidationOptions) {
  return ValidateBy(
    {
      // Same constraint name as `@IsBoolean()`, so the error maps to the `boolean` rule.
      name: 'isBoolean',
      validator: {
        validate: (value: unknown) =>
          [true, false, 1, 0, '1', '0'].includes(value as never),
        defaultMessage: () => '$property must be a boolean value',
      },
    },
    options,
  );
}

/** `boolean` rule plus the cast to a real boolean. */
export const LaravelBoolean = () =>
  applyDecorators(
    IsLaravelBoolean(),
    Transform(({ value }: { value: unknown }) =>
      value === 1 || value === '1' || value === true
        ? true
        : value === 0 || value === '0' || value === false
          ? false
          : value,
    ),
  );

/** Laravel `between:min,max` on a number (a numeric string is accepted too). */
export function IsBetween(
  min: number,
  max: number,
  options?: ValidationOptions,
) {
  return ValidateBy(
    {
      name: 'isBetween',
      constraints: [min, max],
      validator: {
        validate: (value: unknown) => {
          const n = typeof value === 'string' ? Number(value) : value;
          return typeof n === 'number' && n >= min && n <= max;
        },
        defaultMessage: () =>
          '$property must be between $constraint1 and $constraint2',
      },
    },
    options,
  );
}

/** Laravel `date_format:H:i`. */
export function IsTimeHi(options?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'isTimeHi',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value),
        defaultMessage: () => '$property must match the format H:i',
      },
    },
    options,
  );
}
