import { HttpException, HttpStatus } from '@nestjs/common';

export interface ValidationIssue {
  /** Laravel-style dot path, e.g. `payment_method.0.amount`. */
  path: string;
  /** Message key under `validation.*`. */
  rule: string;
  args: Record<string, unknown>;
  /** class-validator message, used when the rule has no translation. */
  fallback: string;
}

export class ValidationFailedException extends HttpException {
  constructor(readonly issues: ValidationIssue[]) {
    super('Unprocessable Content', HttpStatus.UNPROCESSABLE_ENTITY);
  }
}
