import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { UploadedFile, UrlStorageAdapter } from './storage.types';
import { normalizeFolder, storedFileName } from './stored-file-name';

/** Local-disk storage for development and tests. */
export class LocalFileStorage implements UrlStorageAdapter {
  private readonly root: string;

  constructor(
    rootDir: string,
    private readonly publicUrl = '',
  ) {
    this.root = resolve(rootDir);
  }

  async save(file: UploadedFile, folder: string): Promise<string> {
    const path = `${normalizeFolder(folder)}/${storedFileName(file.originalname)}`;
    const target = this.absolute(path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, file.buffer);
    return path;
  }

  async delete(path: string): Promise<void> {
    await rm(this.absolute(path), { force: true });
  }

  url(path: string): string {
    return `${this.publicUrl.replace(/\/+$/, '')}/${path}`;
  }

  /** Resolves inside the root only, so a stored path can never reach other files. */
  absolute(path: string): string {
    const target = resolve(join(this.root, path));
    if (!target.startsWith(this.root + sep)) {
      throw new Error('Path is outside the storage folder');
    }
    return target;
  }
}
