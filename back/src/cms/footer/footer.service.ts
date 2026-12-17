import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { toApiRow } from '../../common/serialization/to-api-row';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { Prisma } from '../../generated/prisma/client';
import { isId } from '../../infra/http/problems';
import {
  FILE_STORAGE,
  type StorageAdapter,
  type UploadedFile,
} from '../../infra/storage/storage.types';
import {
  TRANSLATION_FILES,
  type TranslationFiles,
} from '../../infra/translation';
import { TranslationDispatcher } from '../../infra/translation/translation-dispatcher';
import { TranslationSources } from '../../infra/translation/translation-sources';
import { PrismaService } from '../../prisma/prisma.service';
import { translatedData } from '../support/translated-data';
import type {
  FooterInput,
  GroupInput,
  ItemInput,
  SocialMediaInput,
} from './footer-request';

export const FOOTER_FOLDER = 'images/SettingsSection/Footer';
const KEYS = {
  footer: 'Footers',
  group: 'FooterGroups',
  item: 'FooterItems',
} as const;
const HIDDEN = ['createdAt', 'updatedAt'];

interface Reference {
  path: string;
  table: 'footer' | 'socialMedia' | 'group' | 'item' | 'page';
  id: string;
}

/** What a crud call changed: stale files to delete and rows to translate. */
interface Outcome {
  stale: string[];
  translate: { key: string; id: string }[];
}

@Injectable()
export class FooterService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: StorageAdapter,
    @Inject(TRANSLATION_FILES) private readonly files: TranslationFiles,
    private readonly sources: TranslationSources,
    private readonly translation: TranslationDispatcher,
  ) {}

  /** Footer texts are translated per row (old Footer, Group and Item observers). */
  onModuleInit(): void {
    this.register(
      KEYS.footer,
      ['introduction', 'copyright'],
      this.prisma.footer,
    );
    this.register(KEYS.group, ['name'], this.prisma.group);
    this.register(KEYS.item, ['content'], this.prisma.item);
  }

  async index() {
    const footers = await this.prisma.footer.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        socialMedia: { orderBy: { createdAt: 'asc' } },
        groups: {
          orderBy: { createdAt: 'asc' },
          include: { items: { orderBy: { sort: 'asc' } } },
        },
      },
    });
    return Promise.all(
      footers.map(async ({ socialMedia, groups, ...footer }) => ({
        ...(await this.withTranslation(footer)),
        social_medias: socialMedia.map((row) => toApiRow(row, HIDDEN)),
        groups: await Promise.all(
          groups.map(async ({ items, ...group }) => ({
            ...(await this.withTranslation(group)),
            items: await Promise.all(
              items.map((item) => this.withTranslation(item)),
            ),
          })),
        ),
      })),
    );
  }

  async crud(input: FooterInput): Promise<true> {
    await this.assertExist(references(input));
    const outcome: Outcome = { stale: [], translate: [] };

    await this.prisma.$transaction(async (tx) => {
      const footerId = await this.saveFooter(tx, input, outcome);
      for (const social of input.social_media ?? []) {
        await this.saveSocial(tx, footerId, social, outcome);
      }
      for (const group of input.groups ?? []) {
        await this.saveGroup(tx, footerId, group, outcome);
      }
    });

    await Promise.all(outcome.stale.map((path) => this.storage.delete(path)));
    for (const { key, id } of outcome.translate) {
      await this.translation.content(key, id);
    }
    return true;
  }

  /** Saves the footer's own fields; answers its id. */
  private async saveFooter(
    tx: Prisma.TransactionClient,
    input: FooterInput,
    outcome: Outcome,
  ): Promise<string> {
    const footer = input.id
      ? await tx.footer.findUniqueOrThrow({ where: { id: input.id } })
      : ((await tx.footer.findFirst({
          // The newest footer is the one `index` lists first.
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        })) ?? (await tx.footer.create({ data: {} })));
    const logo = input.logo && (await this.upload(input.logo));
    const removed = !logo && input.remove_logo === true;
    if ((logo || removed) && footer.logo) outcome.stale.push(footer.logo);
    const data = {
      introduction: input.introduction,
      copyright: input.copyright,
      ...(logo ? { logo } : removed ? { logo: null } : {}),
    };
    await tx.footer.update({ where: { id: footer.id }, data });
    outcome.translate.push({ key: KEYS.footer, id: footer.id });
    return footer.id;
  }

  private async saveSocial(
    tx: Prisma.TransactionClient,
    footerId: string,
    input: SocialMediaInput,
    outcome: Outcome,
  ) {
    if (input.operation === 'create') {
      await tx.socialMedia.create({
        data: {
          footerId,
          icon: await this.upload(input.icon as UploadedFile),
          url: input.url,
          name: input.name,
        },
      });
      return;
    }
    const row = await tx.socialMedia.findUniqueOrThrow({
      where: { id: input.id },
    });
    if (input.operation === 'delete') {
      outcome.stale.push(row.icon);
      await tx.socialMedia.delete({ where: { id: row.id } });
      return;
    }
    const icon = input.icon && (await this.upload(input.icon));
    if (icon) outcome.stale.push(row.icon);
    await tx.socialMedia.update({
      where: { id: row.id },
      data: { url: input.url, name: input.name, ...(icon ? { icon } : {}) },
    });
  }

  private async saveGroup(
    tx: Prisma.TransactionClient,
    footerId: string,
    input: GroupInput,
    outcome: Outcome,
  ) {
    if (input.operation === 'delete') {
      const items = await tx.item.findMany({ where: { groupId: input.id } });
      outcome.stale.push(
        ...items.flatMap((item) => (item.icon ? [item.icon] : [])),
      );
      await tx.group.delete({ where: { id: input.id } });
      return;
    }
    const group =
      input.operation === 'create'
        ? await tx.group.create({
            data: { footerId, name: input.name as string },
          })
        : await tx.group.update({
            where: { id: input.id },
            data: { name: input.name },
          });
    outcome.translate.push({ key: KEYS.group, id: group.id });
    for (const item of input.items ?? []) {
      await this.saveItem(tx, group.id, item, outcome);
    }
  }

  private async saveItem(
    tx: Prisma.TransactionClient,
    groupId: string,
    input: ItemInput,
    outcome: Outcome,
  ) {
    if (input.operation === 'create') {
      const item = await tx.item.create({
        data: {
          groupId,
          icon: input.icon ? await this.upload(input.icon) : null,
          sort: input.sort as number,
          ...(await this.pageLink(tx, input)),
        },
      });
      outcome.translate.push({ key: KEYS.item, id: item.id });
      return;
    }
    const row = await tx.item.findUnique({ where: { id: input.id } });
    if (!row) return;
    if (input.operation === 'delete') {
      if (row.icon) outcome.stale.push(row.icon);
      await tx.item.delete({ where: { id: row.id } });
      return;
    }
    const icon = input.icon && (await this.upload(input.icon));
    if (icon && row.icon) outcome.stale.push(row.icon);
    await tx.item.update({
      where: { id: row.id },
      data: {
        content: input.content,
        url: input.url,
        pageId: input.page_id,
        sort: input.sort,
        ...(icon ? { icon } : {}),
      },
    });
    outcome.translate.push({ key: KEYS.item, id: row.id });
  }

  /** A page link takes its text and url from the page (old `processItemData`). */
  private async pageLink(tx: Prisma.TransactionClient, input: ItemInput) {
    const page = input.page_id
      ? await tx.page.findUnique({ where: { id: input.page_id } })
      : null;
    return page
      ? {
          pageId: page.id,
          content: page.name,
          url: `settings/page/show/${page.id}`,
          page: 1,
        }
      : { pageId: input.page_id, content: input.content, url: input.url };
  }

  private upload(file: UploadedFile): Promise<string> {
    return this.storage.save(file, FOOTER_FOLDER);
  }

  /** Laravel `exists:<table>,id` for every id in the form. */
  private async assertExist(refs: Reference[]): Promise<void> {
    const finders = {
      footer: (ids: string[]) =>
        this.prisma.footer.findMany({
          where: { id: { in: ids } },
          select: { id: true },
        }),
      socialMedia: (ids: string[]) =>
        this.prisma.socialMedia.findMany({
          where: { id: { in: ids } },
          select: { id: true },
        }),
      group: (ids: string[]) =>
        this.prisma.group.findMany({
          where: { id: { in: ids } },
          select: { id: true },
        }),
      item: (ids: string[]) =>
        this.prisma.item.findMany({
          where: { id: { in: ids } },
          select: { id: true },
        }),
      page: (ids: string[]) =>
        this.prisma.page.findMany({
          where: { id: { in: ids } },
          select: { id: true },
        }),
    };
    for (const table of Object.keys(finders) as Reference['table'][]) {
      const mine = refs.filter((ref) => ref.table === table);
      const valid = mine.filter((ref) => isId(ref.id));
      const found = new Set(
        (await finders[table](valid.map((ref) => ref.id))).map((row) => row.id),
      );
      const missing = mine.find((ref) => !found.has(ref.id));
      if (missing) {
        throw ruleFailure(missing.path, 'exists');
      }
    }
  }

  private async withTranslation<
    T extends { id: string; translateFilePath: string | null },
  >(row: T) {
    return {
      ...toApiRow(row, HIDDEN),
      translated_data: await translatedData(
        this.files,
        row.translateFilePath,
        row.id,
      ),
    };
  }

  private register(
    key: string,
    attributes: string[],
    table: {
      findMany(): Promise<object[]>;
      findUnique(args: { where: { id: string } }): Promise<unknown>;
      update(args: {
        where: { id: string };
        data: { translateFilePath: string };
      }): Promise<unknown>;
    },
  ) {
    this.sources.register({
      key,
      attributes,
      loadAll: async () => (await table.findMany()).map((row) => toApiRow(row)),
      loadOne: async (id) => {
        const row = (await table.findUnique({ where: { id } })) as
          | (Record<string, unknown> & { translateFilePath: string | null })
          | null;
        return (
          row && {
            id,
            translateFilePath: row.translateFilePath,
            values: Object.fromEntries(attributes.map((a) => [a, row[a]])),
          }
        );
      },
      saveFilePath: async (id, path) => {
        await table.update({
          where: { id },
          data: { translateFilePath: path },
        });
      },
    });
  }
}

function references(input: FooterInput): Reference[] {
  const refs: Reference[] = input.id
    ? [{ path: 'id', table: 'footer', id: input.id }]
    : [];
  input.social_media?.forEach((social, i) => {
    if (social.id) {
      refs.push({
        path: `social_media.${i}.id`,
        table: 'socialMedia',
        id: social.id,
      });
    }
  });
  input.groups?.forEach((group, i) => {
    if (group.id) {
      refs.push({ path: `groups.${i}.id`, table: 'group', id: group.id });
    }
    group.items?.forEach((item, j) => {
      const path = `groups.${i}.items.${j}`;
      if (item.id)
        refs.push({ path: `${path}.id`, table: 'item', id: item.id });
      if (item.page_id)
        refs.push({ path: `${path}.page_id`, table: 'page', id: item.page_id });
    });
  });
  return refs;
}
