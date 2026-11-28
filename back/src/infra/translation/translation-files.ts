import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { randomBytes } from 'node:crypto';

/** Provider name of the translation file store. */
export const TRANSLATION_FILES = 'TRANSLATION_FILES';

/**
 * Per-row translations kept in a JSON file, as the old `translate_file_path` columns do.
 * One file holds many rows; entries are keyed `<id>_<lang>`.
 */
export interface TranslationFiles {
  /** Stores the translations of a row for a language. Returns the file path (created when `path` is null). */
  save(
    path: string | null,
    id: string,
    lang: string,
    data: Record<string, string>,
  ): Promise<string>;
  /** Reads the translations of a row for a language. Returns null when there are none. */
  read(
    path: string,
    id: string,
    lang: string,
  ): Promise<Record<string, string> | null>;
}

type FileContent = Record<string, Record<string, string>>;

export class LocalTranslationFiles implements TranslationFiles {
  private readonly root: string;

  constructor(rootDir: string) {
    this.root = resolve(rootDir);
  }

  async save(
    path: string | null,
    id: string,
    lang: string,
    data: Record<string, string>,
  ): Promise<string> {
    const filePath = path ?? `trans_${randomBytes(6).toString('hex')}.json`;
    const content = (await this.load(filePath)) ?? {};
    content[`${id}_${lang}`] = data;
    const target = this.absolute(filePath);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, JSON.stringify(content), 'utf8');
    return filePath;
  }

  async read(
    path: string,
    id: string,
    lang: string,
  ): Promise<Record<string, string> | null> {
    return (await this.load(path))?.[`${id}_${lang}`] ?? null;
  }

  private async load(path: string): Promise<FileContent | null> {
    try {
      return JSON.parse(
        await readFile(this.absolute(path), 'utf8'),
      ) as FileContent;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  private absolute(path: string): string {
    const target = resolve(join(this.root, path));
    if (!target.startsWith(this.root + sep)) {
      throw new Error('Path is outside the translations folder');
    }
    return target;
  }
}
