import { AnyFilesInterceptor } from '@nestjs/platform-express';
import type { AuthContext } from '../../auth/accounts';
import { ADMIN_CALLER, businessCaller, type Caller } from './caller';

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/** Multipart with any file fields (unit images and video); JSON bodies pass through. */
export const ANY_FILES = AnyFilesInterceptor({
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

interface NamedFile {
  fieldname: string;
}

/** Files sent as `name`, `name[]` or `name[0]`. */
export function filesNamed<T extends NamedFile>(
  files: T[] | undefined,
  name: string,
): T[] {
  return (files ?? []).filter(
    (file) =>
      file.fieldname === name ||
      file.fieldname === `${name}[]` ||
      file.fieldname.startsWith(`${name}[`),
  );
}

/** The caller of a route that both business users and admins can use. */
export function callerOf(auth: AuthContext | undefined): Caller {
  return auth?.actor === 'admin'
    ? ADMIN_CALLER
    : businessCaller(auth?.user.id ?? '');
}
