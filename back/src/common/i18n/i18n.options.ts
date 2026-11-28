import { I18nOptions } from 'nestjs-i18n';
import { join } from 'node:path';
import { LangHeaderResolver } from './lang-header.resolver';

/** Like Laravel: locale from `lang` (default ar), missing texts fall back to en. */
export const i18nOptions: I18nOptions = {
  fallbackLanguage: 'en',
  loaderOptions: { path: join(__dirname, '..', '..', 'i18n'), watch: false },
  resolvers: [LangHeaderResolver],
};
