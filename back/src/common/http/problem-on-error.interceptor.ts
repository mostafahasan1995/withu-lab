import {
  CallHandler,
  ExecutionContext,
  HttpException,
  InternalServerErrorException,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { catchError, Observable, throwError } from 'rxjs';

/**
 * The old controllers wrapped every action in try/catch and answered 500
 * "Some problem please try again". HTTP errors (404, validation, ...) pass through.
 */
@Injectable()
export class ProblemOnErrorInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ProblemOnErrorInterceptor.name);

  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    return next.handle().pipe(
      catchError((error: unknown) => {
        if (error instanceof HttpException) {
          return throwError(() => error);
        }
        this.logger.error(error);
        return throwError(
          () => new InternalServerErrorException('infra.some_problem'),
        );
      }),
    );
  }
}
