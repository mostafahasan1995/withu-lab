import { Injectable } from '@nestjs/common';
import { LISTED_UNIT } from '../../catalog/common/listed-unit';
import { UnitSearchService } from '../../catalog/search/unit-search.service';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { Prisma } from '../../generated/prisma/client';
import { isId, notFoundData } from '../../infra/http/problems';
import { PrismaService } from '../../prisma/prisma.service';
import { UNIT_MORPH_TYPE } from '../social-support';
import {
  coverOf,
  type ListRow,
  nameTaken,
  noteOf,
  presentList,
} from './favorite-list-content';
import {
  CreateFavoriteListDto,
  FavoriteListNameDto,
  FavoriteNoteDto,
} from './favorite-lists.dto';

type Db = Prisma.TransactionClient | PrismaService;

/** A tenant's own lists; the automatic "recently viewed" list of the apps (status true) is not one. */
const own = (tenantId: string) =>
  ({
    userOrdinaryId: tenantId,
    status: false,
  }) satisfies Prisma.FavoriteWhereInput;

/** The units of a list that are shown: the ones the public stays search lists. */
const SHOWN = { unit: LISTED_UNIT } satisfies Prisma.UnitFavoriteWhereInput;

/** Newest added first (the list page and the cover). */
const NEWEST_FIRST = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.UnitFavoriteOrderByWithRelationInput[];

/**
 * The tenant's favourite lists of the web (design A08, «المفضلة»), on the same `favorites` /
 * `unit_favorite` tables as the apps' `ordinaries/favorite/*` routes, which keep working as they
 * did. Unlike the old `add`, a unit may be in several lists. Every route reads the list together
 * with the signed-in tenant, so another tenant's list answers 404.
 */
@Injectable()
export class FavoriteListsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly search: UnitSearchService,
  ) {}

  /** Every own list, oldest first; `unitId`: whether each list holds that unit (`has_unit`). */
  async lists(tenantId: string, unitId?: string) {
    const lists = await this.prisma.favorite.findMany({
      where: own(tenantId),
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const holding =
      unitId === undefined
        ? undefined
        : new Set(
            isId(unitId)
              ? (
                  await this.prisma.unitFavorite.findMany({
                    where: { unitId, favorite: own(tenantId) },
                    select: { favoriteId: true },
                  })
                ).map((row) => row.favoriteId)
              : [],
          );
    return this.present(lists, holding);
  }

  /** «اضافة قائمة»: a new list (name unique per tenant), with the unit when one is sent. */
  async create(tenantId: string, dto: CreateFavoriteListDto) {
    const unitId = dto.unit_id || null;
    if (unitId !== null) {
      await this.assertListed(unitId);
    }
    const list = await this.prisma.$transaction(async (tx) => {
      await this.lockTenant(tx, tenantId);
      await this.assertFreeName(tx, tenantId, dto.name);
      const created = await tx.favorite.create({
        data: { userOrdinaryId: tenantId, groupName: dto.name },
      });
      if (unitId !== null) {
        await tx.unitFavorite.create({
          data: { favoriteId: created.id, unitId },
        });
      }
      return created;
    });
    const [presented] = await this.present([list]);
    return presented;
  }

  /** One own list with its shown units (stay cards, newest added first) and their notes. */
  async show(tenantId: string, id: string) {
    const list = await this.findOwn(id, tenantId);
    const items = await this.prisma.unitFavorite.findMany({
      where: { favoriteId: list.id },
      orderBy: NEWEST_FIRST,
    });
    const cards = await this.search.cards(
      items.map((item) => item.unitId),
      tenantId,
    );
    const byUnit = new Map(items.map((item) => [item.unitId, item]));
    const [presented] = await this.present([list]);
    return {
      ...presented,
      units: cards.map((card) => {
        const item = byUnit.get(card.id);
        return {
          ...card,
          note: item?.note ?? null,
          added_at: item ? item.createdAt.toISOString() : null,
        };
      }),
    };
  }

  /** «تعديل الاسم». */
  async rename(tenantId: string, id: string, dto: FavoriteListNameDto) {
    const list = await this.findOwn(id, tenantId);
    const saved = await this.prisma.$transaction(async (tx) => {
      await this.lockTenant(tx, tenantId);
      await this.assertFreeName(tx, tenantId, dto.name, list.id);
      return tx.favorite.update({
        where: { id: list.id },
        data: { groupName: dto.name },
      });
    });
    const [presented] = await this.present([saved]);
    return presented;
  }

  /** «حذف»: the list and its rows go; the units themselves are untouched. */
  async remove(tenantId: string, id: string) {
    const list = await this.findOwn(id, tenantId);
    await this.prisma.favorite.delete({ where: { id: list.id } });
    return true;
  }

  /** «+» of the heart's «إضافة الى»: puts a listed unit in the list (again: no change). */
  async addUnit(tenantId: string, id: string, unitId: string) {
    const list = await this.findOwn(id, tenantId);
    await this.assertListed(unitId);
    await this.prisma.unitFavorite.upsert({
      where: { favoriteId_unitId: { favoriteId: list.id, unitId } },
      update: {},
      create: { favoriteId: list.id, unitId },
    });
    const [presented] = await this.present([list]);
    return presented;
  }

  /** The red heart of the list page and the check of «إضافة الى»: takes the unit out. */
  async removeUnit(tenantId: string, id: string, unitId: string) {
    const list = await this.findOwn(id, tenantId);
    const { count } = isId(unitId)
      ? await this.prisma.unitFavorite.deleteMany({
          where: { favoriteId: list.id, unitId },
        })
      : { count: 0 };
    if (count === 0) {
      throw notFoundData();
    }
    const [presented] = await this.present([list]);
    return presented;
  }

  /** «ملاحظة على الوحدة»: the note of a unit in one list (empty clears it). */
  async setNote(
    tenantId: string,
    id: string,
    unitId: string,
    dto: FavoriteNoteDto,
  ) {
    const list = await this.findOwn(id, tenantId);
    const item = isId(unitId)
      ? await this.prisma.unitFavorite.findUnique({
          where: { favoriteId_unitId: { favoriteId: list.id, unitId } },
        })
      : null;
    if (!item) {
      throw notFoundData();
    }
    const saved = await this.prisma.unitFavorite.update({
      where: { id: item.id },
      data: { note: noteOf(dto.note) },
    });
    return { list_id: list.id, unit_id: saved.unitId, note: saved.note };
  }

  /** Every unit in the tenant's own lists: the filled hearts of the stay cards. */
  async savedUnitIds(tenantId: string) {
    const rows = await this.prisma.unitFavorite.findMany({
      where: { favorite: own(tenantId) },
      distinct: ['unitId'],
      select: { unitId: true },
    });
    return { unit_ids: rows.map((row) => row.unitId) };
  }

  /** «شوهدت مؤخراً»: the units the tenant opened lately (newest first), as stay cards. */
  async recentViews(tenantId: string) {
    const views = await this.prisma.unitView.findMany({
      where: { userOrdinaryId: tenantId },
      orderBy: [{ viewedAt: 'desc' }, { id: 'desc' }],
    });
    const cards = await this.search.cards(
      views.map((view) => view.unitId),
      tenantId,
    );
    const viewedAt = new Map(views.map((view) => [view.unitId, view.viewedAt]));
    return cards.map((card) => ({
      ...card,
      viewed_at: viewedAt.get(card.id)?.toISOString() ?? null,
    }));
  }

  /** Lists with the count and the cover of their shown units. */
  private async present(lists: ListRow[], holding?: Set<string>) {
    if (lists.length === 0) {
      return [];
    }
    const ids = lists.map((list) => list.id);
    const [counts, newest] = await Promise.all([
      this.prisma.unitFavorite.groupBy({
        by: ['favoriteId'],
        where: { favoriteId: { in: ids }, ...SHOWN },
        _count: { _all: true },
      }),
      this.prisma.favorite.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          units: {
            where: SHOWN,
            orderBy: NEWEST_FIRST,
            take: 1,
            select: { unit: { select: { id: true, mainImage: true } } },
          },
        },
      }),
    ]);
    const covers = await this.covers(
      newest.flatMap((list) => list.units.map((item) => item.unit)),
    );
    const countOf = new Map(
      counts.map((row) => [row.favoriteId, row._count._all]),
    );
    const coverOfList = new Map(
      newest.map((list) => {
        const unit = list.units[0]?.unit;
        return [list.id, unit ? (covers.get(unit.id) ?? null) : null];
      }),
    );
    return lists.map((list) =>
      presentList(
        list,
        countOf.get(list.id) ?? 0,
        coverOfList.get(list.id) ?? null,
        holding?.has(list.id),
      ),
    );
  }

  /** The card photo of each unit (`main-image`, else its first photo). */
  private async covers(units: { id: string; mainImage: string | null }[]) {
    const bare = units.filter((unit) => !unit.mainImage?.trim());
    const photos = bare.length
      ? await this.prisma.image.findMany({
          where: {
            imageableType: UNIT_MORPH_TYPE,
            imageableId: { in: bare.map((unit) => unit.id) },
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { imageableId: true, url: true },
        })
      : [];
    return new Map(
      units.map((unit) => [
        unit.id,
        coverOf(
          unit.mainImage,
          photos
            .filter((photo) => photo.imageableId === unit.id)
            .map((photo) => photo.url),
        ),
      ]),
    );
  }

  private async findOwn(id: string, tenantId: string) {
    const list = isId(id)
      ? await this.prisma.favorite.findFirst({
          where: { id, ...own(tenantId) },
        })
      : null;
    if (!list) {
      throw notFoundData();
    }
    return list;
  }

  /** 422 `exists` on `unit_id` for a unit the public search does not list. */
  private async assertListed(unitId: string) {
    const found = isId(unitId)
      ? await this.prisma.unit.count({ where: { id: unitId, ...LISTED_UNIT } })
      : 0;
    if (!found) {
      throw ruleFailure('unit_id', 'exists');
    }
  }

  /** Two saves of the same tenant at once: the second waits, then sees the first name. */
  private async lockTenant(tx: Prisma.TransactionClient, tenantId: string) {
    await tx.$queryRaw`SELECT id FROM user_ordinaries WHERE id = ${tenantId}::uuid FOR UPDATE`;
  }

  private async assertFreeName(
    db: Db,
    tenantId: string,
    name: string,
    exceptId?: string,
  ) {
    const taken = await db.favorite.count({
      where: {
        ...own(tenantId),
        groupName: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    if (taken > 0) {
      throw nameTaken();
    }
  }
}
