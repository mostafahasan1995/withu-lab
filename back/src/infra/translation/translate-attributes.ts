import { TranslationService } from './translation.types';

/** Same test as the old `isBase64Encoded()` helper. */
export function isBase64Encoded(value: string): boolean {
  return value.length % 4 === 0 && /^[a-zA-Z0-9/\r\n+]*={0,2}$/.test(value);
}

/** Old `decodeBase64()`: rich-text columns are stored base64 encoded, translate the decoded text. */
export function decodeIfBase64(value: string): string {
  return isBase64Encoded(value)
    ? Buffer.from(value, 'base64').toString('utf8')
    : value;
}

/** Translates the given columns of a row; empty values are skipped, like the old code. */
export async function translateAttributes(
  service: TranslationService,
  values: Record<string, unknown>,
  target: string,
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) {
    if (typeof value === 'string' && value !== '') {
      result[name] = await service.translate(decodeIfBase64(value), target);
    }
  }
  return result;
}
