import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { toApiRow } from '../../common/serialization/to-api-row';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { Menu } from '../../generated/prisma/client';
import { isId } from '../../infra/http/problems';
import {
  TRANSLATION_FILES,
  type TranslationFiles,
} from '../../infra/translation';
import { TranslationDispatcher } from '../../infra/translation/translation-dispatcher';
import { TranslationSources } from '../../infra/translation/translation-sources';
import { PrismaService } from '../../prisma/prisma.service';
import { closeMenuGap } from '../support/reorder';
import { translatedData } from '../support/translated-data';
import { buildMenuTree } from './menu-tree';
import {
  AddMenuDto,
  MENU_TYPES,
  type MenuTypeName,
  UpdateMenuDto,
  UpdateRankingDto,
} from './menu.dto';

const KEY = 'Menus';

@Injectable()
export class MenusService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(TRANSLATION_FILES) private readonly files: TranslationFiles,
    private readonly sources: TranslationSources,
    private readonly translation: TranslationDispatcher,
  ) {}

  /** The menu text is translated per row (old `MenuObserver`). */
  onModuleInit(): void {
    this.sources.register({
      key: KEY,
      attributes: ['text'],
      loadAll: async () =>
        (await this.prisma.menu.findMany()).map((row) => toApiRow(row)),
      loadOne: async (id) => {
        const row = await this.prisma.menu.findUnique({ where: { id } });
        return (
          row && {
            id: row.id,
            translateFilePath: row.translateFilePath,
            values: { text: row.text },
          }
        );
      },
      saveFilePath: async (id, path) => {
        await this.prisma.menu.update({
          where: { id },
          data: { translateFilePath: path },
        });
      },
    });
  }

  async tree(type: string) {
    if (!(MENU_TYPES as readonly string[]).includes(type)) {
      throw ruleFailure('type', 'in');
    }
    return buildMenuTree(
      await this.prisma.menu.findMany({
        where: { type: type as MenuTypeName },
      }),
    );
  }

  async add(dto: AddMenuDto) {
    const last = await this.prisma.menu.findFirst({
      where: { parentId: null, type: dto.type },
      orderBy: { position: 'desc' },
    });
    const position = last?.position ? last.position + 1 : 1;
    const page = dto.idPage ? await this.requirePage(dto.idPage) : null;
    const menu = await this.prisma.menu.create({
      data: {
        type: dto.type,
        position,
        target: dto.target,
        ...(page
          ? {
              pageId: page.id,
              text: page.name,
              url: `settings/page/show/${page.id}`,
              page: true,
            }
          : { text: dto.text, url: dto.url }),
      },
    });
    await this.translation.content(KEY, menu.id);
    return this.present(menu);
  }

  async update(id: string, dto: UpdateMenuDto) {
    await this.require(id);
    const menu = await this.prisma.menu.update({
      where: { id },
      data: { text: dto.text, url: dto.url, target: dto.target },
    });
    await this.translation.content(KEY, menu.id);
    return this.present(menu);
  }

  async updateRanking(dto: UpdateRankingDto): Promise<true> {
    const entries = dto.menu ?? [];
    await this.requireAll(
      entries.flatMap((e) => (e.parent_id ? [e.id, e.parent_id] : [e.id])),
    );
    await this.prisma.$transaction(
      entries.map((entry) =>
        this.prisma.menu.updateMany({
          where: { id: entry.id },
          data: { parentId: entry.parent_id ?? null, position: entry.position },
        }),
      ),
    );
    return true;
  }

  async remove(id: string): Promise<true> {
    const menu = await this.require(id);
    await this.prisma.$transaction(async (tx) => {
      await closeMenuGap(tx, menu);
      await tx.menu.delete({ where: { id } });
    });
    return true;
  }

  /** Laravel `exists:menus,id`. */
  private async require(id: string): Promise<Menu> {
    const menu = isId(id)
      ? await this.prisma.menu.findUnique({ where: { id } })
      : null;
    if (!menu) {
      throw ruleFailure('id', 'exists');
    }
    return menu;
  }

  private async requireAll(ids: string[]): Promise<void> {
    const unique = [...new Set(ids)];
    const found = unique.every(isId)
      ? await this.prisma.menu.count({ where: { id: { in: unique } } })
      : -1;
    if (found !== unique.length) {
      throw ruleFailure('menu', 'exists');
    }
  }

  private async requirePage(id: string) {
    const page = isId(id)
      ? await this.prisma.page.findUnique({ where: { id } })
      : null;
    if (!page) {
      throw ruleFailure('idPage', 'exists');
    }
    return page;
  }

  private async present(menu: Menu) {
    return {
      ...toApiRow(menu, ['createdAt', 'updatedAt']),
      page: menu.page ? 1 : 0,
      translated_data: await translatedData(
        this.files,
        menu.translateFilePath,
        menu.id,
      ),
    };
  }
}
