import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TRANSLATION_FILES, type TranslationFiles } from './translation-files';
import { TranslationSources } from './translation-sources';
import { translateAttributes } from './translate-attributes';
import {
  TRANSLATION_SERVICE,
  type TranslationService,
  type TranslationSource,
} from './translation.types';

export const TRANSLATION_JOBS = {
  constants: 'constants',
  content: 'content',
} as const;

export interface TranslationJob {
  /** Key of a registered `TranslationSource`. */
  key: string;
  /** Row id, for the "content" mode. */
  id?: string;
}

/**
 * The work of the old `MainTranslationProcess` jobs, for every active language:
 * - constants: all rows of a small table, translated into `temp_data` under the key `<Key>.<lang>`;
 * - content: one row, translated into a JSON file whose path is kept on the row.
 */
@Injectable()
export class TranslationProcessor {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(TRANSLATION_SERVICE) private readonly service: TranslationService,
    @Inject(TRANSLATION_FILES) private readonly files: TranslationFiles,
    private readonly sources: TranslationSources,
  ) {}

  run(jobName: string, job: TranslationJob): Promise<void> {
    if (jobName === TRANSLATION_JOBS.constants) {
      return this.translateConstants(job.key);
    }
    if (jobName === TRANSLATION_JOBS.content && job.id) {
      return this.translateContent(job.key, job.id);
    }
    return Promise.reject(new Error(`Unknown translation job "${jobName}"`));
  }

  async translateConstants(key: string): Promise<void> {
    const source = this.sources.get(key);
    const rows = await source.loadAll();

    for (const lang of await this.activeLanguages()) {
      const translated: Record<string, unknown>[] = [];
      for (const row of rows) {
        const values = Object.fromEntries(
          source.attributes.map((name) => [name, row[name]]),
        );
        translated.push({
          ...row,
          ...(await this.translate(source, row, values, lang)),
        });
      }
      const tempKey = `${key}.${lang}`;
      await this.prisma.$transaction([
        this.prisma.tempData.deleteMany({ where: { key: tempKey } }),
        this.prisma.tempData.create({
          data: { key: tempKey, data: toJson(translated) },
        }),
      ]);
    }
  }

  async translateContent(key: string, id: string): Promise<void> {
    const source = this.sources.get(key);
    const row = await source.loadOne?.(id);
    if (!row) {
      return;
    }
    const values = Object.fromEntries(
      source.attributes.map((name) => [name, row.values[name]]),
    );

    let path = row.translateFilePath;
    for (const lang of await this.activeLanguages()) {
      const data = await this.translate(source, row.values, values, lang);
      path = await this.files.save(path, id, lang, data);
    }
    if (path && path !== row.translateFilePath) {
      await source.saveFilePath?.(id, path);
    }
  }

  /** Machine translation of `values`, except the attributes whose text the source already knows. */
  private async translate(
    source: TranslationSource,
    row: Record<string, unknown>,
    values: Record<string, unknown>,
    lang: string,
  ): Promise<Record<string, string>> {
    const known = Object.fromEntries(
      Object.entries((await source.knownTexts?.(row, lang)) ?? {}).filter(
        ([name, text]) => source.attributes.includes(name) && text !== '',
      ),
    );
    const rest = Object.fromEntries(
      Object.entries(values).filter(([name]) => !(name in known)),
    );
    return {
      ...(await translateAttributes(this.service, rest, lang)),
      ...known,
    };
  }

  private async activeLanguages(): Promise<string[]> {
    const languages = await this.prisma.languagesTranslation.findMany({
      where: { status: 1, code: { not: null } },
      select: { code: true },
    });
    return languages.flatMap(({ code }) => (code ? [code] : []));
  }
}

/** Dates and decimals of a row become plain JSON, as Laravel's `toArray()` did. */
function toJson(value: unknown): never {
  return JSON.parse(JSON.stringify(value)) as never;
}
