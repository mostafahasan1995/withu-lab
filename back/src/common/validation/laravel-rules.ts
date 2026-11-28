import { registerDecorator, ValidationOptions } from 'class-validator';

type Rule = {
  /** class-validator constraint name; `RULES` in to-validation-issues.ts maps it to the Laravel message. */
  name: string;
  test: (value: unknown, object: Record<string, unknown>) => boolean;
  constraints?: unknown[];
};

function rule(
  { name, test, constraints }: Rule,
  options?: ValidationOptions,
): PropertyDecorator {
  return (target, propertyName) =>
    registerDecorator({
      name,
      target: target.constructor,
      propertyName: propertyName as string,
      constraints,
      options,
      validator: {
        validate: (value: unknown, args) =>
          test(value, (args?.object ?? {}) as Record<string, unknown>),
        defaultMessage: (args) => `${args?.property} is invalid`,
      },
    });
}

const NUMERIC = /^[+-]?(\d+\.?\d*|\.\d+)$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Laravel `numeric`: a JSON number or a numeric string (form-data). */
export const IsNumeric = (options?: ValidationOptions) =>
  rule(
    {
      name: 'isNumber',
      test: (value) =>
        (typeof value === 'number' && Number.isFinite(value)) ||
        (typeof value === 'string' && NUMERIC.test(value.trim())),
    },
    options,
  );

/** Laravel `boolean`: true, false, 1, 0 and their string forms (form-data sends text). */
export const IsBooleanLike = (options?: ValidationOptions) =>
  rule(
    {
      name: 'isBoolean',
      test: (value) =>
        [true, false, 1, 0, '1', '0', 'true', 'false'].includes(value as never),
    },
    options,
  );

/** Laravel `date_format:H:i`. */
export const IsTimeOfDay = (options?: ValidationOptions) =>
  rule(
    {
      name: 'dateFormat',
      test: (value) => typeof value === 'string' && TIME.test(value),
      constraints: ['H:i'],
    },
    options,
  );

const toMinutes = (value: unknown): number | null =>
  typeof value === 'string' && TIME.test(value)
    ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
    : null;

/** Laravel `after:<field>` for two `H:i` times. */
export const IsTimeAfter = (field: string, options?: ValidationOptions) =>
  rule(
    {
      name: 'after',
      test: (value, object) => {
        const [a, b] = [toMinutes(value), toMinutes(object[field])];
        return a === null || b === null || a > b;
      },
      constraints: [field],
    },
    options,
  );

const toTime = (value: unknown): number => {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isNaN(time) ? NaN : time;
};

/** Laravel `after_or_equal:<field>` for two dates. */
export const IsDateSameOrAfter = (field: string, options?: ValidationOptions) =>
  rule(
    {
      name: 'afterOrEqual',
      test: (value, object) => {
        const [a, b] = [toTime(value), toTime(object[field])];
        return Number.isNaN(a) || Number.isNaN(b) || a >= b;
      },
      constraints: [field],
    },
    options,
  );

/** Laravel `gt:<field>` for two integers of the same object. */
export const IsGreaterThanField = (
  field: string,
  options?: ValidationOptions,
) =>
  rule(
    {
      name: 'gt',
      test: (value, object) =>
        typeof value !== 'number' ||
        typeof object[field] !== 'number' ||
        value > object[field],
      constraints: [field],
    },
    options,
  );
