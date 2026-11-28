import { SetMetadata } from '@nestjs/common';

/**
 * How a route reports validation errors, as in the old API:
 * - `message` (default, 400): `{ success, message }`, first error of each field joined by " \n ".
 * - `laravel` (422): `{ success, message, errors }`.
 * - `errors` (422): `{ errors }` only (the login and code routes).
 */
export type ValidationStyle = 'message' | 'laravel' | 'errors';

export const VALIDATION_STYLE = 'validationStyle';

export const UseValidationStyle = (style: ValidationStyle) =>
  SetMetadata(VALIDATION_STYLE, style);
