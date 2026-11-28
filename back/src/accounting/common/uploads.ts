import { UploadedFile } from '../../common/storage/file-storage';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';

export interface UploadRules {
  mimes: readonly string[];
  maxKb: number;
}

/** Laravel `file|mimes:...|max:kb` for an optional upload. */
export function assertUpload(
  file: UploadedFile | undefined,
  field: string,
  { mimes, maxKb }: UploadRules,
): void {
  if (!file) return;
  const extension = file.originalname.split('.').pop()?.toLowerCase() ?? '';
  if (!mimes.includes(extension)) {
    const values = mimes.join(', ');
    throw new ValidationFailedException([
      {
        path: field,
        rule: 'mimes',
        args: { values },
        fallback: `The ${field} must be a file of type: ${values}.`,
      },
    ]);
  }
  if (file.size > maxKb * 1024) {
    throw new ValidationFailedException([
      {
        path: field,
        rule: 'max_file',
        args: { max: maxKb },
        fallback: `The ${field} may not be greater than ${maxKb} kilobytes.`,
      },
    ]);
  }
}

/** Upload limit applied by multer; the per-route `max` rule is checked by `assertUpload`. */
export const MULTER_LIMITS = { limits: { fileSize: 20 * 1024 * 1024 } };
