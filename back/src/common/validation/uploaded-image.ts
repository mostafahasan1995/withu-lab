import { ValidationFailedException } from './validation-failed.exception';

const IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/bmp',
  'image/gif',
  'image/svg+xml',
  'image/webp',
];

interface Upload {
  mimetype: string;
  buffer: Buffer;
}

const fail = (
  path: string,
  rule: string,
  fallback: string,
  args: Record<string, unknown> = {},
) => new ValidationFailedException([{ path, rule, args, fallback }]);

/** Laravel `image` (and `max:<kilobytes>` when given) for an uploaded file. */
export function assertImageUpload(
  file: Upload,
  field: string,
  maxKb?: number,
): void {
  if (!IMAGE_TYPES.includes(file.mimetype)) {
    throw fail(field, 'image', `The ${field} must be an image.`);
  }
  if (maxKb !== undefined && file.buffer.length > maxKb * 1024) {
    throw fail(
      field,
      'max_file',
      `The ${field} may not be greater than ${maxKb} kilobytes.`,
      { max: maxKb },
    );
  }
}
