import { ValidationPipe } from '@nestjs/common';
import { toValidationIssues } from './to-validation-issues';
import { ValidationFailedException } from './validation-failed.exception';

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    transform: true,
    // target is needed to read rule arguments; value is never echoed back.
    validationError: { target: true, value: false },
    exceptionFactory: (errors) =>
      new ValidationFailedException(toValidationIssues(errors)),
  });
}
