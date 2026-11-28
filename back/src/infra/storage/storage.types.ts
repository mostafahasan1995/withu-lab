/** Provider name of the file storage. Matches the token of `src/common/storage/file-storage.ts`. */
export const FILE_STORAGE = 'FILE_STORAGE';

/** The part of a Multer memory-storage file that the adapters need. */
export interface UploadedFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}

/** Same method signatures as the `FileStorage` interface of the auth module. */
export interface StorageAdapter {
  /** Stores the file under `folder` and returns its path (not a URL). */
  save(file: UploadedFile, folder: string): Promise<string>;
  /** Deletes a stored file. A missing file is not an error. */
  delete(path: string): Promise<void>;
}

export interface UrlStorageAdapter extends StorageAdapter {
  /** Public URL of a stored path. */
  url(path: string): string;
}
