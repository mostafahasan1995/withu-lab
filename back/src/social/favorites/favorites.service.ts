import { Inject, Injectable } from '@nestjs/common';
import { toApiRow } from '../../common/serialization/to-api-row';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { Prisma } from '../../generated/prisma/client';
import { isId, notFoundData } from '../../infra/http/problems';
import {
  TRANSLATION_FILES,
  type TranslationFiles,
} from '../../infra/translation';
import { PrismaService } from '../../prisma/prisma.service';
import { translatedData } from '../../cms/support/translated-data';
import { TIMESTAMPS, UNIT_MORPH_TYPE, today } from '../social-support';
import { AddFavoriteDto, AddNoteDto, UpdateFavoriteDto } from './favorite.dto';
import { unitJson } from './unit-json';

const RECENTLY_VIEWED = 'recently viewed';

const SHOW_UNIT = {
  property: {
    select: {
      id: true,
      name: true,
      userId: true,
      isComplete: true,
      translateFilePath: true,
      location: true,
    },
  },
  price: true,
  priceLastWeek: true,
  category: true,
  unitType: true,
  longTimePrices: { include: { longPrice: true } },
  mainInfos: { include: { unitMainInfo: true } },
} as const;

type UnitFavoriteRow = Prisma.UnitFavoriteGetPayload<object>;

const pivotJson = (pivot: UnitFavoriteRow) => ({
  favorite_id: pivot.favoriteId,
  unit_id: pivot.unitId,
  updated_at: toApiRow({ updatedAt: pivot.updatedAt }).updated_at,
  note: pivot.note,
  created_at: toApiRow({ createdAt: pivot.createdAt }).created_at,
});

const favoriteJson = (favorite: object) => toApiRow(favorite, TIMESTAMPS);

/**
 * A tenant's favorite lists. Every list is checked against the signed-in tenant,
 * so one tenant can never read or change another tenant's list.
 */
@Injectable()
export class FavoritesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(TRANSLATION_FILES) private readonly files: TranslationFiles,
  ) {}

  /** Every list with its newest unit and unit count. */
  async list(tenantId: string) {
    const favorites = await this.prisma.favorite.findMany({
      where: { userOrdinaryId: tenantId },
      orderBy: { createdAt: 'asc' },
      include: {
        units: {
          where: { unit: { deletedAt: null } },
          orderBy: { updatedAt: 'desc' },
          include: { unit: true },
        },
      },
    });
    return Promise.all(
      favorites.map(async (favorite) => {
        const [latest] = favorite.units;
        return {
          id: favorite.id,
          group_name: favorite.groupName,
          status: favorite.status,
          latestUnit: latest
            ? {
                ...unitJson(latest.unit),
                translated_data: await translatedData(
                  this.files,
                  latest.unit.translateFilePath,
                  latest.unit.id,
                ),
                pivot: pivotJson(latest),
              }
            : null,
          countUnit: favorite.units.length,
        };
      }),
    );
  }

  /**
   * Puts a unit into a list (`favorite_id` or a new `group_name`); with neither,
   * removes it from the tenant's lists. Returns null when there is nothing to remove.
   */
  async add(tenantId: string, dto: AddFavoriteDto) {
    await this.assertUnit(dto.unit_id);
    return this.prisma.$transaction(async (tx) => {
      if (dto.favorite_id) {
        const favorite = isId(dto.favorite_id)
          ? await tx.favorite.findFirst({
              where: { id: dto.favorite_id, userOrdinaryId: tenantId },
            })
          : null;
        if (!favorite) {
          return null;
        }
        await this.attach(tx, tenantId, favorite.id, dto.unit_id);
        return favoriteJson(favorite);
      }
      if (dto.group_name) {
        const favorite = await tx.favorite.create({
          data: { userOrdinaryId: tenantId, groupName: dto.group_name },
        });
        await this.attach(tx, tenantId, favorite.id, dto.unit_id);
        return favoriteJson(favorite);
      }
      const favorite = await tx.favorite.findFirst({
        where: {
          userOrdinaryId: tenantId,
          status: false,
          units: { some: { unitId: dto.unit_id } },
        },
      });
      if (!favorite) {
        return null;
      }
      await tx.unitFavorite.deleteMany({
        where: { favoriteId: favorite.id, unitId: dto.unit_id },
      });
      return favoriteJson(favorite);
    });
  }

  /** One list with its units and their relations. */
  async show(tenantId: string, id: string) {
    const favorite = isId(id)
      ? await this.prisma.favorite.findFirst({
          where: { id, userOrdinaryId: tenantId },
          include: {
            units: {
              where: { unit: { deletedAt: null } },
              orderBy: { createdAt: 'asc' },
              include: { unit: { include: SHOW_UNIT } },
            },
          },
        })
      : null;
    if (!favorite) {
      throw ruleFailure('id', 'exists');
    }
    const unitIds = favorite.units.map((row) => row.unitId);
    const [images, offers] = await Promise.all([
      this.prisma.image.findMany({
        where: { imageableType: UNIT_MORPH_TYPE, imageableId: { in: unitIds } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.offer.findMany({
        where: {
          unitId: { in: unitIds },
          status: 'active',
          from: { lte: today() },
          to: { gte: today() },
        },
      }),
    ]);

    const { units, ...row } = favorite;
    return {
      ...favoriteJson(row),
      units: await Promise.all(
        units.map(async (pivot) => {
          const { unit } = pivot;
          const offer = offers.find((o) => o.unitId === unit.id);
          return {
            ...unitJson(unit),
            translated_data: await translatedData(
              this.files,
              unit.translateFilePath,
              unit.id,
            ),
            pivot: pivotJson(pivot),
            pivotData: pivotJson(pivot),
            property: unit.property && {
              ...toApiRow(unit.property),
              location:
                unit.property.location && toApiRow(unit.property.location),
            },
            price: unit.price && toApiRow(unit.price, TIMESTAMPS),
            price_last_week: unit.priceLastWeek.map((p) =>
              toApiRow(p, TIMESTAMPS),
            ),
            category: unit.category && toApiRow(unit.category, TIMESTAMPS),
            unit_type: unit.unitType && toApiRow(unit.unitType, TIMESTAMPS),
            long_time_prices: unit.longTimePrices.flatMap(
              ({ longPrice, unitId, longPriceId, price }) =>
                longPrice
                  ? [
                      {
                        ...toApiRow(longPrice, TIMESTAMPS),
                        pivot: {
                          unit_id: unitId,
                          long_price_id: longPriceId,
                          price: price.toJSON(),
                        },
                      },
                    ]
                  : [],
            ),
            get_main_infofor_unit: unit.mainInfos.map((info) => ({
              ...toApiRow(info.unitMainInfo, TIMESTAMPS),
              pivot: {
                unit_id: info.unitId,
                unit_main_info_id: info.unitMainInfoId,
                count: info.count,
              },
            })),
            images: images
              .filter((image) => image.imageableId === unit.id)
              .map((image) => toApiRow(image)),
            active_offer: offer ? toApiRow(offer) : null,
          };
        }),
      ),
    };
  }

  async rename(tenantId: string, dto: UpdateFavoriteDto) {
    const favorite = await this.findOwn(tenantId, dto.favorite_id);
    if (!favorite) {
      throw ruleFailure('favorite_id', 'exists');
    }
    // The automatic "recently viewed" list keeps its name.
    const saved = favorite.status
      ? favorite
      : await this.prisma.favorite.update({
          where: { id: favorite.id },
          data: { groupName: dto.group_name },
        });
    return favoriteJson(saved);
  }

  /** Deletes one of the tenant's own lists (not the automatic one). */
  async remove(tenantId: string, id: string) {
    const favorite = await this.findOwn(tenantId, id);
    if (!favorite || favorite.status) {
      throw notFoundData();
    }
    await this.prisma.favorite.delete({ where: { id } });
    return favoriteJson(favorite);
  }

  /** Removes a unit from the automatic "recently viewed" list. */
  async removeUnit(tenantId: string, unitId: string) {
    const favorite = await this.prisma.favorite.findFirst({
      where: { userOrdinaryId: tenantId, status: true },
    });
    const pivot =
      favorite && isId(unitId)
        ? await this.prisma.unitFavorite.findFirst({
            where: { favoriteId: favorite.id, unitId },
          })
        : null;
    if (!favorite || !pivot) {
      throw notFoundData();
    }
    await this.prisma.unitFavorite.delete({ where: { id: pivot.id } });
    return favoriteJson(favorite);
  }

  /**
   * Sets the note of a unit inside one of the tenant's lists. Both ids must exist
   * in the tenant's lists (400); the pair itself may be missing (null).
   */
  async addNote(tenantId: string, dto: AddNoteDto) {
    const own = { favorite: { userOrdinaryId: tenantId } };
    const [unitKnown, favoriteKnown] = await Promise.all([
      isId(dto.unit_id)
        ? this.prisma.unitFavorite.count({
            where: { unitId: dto.unit_id, ...own },
          })
        : 0,
      isId(dto.favorite_id)
        ? this.prisma.unitFavorite.count({
            where: { favoriteId: dto.favorite_id, ...own },
          })
        : 0,
    ]);
    const failed = [
      ...(unitKnown ? [] : ['unit_id']),
      ...(favoriteKnown ? [] : ['favorite_id']),
    ];
    if (failed.length) {
      throw ruleFailure(failed, 'exists');
    }
    const pivot = await this.prisma.unitFavorite.findFirst({
      where: { unitId: dto.unit_id, favoriteId: dto.favorite_id },
    });
    if (!pivot) {
      return null;
    }
    const saved = await this.prisma.unitFavorite.update({
      where: { id: pivot.id },
      data: { note: dto.note ?? null },
    });
    return toApiRow(saved);
  }

  /**
   * A unit sits in one named list per tenant: adding it to a list first takes it
   * out of the tenant's other named lists (old `checkUnit`, now limited to the tenant).
   */
  private async attach(
    tx: Prisma.TransactionClient,
    tenantId: string,
    favoriteId: string,
    unitId: string,
  ) {
    await tx.unitFavorite.deleteMany({
      where: {
        unitId,
        favorite: {
          userOrdinaryId: tenantId,
          status: false,
          groupName: { not: RECENTLY_VIEWED },
        },
      },
    });
    await tx.unitFavorite.upsert({
      where: { favoriteId_unitId: { favoriteId, unitId } },
      update: { updatedAt: new Date() },
      create: { favoriteId, unitId },
    });
  }

  private findOwn(tenantId: string, id: string) {
    return isId(id)
      ? this.prisma.favorite.findFirst({
          where: { id, userOrdinaryId: tenantId },
        })
      : Promise.resolve(null);
  }

  /** Laravel `exists:units,id`. */
  private async assertUnit(id: string): Promise<void> {
    const found = isId(id)
      ? await this.prisma.unit.count({ where: { id } })
      : 0;
    if (!found) {
      throw ruleFailure('unit_id', 'exists');
    }
  }
}
