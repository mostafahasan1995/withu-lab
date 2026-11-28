import { randomBytes } from 'node:crypto';
import { parse, posix } from 'node:path';

function timestamp(date: Date): string {
  return date.toISOString().replace(/[-:T]/g, '').slice(0, 14); // YmdHis
}

/** `<name>_<YmdHis>_<random>.<ext>`: safe, unique and close to the old naming. */
export function storedFileName(originalName: string, now = new Date()): string {
  const { name, ext } = parse(
    posix.basename(originalName.replaceAll('\\', '/')),
  );
  const safeName = name.replace(/[^\p{L}\p{N}._-]+/gu, '_') || 'file';
  const safeExt = ext.toLowerCase().replace(/[^.a-z0-9]/g, '');
  return `${safeName}_${timestamp(now)}_${randomBytes(3).toString('hex')}${safeExt}`;
}

/** Folder path without leading, trailing or repeated slashes. */
export function normalizeFolder(folder: string): string {
  return folder.split('/').filter(Boolean).join('/');
}
