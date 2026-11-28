import { FileStorage, UploadedFile } from '../common/storage/file-storage';
import { ruleFailure } from '../common/validation/rule-failure';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const IMAGE_TYPES = /^image\/(jpeg|png|gif|svg\+xml)$/;

/** Old rule `image|mimes:jpeg,png,jpg,gif,svg` (the size limit is set on the upload). */
export function assertImage(
  file: UploadedFile | undefined,
  field: string,
): void {
  if (file && !IMAGE_TYPES.test(file.mimetype)) {
    throw ruleFailure(field, 'image');
  }
}

/** Stores the new file and removes the one it replaces. Returns the new path. */
export async function replaceFile(
  storage: FileStorage,
  file: UploadedFile,
  folder: string,
  oldPath: string | null,
): Promise<string> {
  const path = await storage.save(file, folder);
  if (oldPath) {
    await storage.delete(oldPath);
  }
  return path;
}

/** Multer's `{ field: [file] }` as `{ field: file }` for single-file fields. */
export function firstFiles(
  files: Record<string, UploadedFile[]>,
): Partial<Record<string, UploadedFile>> {
  return Object.fromEntries(
    Object.entries(files).map(([field, [file]]) => [field, file]),
  );
}
