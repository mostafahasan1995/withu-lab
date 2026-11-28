import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { lastValueFrom, throwError } from 'rxjs';
import { ProblemOnErrorInterceptor } from './problem-on-error.interceptor';

const run = (error: unknown) =>
  lastValueFrom(
    new ProblemOnErrorInterceptor().intercept(
      {} as ExecutionContext,
      {
        handle: () => throwError(() => error),
      } as CallHandler,
    ),
  );

describe('ProblemOnErrorInterceptor', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('lets HTTP errors through unchanged', async () => {
    const error = new BadRequestException('x');
    await expect(run(error)).rejects.toBe(error);
  });

  it('turns any other error into the old generic 500', async () => {
    const result = run(new Error('db down'));
    await expect(result).rejects.toBeInstanceOf(InternalServerErrorException);
    await expect(result).rejects.toMatchObject({
      message: 'infra.some_problem',
    });
  });
});
