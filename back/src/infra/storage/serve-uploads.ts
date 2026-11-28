import type { NestExpressApplication } from '@nestjs/platform-express';
import { resolve } from 'node:path';

/** URL path of the local files when `STORAGE_PUBLIC_URL` has none (or is not set). */
export const DEFAULT_UPLOADS_PATH = '/uploads';

/** Stored names are unique (timestamp + random part), so a day of caching is safe. */
export const UPLOADS_MAX_AGE_SECONDS = 24 * 60 * 60;

interface HeaderTarget {
  setHeader(name: string, value: string): unknown;
}

/** `/uploads` of `http://back:3000/uploads/`; the default for a missing or root path. */
export function uploadsPathOf(publicUrl: string | undefined): string {
  let path = '';
  try {
    path = new URL(publicUrl ?? '').pathname;
  } catch {
    path = publicUrl?.startsWith('/') ? publicUrl : '';
  }
  return path.replace(/\/+$/, '') || DEFAULT_UPLOADS_PATH;
}

/** No content sniffing, and no scripts or styles when a file is opened directly. */
export function setUploadHeaders(res: HeaderTarget): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
}

/**
 * Local driver only (dev, CI, the lab preview): serves `STORAGE_LOCAL_DIR` read-only under the
 * path of `STORAGE_PUBLIC_URL`, the way the public-read S3 bucket serves it in production.
 * GET and HEAD only, no directory listing or index file, dotfiles and anything outside the
 * folder answer the API's 404 (fallthrough). Returns the URL path.
 */
export function serveLocalUploads(
  app: NestExpressApplication,
  dir: string,
  publicUrl: string | undefined,
): string {
  const prefix = uploadsPathOf(publicUrl);
  app.useStaticAssets(resolve(dir), {
    prefix,
    index: false,
    redirect: false,
    dotfiles: 'ignore',
    fallthrough: true,
    etag: true,
    lastModified: true,
    maxAge: UPLOADS_MAX_AGE_SECONDS * 1000,
    setHeaders: setUploadHeaders,
  });
  return prefix;
}
