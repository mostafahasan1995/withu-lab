import { ValidateBy } from 'class-validator';

/** Laravel `between:min,max` for numbers. Pair it with `@IsNumber()`. */
export const Between = (min: number, max: number) =>
  ValidateBy({
    name: 'isBetween',
    constraints: [min, max],
    validator: {
      // Not a number: `@IsNumber()` reports it, so this rule stays quiet.
      validate: (value: unknown) =>
        typeof value !== 'number' || (value >= min && value <= max),
      defaultMessage: () => `$property must be between ${min} and ${max}`,
    },
  });
