import { I18nContext } from 'nestjs-i18n';
import type { TranslationFiles } from '../../infra/translation';

/** Locale of the request, like Laravel's `app()->getLocale()` (default `ar`). */
export const currentLang = (): string => I18nContext.current()?.lang ?? 'ar';

/**
 * The old `translated_data` attribute: the row's machine translation for the
 * request locale, or null when the row has none yet.
 */
export async function translatedData(
  files: TranslationFiles,
  path: string | null,
  id: string,
): Promise<Record<string, string> | null> {
  return path ? files.read(path, id, currentLang()) : null;
}
