import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { SSE_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { I18nContext, I18nService } from 'nestjs-i18n';
import { map, Observable } from 'rxjs';
import { translateOr } from '../i18n/translate-or';
import {
  MessagedResponse,
  RESPONSE_MESSAGE,
} from './response-message.decorator';

export interface SuccessEnvelope<T> {
  success: true;
  message: string;
  data: T | null;
}

/** Wraps every successful response as `{ success, message, data }` (Laravel contract). */
@Injectable()
export class ResponseEnvelopeInterceptor<T> implements NestInterceptor<
  T,
  SuccessEnvelope<T>
> {
  constructor(
    private readonly reflector: Reflector,
    private readonly i18n: I18nService,
  ) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<SuccessEnvelope<T>> {
    // An event stream carries its own messages: wrapping them would hide the event name.
    if (Reflect.getMetadata(SSE_METADATA, context.getHandler())) {
      return next.handle() as unknown as Observable<SuccessEnvelope<T>>;
    }
    const key = this.reflector.getAllAndOverride<string | undefined>(
      RESPONSE_MESSAGE,
      [context.getHandler(), context.getClass()],
    );
    // A missing translation shows the key itself, so it is easy to spot.
    const lang = I18nContext.current(context)?.lang;
    const translate = (text: string) =>
      text ? translateOr(this.i18n, text, text, { lang }) : '';

    return next.handle().pipe(
      map((data) =>
        data instanceof MessagedResponse
          ? {
              success: true as const,
              message: translate(data.message as string),
              data: (data.data ?? null) as T | null,
            }
          : {
              success: true as const,
              message: translate(key ?? ''),
              data: data ?? null,
            },
      ),
    );
  }
}
