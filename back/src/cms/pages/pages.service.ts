import { Injectable, OnModuleInit } from '@nestjs/common';
import {
  type PageRequest,
  paginateOrAll,
} from '../../common/pagination/paginate';
import { toApiRow } from '../../common/serialization/to-api-row';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { Page } from '../../generated/prisma/client';
import { isId } from '../../infra/http/problems';
import { TranslationDispatcher } from '../../infra/translation/translation-dispatcher';
import { TranslationSources } from '../../infra/translation/translation-sources';
import { PrismaService } from '../../prisma/prisma.service';
import { closeItemGap, closeMenuGap } from '../support/reorder';
import { AddPageDto, UpdatePageDto } from './page.dto';

const KEY = 'Pages';

/** Old page rows have no translation file, so `translated_data` is always null. */
const present = (page: Page) => ({
  ...toApiRow(page),
  translated_data: null,
});

@Injectable()
export class PagesService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sources: TranslationSources,
    private readonly translation: TranslationDispatcher,
  ) {}

  /** Pages are a lookup: all rows are translated together (old `PageObserver`). */
  onModuleInit(): void {
    this.sources.register({
      key: KEY,
      attributes: [
        'name',
        'title',
        'sub_title',
        'body',
        'meta_keywords',
        'meta_description',
      ],
      loadAll: async () =>
        (await this.prisma.page.findMany()).map((row) => toApiRow(row)),
    });
  }

  async show(id: string) {
    return present(await this.require(id));
  }

  list(page: PageRequest) {
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.page.findMany({
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip,
            take,
          })
        ).map(present),
      () => this.prisma.page.count(),
      page,
    );
  }

  async add(dto: AddPageDto) {
    const page = await this.prisma.page.create({ data: toColumns(dto) });
    await this.translation.constants(KEY);
    return present(page);
  }

  /** Returns the number of updated rows, like the old query-builder update. */
  async update(id: string, dto: UpdatePageDto): Promise<number> {
    await this.require(id);
    const { count } = await this.prisma.page.updateMany({
      where: { id },
      data: toColumns(dto),
    });
    await this.translation.constants(KEY);
    return count;
  }

  async remove(id: string): Promise<true> {
    await this.require(id);
    await this.prisma.$transaction(async (tx) => {
      for (const menu of await tx.menu.findMany({ where: { pageId: id } })) {
        await closeMenuGap(tx, menu);
      }
      for (const item of await tx.item.findMany({ where: { pageId: id } })) {
        await closeItemGap(tx, item);
      }
      await tx.page.delete({ where: { id } });
    });
    await this.translation.constants(KEY);
    return true;
  }

  /** Laravel `exists:pages,id` on the path id. */
  private async require(id: string): Promise<Page> {
    const page = isId(id)
      ? await this.prisma.page.findUnique({ where: { id } })
      : null;
    if (!page) {
      throw ruleFailure('id', 'exists');
    }
    return page;
  }
}

function toColumns(dto: AddPageDto) {
  return {
    name: dto.name,
    title: dto.title,
    subTitle: dto.sub_title,
    status: dto.status,
    body: dto.body,
    serialNumber: dto.serial_number,
    metaKeywords: dto.meta_keywords,
    metaDescription: dto.meta_description,
  };
}
