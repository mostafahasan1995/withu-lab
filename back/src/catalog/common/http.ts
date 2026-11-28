import { FileInterceptor } from '@nestjs/platform-express';
import { notFound } from './failures';
import { isPhpEmpty } from './values';

/** Literal success messages of the old controllers (returned as written, whatever the locale). */
export const MSG = {
  displayed: 'Data displayed successfully',
  created: 'Data created successfully',
  updated: 'Update data successfully',
  deleted: 'Data deleted successfully',
  ok: 'ok',
} as const;

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Optional multipart `image` file. */
export const IMAGE_UPLOAD = FileInterceptor('image', {
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

/** Old `$data != null ? success : errorResponse('not found data', 404)` for model results. */
export function orNotFound<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) {
    throw notFound();
  }
  return value;
}

/** Same check for results that PHP treats as empty when loosely compared with null (`[]`, `false`). */
export function orNotFoundIfEmpty<T>(value: T | null | undefined): T {
  if (isPhpEmpty(value)) {
    throw notFound();
  }
  return value as T;
}

/** The text of a `search`-like query value; PHP `array_filter` drops "" and "0". */
export function filterText(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' && value !== '0'
    ? value
    : undefined;
}
