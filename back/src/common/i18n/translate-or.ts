import { I18nService, TranslateOptions } from 'nestjs-i18n';

/** Translates `key`, or returns `fallback` when no string translation exists. */
export function translateOr(
  i18n: I18nService,
  key: string,
  fallback: string,
  options?: TranslateOptions,
): string {
  if (!key) {
    return fallback;
  }
  const result: unknown = i18n.t(key, options);
  return typeof result === 'string' && result !== key ? result : fallback;
}
