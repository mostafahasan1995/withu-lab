import { AnyFilesInterceptor } from '@nestjs/platform-express';
import type { AuthContext } from '../../auth/accounts';
import { ADMIN_CALLER, businessCaller, type Caller } from './caller';
import { UNIT_IMAGES_PER_REQUEST } from './media.service';

/** The video; photos have their own, lower limit (MediaService.assertUnitImage). */
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
/** Gallery photos plus the cover and the video; more files answer 400 "Too many files". */
export const MAX_UPLOAD_FILES = UNIT_IMAGES_PER_REQUEST + 2;

/** Multipart with any file fields (unit images and video); JSON bodies pass through. */
export const ANY_FILES = AnyFilesInterceptor({
  limits: { fileSize: MAX_UPLOAD_BYTES, files: MAX_UPLOAD_FILES },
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
