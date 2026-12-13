import { BadRequestException, Injectable } from '@nestjs/common';
import { dateColumn } from '../../catalog/common/app-days';
import {
  customFailure,
  problem,
  ruleKeyFailure,
} from '../../catalog/common/failures';
import { presentOffer } from '../../catalog/common/row-presenters';
import { paginateOrAll } from '../../common/pagination/paginate';
import type { PageRequest } from '../../common/pagination/paginate';
import { toApiRow } from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { StoreOfferDto, UpdateOfferDto } from './offer.dto';
import {
  createdOrder,
  dateFilter,
  intFilter,
  searchIds,
  textFilter,
} from './promotion-filters';

const OWNED_UNIT = (userId: string) =>
  ({ unit: { is: { property: { is: { userId } } } } }) as const;
const WITH_UNIT = {
  unit: {
    select: {
      id: true,
      title: true,
      propertyId: true,
      property: true,
    },
  },
} satisfies Prisma.OfferInclude;
/** `unique_id` is the offer number shown in the dashboard list. */
const SEARCH_COLUMNS = ['name', 'type_offer', 'value_offer', 'id', 'unique_id'];
const CONFLICT =
  'Offer dates conflict with other offer dates for the same unit.';

type OfferWithUnit = Prisma.OfferGetPayload<{ include: typeof WITH_UNIT }>;

const presentWithUnit = (row: OfferWithUnit) => ({
  ...presentOffer(row),
  unit: row.unit && {
    id: row.unit.id,
    title: row.unit.title,
    property_id: row.unit.propertyId,
    property: row.unit.property && toApiRow(row.unit.property),
  },
});

/** Offers on units of the logged-in lessor. */
@Injectable()
export class OfferService {
  constructor(private readonly prisma: PrismaService) {}

  /** `indexOffers/{perPage?}`: the path value is the page size; none or 0 lists everything. */
  index(perPage: string | undefined, page: PageRequest, userId: string) {
    const size = Number.parseInt(perPage ?? '', 10);
    const where = OWNED_UNIT(userId);
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.offer.findMany({
            where,
            include: WITH_UNIT,
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map(presentWithUnit),
      () => this.prisma.offer.count({ where }),
      { ...page, perPage: Number.isNaN(size) ? 0 : size },
    );
  }

  async add(dto: StoreOfferDto, userId: string) {
    await this.checkUnit(dto.unit_id, userId, dto.type_offer, dto.value_offer);
    await this.checkConflict(dto.unit_id, dto.from, dto.to);
    if (await this.hasDeal(dto.unit_id, dto.from, dto.to)) {
      throw new BadRequestException('pricing.cannot_add_offer_deal');
    }
    const offer = await this.prisma.offer.create({
      data: {
        name: dto.name,
        numUsage: dto.num_usage,
        status: dto.status,
        typeOffer: dto.type_offer,
        valueOffer: dto.value_offer,
        from: dateColumn(dto.from.slice(0, 10)),
        to: dateColumn(dto.to.slice(0, 10)),
        unitId: dto.unit_id,
      },
    });
    return presentOffer(offer);
  }

  /** Null when the offer does not exist or is not on one of the caller's units. */
  async update(dto: UpdateOfferDto, id: string, userId: string) {
    const offer = isUuid(id)
      ? await this.prisma.offer.findFirst({
          where: { id, ...OWNED_UNIT(userId) },
        })
      : null;
    if (!offer) {
      return null;
    }
    const unitId = dto.unit_id ?? offer.unitId;
    if (dto.unit_id) {
      await this.checkUnit(
        dto.unit_id,
        userId,
        dto.type_offer,
        dto.value_offer,
      );
    }
    // The period is checked again when it, the unit or the switch changes: only one active
    // offer per unit in a period (the old code only checked a new `from`).
    const reactivated = dto.status === 'active' && offer.status !== 'active';
    if (unitId && (dto.from || dto.to || dto.unit_id || reactivated)) {
      await this.checkConflict(
        unitId,
        dto.from ?? offer.from.toISOString().slice(0, 10),
        dto.to ?? offer.to.toISOString().slice(0, 10),
        id,
      );
    }
    const updated = await this.prisma.offer.update({
      where: { id },
      data: {
        name: dto.name,
        numUsage: dto.num_usage,
        status: dto.status,
        typeOffer: dto.type_offer,
        valueOffer: dto.value_offer,
        from: dto.from ? dateColumn(dto.from.slice(0, 10)) : undefined,
        to: dto.to ? dateColumn(dto.to.slice(0, 10)) : undefined,
        unitId: dto.unit_id,
      },
    });
    return presentOffer(updated);
  }

  /** How many of the caller's offers were deleted. */
  async removeMany(ids: unknown, userId: string): Promise<number> {
    if (!Array.isArray(ids)) {
      throw problem();
    }
    const valid = ids.filter(
      (id): id is string => typeof id === 'string' && isUuid(id),
    );
    const { count } = await this.prisma.offer.deleteMany({
      where: { id: { in: valid }, ...OWNED_UNIT(userId) },
    });
    return count;
  }

  /** `id` and `title` of the units of a business user. */
  unitsOf(userId: string) {
    return this.prisma.unit.findMany({
      where: { deletedAt: null, property: { is: { userId } } },
      select: { id: true, title: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async userExists(id: string): Promise<boolean> {
    return (
      isUuid(id) &&
      !!(await this.prisma.user.findFirst({
        where: { id, deletedAt: null },
        select: { id: true },
      }))
    );
  }

  async filtered(
    query: Record<string, unknown>,
    page: PageRequest,
    userId: string,
  ) {
    const where = await this.filters(query, userId);
    const order = createdOrder(query);
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.offer.findMany({
            where,
            include: WITH_UNIT,
            orderBy: [{ createdAt: order }, { id: order }],
            skip,
            take,
          })
        ).map(presentWithUnit),
      () => this.prisma.offer.count({ where }),
      page,
    );
  }

  /** The unit must exist and be the caller's; a fixed value cannot exceed the unit price. */
  private async checkUnit(
    unitId: string,
    userId: string,
    type: string | undefined,
    value: number | undefined,
  ): Promise<void> {
    const unit = isUuid(unitId)
      ? await this.prisma.unit.findFirst({
          where: { id: unitId, deletedAt: null, property: { is: { userId } } },
          include: { price: true },
        })
      : null;
    if (!unit) {
      throw ruleFailure('unit_id', 'exists');
    }
    const price = unit.price?.price;
    if (type === 'fixed' && price && value !== undefined && price.lt(value)) {
      throw customFailure(
        'value_offer',
        `The fixed offer value must not exceed the unit price(${price.toString()})`,
      );
    }
  }

  /** Active offers of the unit must not overlap the period (old `CheckDateConflict`). */
  private async checkConflict(
    unitId: string,
    from: string,
    to: string,
    exceptId?: string,
  ): Promise<void> {
    const [start, end] = [from.slice(0, 10), to.slice(0, 10)].map(dateColumn);
    const clash = await this.prisma.offer.findFirst({
      where: {
        unitId,
        status: 'active',
        ...(exceptId && { id: { not: exceptId } }),
        OR: [
          { from: { gte: start, lte: end } },
          { to: { gte: start, lte: end } },
          { from: { lte: start }, to: { gte: end } },
        ],
      },
      select: { id: true },
    });
    if (clash) {
      throw ruleKeyFailure('from', 'offer_dates_conflict', CONFLICT);
    }
  }

  /** A deal of the unit that ends inside the offer period blocks the offer. */
  private async hasDeal(unitId: string, from: string, to: string) {
    const deal = await this.prisma.deal.findFirst({
      where: {
        unitId,
        deletedAt: null,
        expireAt: {
          gte: dateColumn(from.slice(0, 10)),
          lte: dateColumn(to.slice(0, 10)),
        },
      },
      select: { id: true },
    });
    return !!deal;
  }

  private async filters(
    query: Record<string, unknown>,
    userId: string,
  ): Promise<Prisma.OfferWhereInput> {
    const where: Prisma.OfferWhereInput = OWNED_UNIT(userId);
    const name = textFilter(query, 'name');
    const status = textFilter(query, 'status');
    const type = textFilter(query, 'type_offer');
    const value = textFilter(query, 'value_offer');
    const unitId = textFilter(query, 'unit_id');
    const id = textFilter(query, 'id');
    if (name) where.name = { contains: name, mode: 'insensitive' };
    where.numUsage = intFilter(query, 'num_usage');
    where.remainingUsage = intFilter(query, 'remaining_usage');
    if (status === 'active' || status === 'inactive') where.status = status;
    if (type === 'fixed' || type === 'percent') where.typeOffer = type;
    if (value && /^\d+(\.\d+)?$/.test(value)) where.valueOffer = value;
    if (unitId && isUuid(unitId)) where.unitId = unitId;
    if (id && isUuid(id)) where.id = id;
    // Offers that overlap the asked period, as the old filters did.
    const from = dateFilter(query, 'from');
    const to = dateFilter(query, 'to');
    if (from && to) {
      where.from = { lte: to };
      where.to = { gte: from };
    } else if (from) {
      where.from = { lte: from };
    } else if (to) {
      where.to = { gte: to };
    }
    const search = textFilter(query, 'search');
    if (search) {
      const ids = await searchIds(
        this.prisma,
        'offers',
        null,
        SEARCH_COLUMNS,
        search,
      );
      where.AND = [{ id: { in: ids } }];
    }
    return where;
  }
}
