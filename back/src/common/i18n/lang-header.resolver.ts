import { ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { I18nResolver } from 'nestjs-i18n';

export const DEFAULT_LANGUAGE = 'ar';

/** Laravel LanguageSwitcher: the `lang` header, else the default locale. */
@Injectable()
export class LangHeaderResolver implements I18nResolver {
  resolve(context: ExecutionContext): string {
    const lang = context.switchToHttp().getRequest<Request>().headers.lang;
    return typeof lang === 'string' && lang ? lang : DEFAULT_LANGUAGE;
  }
}
