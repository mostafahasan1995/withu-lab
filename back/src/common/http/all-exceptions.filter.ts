import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { I18nContext, I18nService } from 'nestjs-i18n';
import { translateOr } from '../i18n/translate-or';
import { ValidationFailedException } from '../validation/validation-failed.exception';
import { ValidationStyle } from '../validation/validation-style.decorator';
import { RequestWithStyle } from '../validation/validation-style.interceptor';

export interface ErrorEnvelope {
  success?: false;
  message?: string;
  errors?: Record<string, string[]>;
}

type Args = Record<string, unknown>;

/**
 * Turns every error into `{ success: false, message, errors? }`.
 * Thrown messages are i18n keys; anything else gets the generic status text.
 */
@Catch()
@Injectable()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly i18n: I18nService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const lang = I18nContext.current(host)?.lang;
    const style = host
      .switchToHttp()
      .getRequest<RequestWithStyle>().validationStyle;
    const status = this.statusOf(exception, style);

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(exception);
    }

    const body =
      exception instanceof ValidationFailedException
        ? this.validationBody(exception, style ?? 'message', lang)
        : this.errorBody(exception, status, lang);

    host.switchToHttp().getResponse<Response>().status(status).json(body);
  }

  private statusOf(
    exception: unknown,
    style: ValidationStyle | undefined,
  ): number {
    if (exception instanceof ValidationFailedException) {
      return style && style !== 'message'
        ? HttpStatus.UNPROCESSABLE_ENTITY
        : HttpStatus.BAD_REQUEST;
    }
    return exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
  }

  private errorBody(
    exception: unknown,
    status: number,
    lang?: string,
  ): ErrorEnvelope {
    const generic = this.translate(
      `common.http_errors.${status}`,
      lang,
      HttpStatus[status] ?? 'Error',
    );
    const raw = exception instanceof HttpException ? messageOf(exception) : '';
    return { success: false, message: this.translate(raw, lang, generic) };
  }

  private validationBody(
    exception: ValidationFailedException,
    style: ValidationStyle,
    lang?: string,
  ): ErrorEnvelope {
    const errors: Record<string, string[]> = {};
    for (const issue of exception.issues) {
      const attribute = this.translate(
        `validation.attributes.${issue.path}`,
        lang,
        // Laravel snake-cases camelCase names first (`userId` -> "user id").
        issue.path
          .replace(/([a-z])([A-Z])/g, '$1_$2')
          .toLowerCase()
          .replace(/_/g, ' '),
      );
      const message = this.translate(
        `validation.${issue.rule}`,
        lang,
        issue.fallback,
        { attribute, ...issue.args },
      );
      (errors[issue.path] ??= []).push(message);
    }

    if (style === 'errors') {
      return { errors };
    }
    if (style === 'message') {
      const firsts = Object.values(errors).map(([first]) => first);
      return { success: false, message: firsts.join(' \n ') };
    }

    // Laravel summary: first message + "(and N more errors)".
    const [first = '', ...rest] = Object.values(errors).flat();
    const more = rest.length;
    const suffix =
      more === 0
        ? ''
        : ` ${this.translate(
            `validation.more_errors_${more === 1 ? 'one' : 'other'}`,
            lang,
            '',
            { count: more },
          )}`;
    return { success: false, message: `${first}${suffix}`, errors };
  }

  private translate(
    key: string,
    lang: string | undefined,
    fallback: string,
    args?: Args,
  ): string {
    return translateOr(this.i18n, key, fallback, { lang, args });
  }
}

function messageOf(exception: HttpException): string {
  const response = exception.getResponse();
  if (typeof response === 'string') {
    return response;
  }
  const { message } = response as { message?: unknown };
  return typeof message === 'string' ? message : '';
}
