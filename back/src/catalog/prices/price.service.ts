import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import {
  PageRequest,
  paginate,
  paginateOrAll,
} from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleKeyFailure } from '../common/failures';
import { RentType, WeekendDay } from '../../generated/prisma/client';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CatalogTranslation } from '../common/catalog-translation';
import { problem } from '../common/failures';
import { presentPrice, presentPriceLastWeek } from '../common/row-presenters';
import { UnitPresenter } from '../common/unit.presenter';
import { flag, trimDecimal } from '../common/values';
import { hourPriceValue } from '../units/unit-parts.service';
import { UpdateUnitPriceDto } from './price.dto';

const UNIT_WITH_PRICES = {
  price: true,
  priceLastWeek: { orderBy: { createdAt: 'asc' } },
  longTimePrices: {
    include: { longPrice: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.UnitInclude;

type UnitWithPrices = Prisma.UnitGetPayload<{
  include: typeof UNIT_WITH_PRICES;
}>;

/** The unit columns the price lists select, with prices and the reshaped `long_time_prices`. */
function priceListUnit(unit: UnitWithPrices, withTimes: boolean) {
  return {
    id: unit.id,
    property_id: unit.propertyId,
    title: unit.title,
    'main-image': unit.mainImage,
    deposit: trimDecimal(unit.deposit),
    is_complete: flag(unit.isComplete),
    /** Guests see the unit only while it is `active`. */
    status: unit.status,
    ...(withTimes && {
      less_time_reservation: unit.lessTimeReservation,
      more_time_reservation: unit.moreTimeReservation,
    }),
    translated_data: null,
    price: unit.price && presentPrice(unit.price),
    price_last_week: unit.priceLastWeek.map(presentPriceLastWeek),
    long_time_prices: unit.longTimePrices.flatMap((link) =>
      link.longPrice
        ? [
            {
              id: link.longPrice.id,
              name: link.longPrice.name,
              description: link.longPrice.description,
              num_day: link.longPrice.numDay,
              price: Number(link.price),
            },
          ]
        : [],
    ),
  };
}

/** Day/hour prices, weekend prices and long-stay discounts of a unit, and the owner price lists. */
@Injectable()
export class PriceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: UnitPresenter,
    private readonly translation: CatalogTranslation,
  ) {}

  /** `showUnitPrice`: `null` when the unit (or its owner) does not exist. */
  async show(unitId: string) {
    const unit = isUuid(unitId)
      ? await this.prisma.unit.findFirst({
          where: {
            id: unitId,
            deletedAt: null,
            property: {
              is: { deletedAt: null, user: { is: { deletedAt: null } } },
            },
          },
          include: UNIT_WITH_PRICES,
        })
      : null;
    if (!unit) {
      return null;
    }
    if (!unit.price) {
      throw problem();
    }
    return {
      title: unit.title,
      type: unit.price.type,
      unit_price: trimDecimal(unit.price.price),
      hour_price: trimDecimal(unit.price.hourPrice),
      deposit: trimDecimal(unit.deposit),
      long_time_prices: unit.longTimePrices.flatMap((link) =>
        link.longPrice
          ? [
              {
                id: link.longPrice.id,
                name: link.longPrice.name,
                type: link.longPrice.type,
                num_day: link.longPrice.numDay,
                price: Number(link.price),
              },
            ]
          : [],
      ),
      last_week_price: unit.priceLastWeek.map(presentPriceLastWeek),
      less_time_reservation: unit.lessTimeReservation,
      more_time_reservation: unit.moreTimeReservation,
    };
  }

  /** Saves the day/hour price, long-stay discounts, weekend prices, deposit and booking limits in one step. */
  async update(unitId: string, dto: UpdateUnitPriceDto) {
    // 0 and 0: no booking limits (search treats a 0 maximum as "no limit").
    const unlimited =
      dto.less_time_reservation === 0 && dto.more_time_reservation === 0;
    if (!unlimited && dto.more_time_reservation <= dto.less_time_reservation) {
      throw ruleKeyFailure(
        'more_time_reservation',
        'gt_numeric',
        `The more time reservation must be greater than ${dto.less_time_reservation}.`,
        { value: dto.less_time_reservation },
      );
    }
    const unit = isUuid(unitId)
      ? await this.prisma.unit.findFirst({
          where: { id: unitId, deletedAt: null },
          include: { price: true },
        })
      : null;
    if (!unit) {
      return null;
    }
    if (!unit.price) {
      throw problem();
    }
    const current = unit.price;
    await this.prisma.$transaction(async (db) => {
      if (dto.type !== current.type) {
        await db.price.update({
          where: { id: current.id },
          data: { type: RentType[dto.type as keyof typeof RentType] },
        });
      }
      for (const item of dto.long_time_prices ?? []) {
        if (item.status === undefined) {
          throw problem();
        }
        const key = { longPriceId: item.id, unitId };
        if (item.status === 1) {
          const price = new Decimal(item.price ?? 0);
          await db.longPriceUnitPivot.upsert({
            where: { longPriceId_unitId: key },
            create: { ...key, price },
            update: { price },
          });
        } else {
          await db.longPriceUnitPivot.deleteMany({ where: key });
        }
      }
      if (dto.last_week_price !== undefined) {
        const days = dto.last_week_price.map((item) => item.day as WeekendDay);
        await db.priceLastWeek.deleteMany({
          where: { unitId, day: { notIn: days } },
        });
        for (const item of dto.last_week_price) {
          const day = item.day as WeekendDay;
          const price = new Decimal(item.price ?? 0);
          await db.priceLastWeek.upsert({
            where: { unitId_day: { unitId, day } },
            create: { unitId, day, price },
            update: { price },
          });
        }
      } else {
        await db.priceLastWeek.deleteMany({ where: { unitId } });
      }
      if (dto.price !== undefined) {
        await db.price.update({
          where: { id: current.id },
          data: { price: new Decimal(dto.price) },
        });
      }
      if (dto.hour_price !== undefined) {
        await db.price.update({
          where: { id: current.id },
          data: { hourPrice: hourPriceValue(dto.hour_price) },
        });
      }
      await db.unit.update({
        where: { id: unitId },
        data: {
          deposit:
            dto.deposit === undefined ? undefined : new Decimal(dto.deposit),
          lessTimeReservation: dto.less_time_reservation,
          moreTimeReservation: dto.more_time_reservation,
        },
      });
    });
    await this.translation.unitChanged(unitId);
    return dto;
  }

  /**
   * `displayAllUnitsWithPrice`: the owner's complete properties with their complete units and prices,
   * newest first (or `oldest`), optionally only those whose name contains `search`.
   */
  ownerList(
    page: PageRequest,
    ownerId: string,
    filters: { search?: string; oldest?: boolean } = {},
  ) {
    const where: Prisma.PropertyWhereInput = {
      userId: ownerId,
      isComplete: true,
      deletedAt: null,
      ...(filters.search && {
        name: { contains: filters.search, mode: 'insensitive' },
      }),
    };
    // `paginate("0")` fell back to the model default of 15.
    return paginate(
      (skip, take) =>
        this.propertiesWithPrices(
          where,
          { deletedAt: null, isComplete: true },
          true,
          skip,
          take,
          filters.oldest ? 'asc' : 'desc',
        ),
      () => this.prisma.property.count({ where }),
      { ...page, perPage: page.perPage || 15 },
    );
  }

  /** `indexUnitPrices` (admin): every property with its units and prices, filtered by name. */
  adminList(page: PageRequest, name?: string) {
    const where: Prisma.PropertyWhereInput = {
      deletedAt: null,
      ...(name && { name: { contains: name, mode: 'insensitive' } }),
    };
    return paginateOrAll(
      (skip, take) =>
        this.propertiesWithPrices(
          where,
          { deletedAt: null },
          false,
          skip,
          take,
        ),
      () => this.prisma.property.count({ where }),
      page,
    );
  }

  private async propertiesWithPrices(
    where: Prisma.PropertyWhereInput,
    unitWhere: Prisma.UnitWhereInput,
    withTimes: boolean,
    skip: number,
    take?: number,
    order: Prisma.SortOrder = 'desc',
  ) {
    const rows = await this.prisma.property.findMany({
      where,
      include: {
        units: {
          where: unitWhere,
          include: UNIT_WITH_PRICES,
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: [{ createdAt: order }, { id: order }],
      skip,
      take,
    });
    return Promise.all(
      rows.map(async ({ units, ...property }) => ({
        ...(await this.presenter.property(property)),
        units: units.map((unit) => priceListUnit(unit, withTimes)),
      })),
    );
  }
}
