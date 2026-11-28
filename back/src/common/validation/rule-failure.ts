import { ValidationFailedException } from './validation-failed.exception';

/**
 * A validation error for a rule that needs the database (`exists`, `unique`) or the
 * uploaded file, reported in the route's validation style like any DTO error.
 */
export const ruleFailure = (
  paths: string | string[],
  rule: 'exists' | 'unique' | 'image' | 'in',
) =>
  new ValidationFailedException(
    [paths].flat().map((path) => ({
      path,
      rule,
      args: {},
      fallback: `The ${path} is invalid.`,
    })),
  );
