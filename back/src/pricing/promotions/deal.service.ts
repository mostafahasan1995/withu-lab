import { Injectable } from '@nestjs/common';
import { dateColumn, localToday } from '../../catalog/common/app-days';
import { customFailure, ruleKeyFailure } from '../../catalog/common/failures';
import { presentDeal, presentPrice } from '../../catalog/common/row-presenters';
import { flag } from '../../catalog/common/values';
import { paginate } from '../../common/pagination/paginate';
import type { PageRequest } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { Prisma } from '../../generated/prisma/client';
import { dbDateTime } from '../../infra/http/resource-format';
import { PrismaService } from '../../prisma/prisma.service';
import type { AddDealDto, UpdateDealDto } from './deal.dto';
import { createdOrder, textFilter } from './promotion-filters';

const APP_OFFSET_MS = 3 * 3_600_000;
const NOON_HOUR = 12;
/** The old list ignored `per_page` and always used 8. */
const DEALS_PER_PAGE = 8;

/** A deal ends at 12:00 (app time): today's noon, or tomorrow's once it is past noon. */
export function dealExpiry(now = new Date()): Date {
  const local = new Date(now.getTime() + APP_OFFSET_MS);
  const noon = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate() + (local.getUTCHours() >= NOON_HOUR ? 1 : 0),
    NOON_HOUR,
  );
  return new Date(noon - APP_OFFSET_MS);
}

/** Special first-night prices of the lessor's units. */
@Injectable()
export class DealService {
  constructor(private readonly prisma: PrismaService) {}

  async index(page: PageRequest, userId: string) {
    const where = {
      userId,
      deletedAt: null,
      unit: { is: { price: { isNot: null } } },
    } satisfies Prisma.DealWhereInput;
    return paginate(
      async (skip, take) => {
        const deals = await this.prisma.deal.findMany({
          where,
          include: { unit: { include: { price: true } } },
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        });
        return deals.map((deal) => ({
          id: deal.id,
          name: null,
          type: null,
          deal_price: presentDeal(deal).price,
          expire_at: dbDateTime(deal.expireAt),
          unit_id: deal.unitId,
          user_id: deal.userId,
          status: deal.status,
          unit_name: deal.unit?.title ?? null,
          unit_price: deal.unit?.price && {
            id: deal.unit.price.id,
            price: presentPrice(deal.unit.price).price,
            type: deal.unit.price.type,
            unit_id: deal.unit.price.unitId,
          },
        }));
      },
      () => this.prisma.deal.count({ where }),
      { ...page, perPage: DEALS_PER_PAGE },
    );
  }

  async add(dto: AddDealDto, userId: string, now = new Date()) {
    const unit = isUuid(dto.unit_id)
      ? await this.prisma.unit.findFirst({
          where: { id: dto.unit_id, deletedAt: null },
          include: { price: true, property: { select: { userId: true } } },
        })
      : null;
    if (!unit) {
      throw ruleFailure('unit_id', 'exists');
    }
    if (unit.property?.userId !== userId) {
      throw ruleKeyFailure(
        'unit_id',
        'unit_belongs_to_user',
        'cant execute this operation unit not your',
      );
    }
    const running = await this.prisma.deal.findFirst({
      where: {
        userId,
        unitId: unit.id,
        status: 'active',
        deletedAt: null,
        expireAt: { gte: dateColumn(localToday(now)) },
      },
      select: { id: true },
    });
    if (running) {
      throw customFailure(
        'price',
        'you have already added a deal to this unit and the deal has not expired yet.',
      );
    }
    this.checkBelowUnitPrice(dto.price, unit.price?.price);
    const deal = await this.prisma.deal.create({
      data: {
        price: dto.price,
        userId,
        unitId: unit.id,
        expireAt: dealExpiry(now),
      },
    });
    return presentDeal(deal);
  }

  async update(id: string | undefined, dto: UpdateDealDto, userId: string) {
    const deal = await this.ownDeal(id, userId);
    if (dto.price !== undefined) {
      const price = await this.prisma.price.findUnique({
        where: { unitId: deal.unitId ?? '' },
      });
      this.checkBelowUnitPrice(dto.price, price?.price);
    }
    const updated = await this.prisma.deal.update({
      where: { id: deal.id },
      data: { status: dto.status, price: dto.price },
    });
    return presentDeal(updated);
  }

  /** Soft delete. */
  async remove(id: string | undefined, userId: string): Promise<void> {
    const deal = await this.ownDeal(id, userId);
    await this.prisma.deal.update({
      where: { id: deal.id },
      data: { deletedAt: new Date() },
    });
  }

  /**
   * Active, complete, day-rented units with no booking running now, that can get a deal, each
   * with its running deal (`latest_deal`). Query (all optional):
   * - `search`: part of the unit title, the unit number or the running deal's number (`#` ignored)
   * - `status=active`: units whose running deal is on; `status=inactive`: the others
   * - `sort=oldest`: oldest units first (default newest)
   */
  async units(
    page: PageRequest,
    query: Record<string, unknown>,
    userId: string,
    now = new Date(),
  ) {
    const search = textFilter(query, 'search')?.replace(/^#/, '').trim();
    const status = textFilter(query, 'status');
    const running = {
      expireAt: { gte: now },
      deletedAt: null,
    } satisfies Prisma.DealWhereInput;
    const onDeal = {
      deals: { some: { ...running, status: 'active' } },
    } as const;
    const filters: Prisma.UnitWhereInput[] = [];
    if (search) {
      filters.push({
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { uniqueId: { contains: search, mode: 'insensitive' } },
          {
            deals: {
              some: {
                ...running,
                uniqueId: { contains: search, mode: 'insensitive' },
              },
            },
          },
        ],
      });
    }
    if (status === 'active') filters.push(onDeal);
    if (status === 'inactive') filters.push({ NOT: onDeal });
    const order = createdOrder(query);
    const where: Prisma.UnitWhereInput = {
      deletedAt: null,
      status: 'active',
      isComplete: true,
      property: { is: { userId } },
      price: { is: { type: 'day' } },
      reservedUnits: {
        none: {
          from: { lte: now },
          to: { gte: now },
          reservation: { is: { deletedAt: null } },
        },
      },
      ...(filters.length && { AND: filters }),
    };
    return paginate(
      async (skip, take) => {
        const rows = await this.prisma.unit.findMany({
          where,
          include: {
            price: true,
            deals: {
              where: running,
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
          orderBy: [{ createdAt: order }, { id: order }],
          skip,
          take,
        });
        return rows.map((unit) => ({
          id: unit.id,
          unique_id: unit.uniqueId,
          title: unit.title,
          is_complete: flag(unit.isComplete),
          price: unit.price && presentPrice(unit.price),
          latest_deal: unit.deals[0] ? presentDeal(unit.deals[0]) : null,
        }));
      },
      () => this.prisma.unit.count({ where }),
      page,
    );
  }

  /** `exists` and ownership of the deal id (old `VerifyOwnershipRule`). */
  private async ownDeal(id: string | undefined, userId: string) {
    if (!id) {
      throw ruleFailure('id', 'exists');
    }
    const deal = isUuid(id)
      ? await this.prisma.deal.findFirst({ where: { id, deletedAt: null } })
      : null;
    if (!deal) {
      throw ruleFailure('id', 'exists');
    }
    if (deal.userId !== userId) {
      throw customFailure(
        'id',
        'The attribute does not belong to the authenticated user',
      );
    }
    return deal;
  }

  private checkBelowUnitPrice(
    price: number,
    unitPrice:
      | { gt(value: number): boolean; lte(value: number): boolean }
      | null
      | undefined,
  ): void {
    if (unitPrice && unitPrice.lte(price)) {
      throw customFailure(
        'price',
        'The deal price must be less than the unit price.',
      );
    }
  }
}
