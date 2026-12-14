import { Injectable } from '@nestjs/common';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { Prisma, SitePageKey } from '../../generated/prisma/client';
import { isId, notFoundData } from '../../infra/http/problems';
import { PrismaService } from '../../prisma/prisma.service';
import {
  isSameIdSet,
  isSitePageKey,
  presentSitePage,
  sitePageColumns,
} from './site-page-content';
import {
  AddSitePageItemDto,
  ReorderSitePageItemsDto,
  UpdateSitePageDto,
  UpdateSitePageItemDto,
} from './site-page.dto';

type Tx = Prisma.TransactionClient;

/**
 * The site's fixed pages (terms, privacy policy, contact us): a hero, contact details and an
 * ordered list of clauses. The admin edits them; anyone can read them. Every write answers the
 * whole page, so the dashboard shows exactly what was stored.
 */
@Injectable()
export class SitePagesService {
  constructor(private readonly prisma: PrismaService) {}

  async show(key: string) {
    return this.read(this.prisma, requireKey(key));
  }

  /** Saves the hero and contact fields that were sent; the first save creates the row. */
  async update(key: string, dto: UpdateSitePageDto) {
    const pageKey = requireKey(key);
    const columns = sitePageColumns(dto);
    await this.prisma.sitePage.upsert({
      where: { key: pageKey },
      create: { key: pageKey, ...columns },
      update: columns,
    });
    return this.read(this.prisma, pageKey);
  }

  /** A new clause at the end of the list. */
  async addItem(key: string, dto: AddSitePageItemDto) {
    const pageKey = requireKey(key);
    return this.prisma.$transaction(async (tx) => {
      const page = await tx.sitePage.upsert({
        where: { key: pageKey },
        create: { key: pageKey },
        update: {},
      });
      const last = await tx.sitePageItem.aggregate({
        where: { sitePageId: page.id },
        _max: { position: true },
      });
      await tx.sitePageItem.create({
        data: {
          sitePageId: page.id,
          title: dto.title,
          description: dto.description || null,
          position: (last._max.position ?? 0) + 1,
        },
      });
      return this.read(tx, pageKey);
    });
  }

  async updateItem(key: string, id: string, dto: UpdateSitePageItemDto) {
    const pageKey = requireKey(key);
    await this.requireItem(this.prisma, pageKey, id);
    await this.prisma.sitePageItem.update({
      where: { id },
      data: {
        title: dto.title,
        description:
          dto.description === undefined ? undefined : dto.description || null,
      },
    });
    return this.read(this.prisma, pageKey);
  }

  /**
   * Deletes a clause; the ones after it move up one position. The page row is touched, so the
   * website's «آخر تحديث» counts the deletion too.
   */
  async removeItem(key: string, id: string) {
    const pageKey = requireKey(key);
    return this.prisma.$transaction(async (tx) => {
      const item = await this.requireItem(tx, pageKey, id);
      await tx.sitePageItem.delete({ where: { id } });
      await tx.sitePageItem.updateMany({
        where: { sitePageId: item.sitePageId, position: { gt: item.position } },
        data: { position: { decrement: 1 } },
      });
      await tx.sitePage.update({
        where: { id: item.sitePageId },
        data: { updatedAt: new Date() },
      });
      return this.read(tx, pageKey);
    });
  }

  /** `ids` must be every clause of the page once; they get positions 1, 2, ... in that order. */
  async reorder(key: string, dto: ReorderSitePageItemsDto) {
    const pageKey = requireKey(key);
    return this.prisma.$transaction(async (tx) => {
      const items = await tx.sitePageItem.findMany({
        where: { sitePage: { key: pageKey } },
        select: { id: true },
      });
      if (
        !isSameIdSet(
          items.map((item) => item.id),
          dto.ids,
        )
      ) {
        throw ruleFailure('ids', 'in');
      }
      for (const [index, id] of dto.ids.entries()) {
        await tx.sitePageItem.update({
          where: { id },
          data: { position: index + 1 },
        });
      }
      return this.read(tx, pageKey);
    });
  }

  private async read(db: Tx, key: SitePageKey) {
    const page = await db.sitePage.findUnique({
      where: { key },
      include: {
        items: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] },
      },
    });
    if (!page) {
      return presentSitePage(key, null, []);
    }
    const { items, ...row } = page;
    return presentSitePage(key, row, items);
  }

  /** The clause `id` of this page, else 404. */
  private async requireItem(db: Tx, key: SitePageKey, id: string) {
    const item = isId(id)
      ? await db.sitePageItem.findFirst({
          where: { id, sitePage: { key } },
        })
      : null;
    if (!item) {
      throw notFoundData();
    }
    return item;
  }
}

/** Unknown page keys answer 404 "not found data". */
function requireKey(key: string): SitePageKey {
  if (!isSitePageKey(key)) {
    throw notFoundData();
  }
  return key;
}
