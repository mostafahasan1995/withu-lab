/** An uploaded file as multer hands it over. */
export type UploadedFile = Express.Multer.File;

/** Where uploaded files live. Dev: local disk. Production: S3 (see `src/infra/storage`). */
export interface FileStorage {
  /** Stores the file under `folder` and returns its stored path or URL. */
  save(file: UploadedFile, folder: string): Promise<string>;
  delete(path: string): Promise<void>;
}

/** Provider name; the infra `StorageModule` provides it (local disk or S3). */
export const FILE_STORAGE = 'FILE_STORAGE';
