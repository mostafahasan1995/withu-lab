import { Inject, Injectable } from '@nestjs/common';
import { I18nContext } from 'nestjs-i18n';
import { PrismaService } from '../../prisma/prisma.service';
import { withTranslatedNames } from '../common/translated-names';
import { UnitNotPriceableError } from '../../pricing/calculator/price-data.loader';
import {
  BasePriceQuoter,
  type QuoteRequest,
  UNIT_PRICE_QUOTER,
  type UnitDiscountPrice,
  type UnitPriceQuoter,
} from '../common/unit-price-quoter';

type Row = Record<string, unknown>;

/** How many recently viewed units the web keeps per tenant (owner decision, design A08). */
export const RECENT_VIEWS_KEPT = 20;

/** What list and detail responses add to each unit: translated lookups, favorites, quotes. */
@Injectable()
export class UnitExtras {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(UNIT_PRICE_QUOTER) private readonly quoter: UnitPriceQuoter,
  ) {}

  get locale(): string {
    return I18nContext.current()?.lang ?? 'ar';
  }

  /** Rows of a lookup translated by the auto-translation job (`temp_data` key `<Key>.<locale>`). */
  async translatedRows(key: string): Promise<Row[] | null> {
    const row = await this.prisma.tempData.findFirst({
      where: { key: `${key}.${this.locale}` },
    });
    return Array.isArray(row?.data) && row.data.length > 0
      ? (row.data as Row[])
      : null;
  }

  /**
   * The stay type, unit type and hosting type of presented units, named in the request language
   * when the translation job (or the seed) has the names; otherwise as stored.
   */
  async translateUnitLookups(units: Row[]): Promise<void> {
    if (units.length === 0) {
      return;
    }
    const [categories, types, hostings] = await Promise.all(
      ['UnitCategories', 'UnitTypes', 'TypeHostings'].map((key) =>
        this.translatedRows(key),
      ),
    );
    const lookups = [
      ['category', categories],
      ['unit_type', types],
      ['type_hosting', hostings],
    ] as const;
    for (const unit of units) {
      for (const [field, translated] of lookups) {
        const value = unit[field];
        if (translated && typeof value === 'object' && value !== null) {
          unit[field] = withTranslatedNames(value as Row, translated);
        }
      }
    }
  }

  /** `favorite_status`: is the unit in one of the tenant's own (not "recently viewed") lists. */
  async favoriteIds(
    ordinaryId: string | null,
    unitIds: string[],
  ): Promise<Set<string>> {
    if (!ordinaryId || unitIds.length === 0) {
      return new Set();
    }
    const links = await this.prisma.unitFavorite.findMany({
      where: {
        unitId: { in: unitIds },
        favorite: { userOrdinaryId: ordinaryId, status: false },
      },
      select: { unitId: true },
    });
    return new Set(links.map((link) => link.unitId));
  }

  /** Counts a view for a tenant once per unit and keeps the "recently viewed" list (10 days). */
  async markViewed(ordinaryId: string, unitId: string): Promise<number | null> {
    const prisma = this.prisma;
    let views: number | null = null;
    const favorite =
      (await prisma.favorite.findFirst({
        where: {
          userOrdinaryId: ordinaryId,
          groupName: 'recently viewed',
          status: true,
        },
      })) ??
      (await prisma.favorite.create({
        data: {
          userOrdinaryId: ordinaryId,
          groupName: 'recently viewed',
          status: true,
        },
      }));
    const link = await prisma.unitFavorite.findFirst({
      where: { favoriteId: favorite.id, unitId },
    });
    if (link) {
      await prisma.unitFavorite.update({
        where: { id: link.id },
        data: { updatedAt: new Date() },
      });
    } else {
      const unit = await prisma.unit.update({
        where: { id: unitId },
        data: { views: { increment: 1 } },
        select: { views: true },
      });
      views = unit.views;
      await prisma.unitFavorite.create({
        data: { favoriteId: favorite.id, unitId },
      });
    }
    return views;
  }

  /**
   * The web's «شوهدت مؤخراً» (`unit_views`): the unit becomes the tenant's newest view; only the
   * newest `RECENT_VIEWS_KEPT` units are kept. Separate from the apps' "recently viewed" list.
   */
  async recordView(ordinaryId: string, unitId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.unitView.upsert({
        where: {
          userOrdinaryId_unitId: { userOrdinaryId: ordinaryId, unitId },
        },
        update: { viewedAt: new Date() },
        create: { userOrdinaryId: ordinaryId, unitId },
      });
      const older = await tx.unitView.findMany({
        where: { userOrdinaryId: ordinaryId },
        orderBy: [{ viewedAt: 'desc' }, { id: 'desc' }],
        skip: RECENT_VIEWS_KEPT,
        select: { id: true },
      });
      if (older.length > 0) {
        await tx.unitView.deleteMany({
          where: { id: { in: older.map((view) => view.id) } },
        });
      }
    });
  }

  /** Old `removeStaleRecentlyViewedUnits`. */
  async dropStaleViews(): Promise<void> {
    const tenDaysAgo = new Date(Date.now() - 10 * 86_400_000);
    await this.prisma.unitFavorite.deleteMany({
      where: { favorite: { status: true }, updatedAt: { lt: tenDaysAgo } },
    });
  }

  /**
   * The `discount_price` of a listed unit. A unit deleted between the list query and its quote
   * (another owner or an admin deleting at that moment) gets its base price instead of failing
   * the whole list with 500.
   */
  async quote(request: QuoteRequest): Promise<UnitDiscountPrice> {
    try {
      return await this.quoter.quote(request);
    } catch (error) {
      if (error instanceof UnitNotPriceableError) {
        return new BasePriceQuoter().quote(request);
      }
      throw error;
    }
  }
}
