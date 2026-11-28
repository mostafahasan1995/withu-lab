import {
  ValidationFailedException,
  ValidationIssue,
} from '../../common/validation/validation-failed.exception';

/** A validation error with a fixed text, like the closures `$fail('...')` of the old requests. */
export const customFailure = (path: string, message: string) =>
  new ValidationFailedException([
    { path, rule: 'custom', args: {}, fallback: message },
  ]);

/** Several fixed-text errors at once (the old requests reported one message per field). */
export const customFailures = (messages: Record<string, string>) =>
  new ValidationFailedException(
    Object.entries(messages).map(([path, message]): ValidationIssue => ({
      path,
      rule: 'custom',
      args: {},
      fallback: message,
    })),
  );

/** Laravel `required` for a field that is checked outside the DTO (e.g. a route parameter). */
export const requiredFailure = (path: string) =>
  new ValidationFailedException([
    {
      path,
      rule: 'required',
      args: {},
      fallback: `The ${path.replace(/_/g, ' ')} field is required.`,
    },
  ]);
