import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { UploadedFile } from '../storage/storage.types';

const IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/bmp',
  'image/gif',
  'image/svg+xml',
  'image/webp',
];

const MIME_OF: Record<string, string> = {
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

function fail(
  field: string,
  rule: string,
  fallback: string,
  args: Record<string, unknown> = {},
): never {
  throw new ValidationFailedException([{ path: field, rule, args, fallback }]);
}

/** Laravel rule `image`. */
export function assertImage(file: UploadedFile, field: string): void {
  if (!IMAGE_TYPES.includes(file.mimetype)) {
    fail(field, 'image', `The ${field} must be an image.`);
  }
}

/** Laravel rules `mimes:<extensions>|max:<kilobytes>`. */
export function assertMimesMax(
  file: UploadedFile,
  field: string,
  extensions: string[],
  maxKb: number,
): void {
  const allowed = extensions.map((extension) => MIME_OF[extension]);
  if (!allowed.includes(file.mimetype)) {
    const values = extensions.join(', ');
    fail(field, 'mimes', `The ${field} must be a file of type: ${values}.`, {
      values,
    });
  }
  if (file.buffer.length > maxKb * 1024) {
    fail(
      field,
      'max_file',
      `The ${field} may not be greater than ${maxKb} kilobytes.`,
      { max: maxKb },
    );
  }
}
