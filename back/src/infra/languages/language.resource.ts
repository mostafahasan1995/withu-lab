import type { LanguagesTranslation } from '../../generated/prisma/client';
import { isoDate } from '../http/resource-format';

/** Old `languagesTranslation` model as JSON. */
export function toLanguageResource(language: LanguagesTranslation) {
  return {
    id: language.id,
    unique_id: language.uniqueId,
    name: language.name,
    code: language.code,
    status: language.status,
    created_at: isoDate(language.createdAt),
    updated_at: isoDate(language.updatedAt),
  };
}

export type LanguageResource = ReturnType<typeof toLanguageResource>;
