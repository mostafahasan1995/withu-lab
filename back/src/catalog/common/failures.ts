import {
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';

/** 404 `{success:false, message:"not found data"}`, the old literal. */
export const notFound = () => new NotFoundException('infra.not_found_data');

/** 500 "Some problem please try again", the old catch-all. */
export const problem = () =>
  new InternalServerErrorException('infra.some_problem');

/** A validation error with a fixed text (custom Laravel rules and closures). */
export const customFailure = (path: string, message: string) =>
  new ValidationFailedException([
    { path, rule: 'custom', args: {}, fallback: message },
  ]);

/** A validation error whose text is a key of `validation.json`. */
export const ruleKeyFailure = (
  path: string,
  rule: string,
  fallback: string,
  args: Record<string, unknown> = {},
) => new ValidationFailedException([{ path, rule, args, fallback }]);

/** 400 with a literal message (old `errorResponse($message, 400)`). */
export const badRequest = (message: string) => new BadRequestException(message);
