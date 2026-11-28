import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import {
  VALIDATION_STYLE,
  ValidationStyle,
} from './validation-style.decorator';

export type RequestWithStyle = Request & { validationStyle?: ValidationStyle };

/**
 * Copies the route's validation style onto the request, because the exception
 * filter does not get the route handler for errors thrown by pipes.
 */
@Injectable()
export class ValidationStyleInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<RequestWithStyle>();
    request.validationStyle = this.reflector.get<ValidationStyle | undefined>(
      VALIDATION_STYLE,
      context.getHandler(),
    );
    return next.handle();
  }
}
