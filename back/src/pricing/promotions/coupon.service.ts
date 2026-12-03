import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { dateColumn, localToday } from '../../catalog/common/app-days';
import { problem } from '../../catalog/common/failures';
import { dateToString, trimDecimal } from '../../catalog/common/values';
import { paginateOrAll } from '../../common/pagination/paginate';
import type { PageRequest } from '../../common/pagination/paginate';
import { toApiRow } from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { Coupon, Prisma, User } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { presentBusiness } from '../../users/user.presenter';
import type {
  CheckCouponDto,
  StoreCouponDto,
  UpdateCouponDto,
} from './coupon.dto';
import {
  createdOrder,
  dateFilter,
  intFilter,
  searchIds,
  textFilter,
} from './promotion-filters';

const STAMPS = ['createdAt', 'updatedAt'] as const;
const SEARCH_COLUMNS = [
  'name',
  'code',
  'type_coupon',
  'value_coupon',
  'created_at',
  'user_id',
];

/** A coupon as the old model serialises it (no timestamps, trimmed value, `Y-m-d` dates). */
export const presentCoupon = (row: Coupon) => ({
  ...toApiRow(row, STAMPS),
  value_coupon: trimDecimal(row.valueCoupon),
  from: dateToString(row.from),
  to: dateToString(row.to),
});

/** Lessor coupons: CRUD, filters and the availability check. */
@Injectable()
export class CouponService {
  constructor(private readonly prisma: PrismaService) {}

  async store(dto: StoreCouponDto, userId: string) {
    const taken = await this.prisma.coupon.findFirst({
      where: { userId, code: dto.code },
      select: { id: true },
    });
    if (taken) {
      throw ruleFailure('code', 'unique');
    }
    const coupon = await this.prisma.coupon.create({
      data: {
        name: dto.name,
        code: dto.code,
        numUsage: dto.num_usage,
        status: dto.status,
        typeCoupon: dto.type_coupon,
        valueCoupon: dto.value_coupon,
        from: dateColumn(dto.from.slice(0, 10)),
        to: dateColumn(dto.to.slice(0, 10)),
        userId,
      },
    });
    return presentCoupon(coupon);
  }

  list(page: PageRequest, userId: string) {
    const where = { userId };
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.coupon.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map(presentCoupon),
      () => this.prisma.coupon.count({ where }),
      page,
    );
  }

  /** Null when the coupon does not exist or is not the caller's. */
  async update(dto: UpdateCouponDto, id: string, userId: string) {
    const coupon = isUuid(id)
      ? await this.prisma.coupon.findFirst({ where: { id, userId } })
      : null;
    if (!coupon) {
      return null;
    }
    const updated = await this.prisma.coupon.update({
      where: { id },
      data: {
        name: dto.name,
        numUsage: dto.num_usage,
        status: dto.status,
        typeCoupon: dto.type_coupon,
        valueCoupon: dto.value_coupon,
        from: dto.from ? dateColumn(dto.from.slice(0, 10)) : undefined,
        to: dto.to ? dateColumn(dto.to.slice(0, 10)) : undefined,
      },
    });
    return presentCoupon(updated);
  }

  /** How many of the caller's coupons were deleted. `ids` must be a list (the old code failed otherwise). */
  async removeMany(ids: unknown, userId: string): Promise<number> {
    if (!Array.isArray(ids)) {
      throw problem();
    }
    const valid = ids.filter(
      (id): id is string => typeof id === 'string' && isUuid(id),
    );
    const { count } = await this.prisma.coupon.deleteMany({
      where: { id: { in: valid }, userId },
    });
    return count;
  }

  /** The deleted coupon, or null when it is not the caller's. */
  async removeOne(id: string, userId: string) {
    const coupon = isUuid(id)
      ? await this.prisma.coupon.findFirst({ where: { id, userId } })
      : null;
    if (!coupon) {
      return null;
    }
    await this.prisma.coupon.delete({ where: { id } });
    return presentCoupon(coupon);
  }

  async filtered(
    query: Record<string, unknown>,
    page: PageRequest,
    user: User,
  ) {
    const where = await this.filters(query, user.id);
    const order = createdOrder(query);
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.coupon.findMany({
            where,
            orderBy: [{ createdAt: order }, { id: order }],
            skip,
            take,
          })
        ).map((row) => ({
          ...presentCoupon(row),
          user: presentBusiness(user),
        })),
      () => this.prisma.coupon.count({ where }),
      page,
    );
  }

  /** Coupons that are on, in their period and have a usage limit (old `scopeNotExpired`). */
  async active(userId: string) {
    const today = dateColumn(localToday());
    const rows = await this.prisma.coupon.findMany({
      where: {
        userId,
        status: 'active',
        from: { lte: today },
        to: { gte: today },
        numUsage: { gt: 0 },
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(presentCoupon);
  }

  /** `coupon/checkAvailable`: can the lessor's coupon be used today. */
  async checkAvailable(dto: CheckCouponDto): Promise<boolean> {
    const [user, code] = await Promise.all([
      isUuid(dto.user_id)
        ? this.prisma.user.findFirst({
            where: { id: dto.user_id, deletedAt: null },
            select: { id: true },
          })
        : null,
      this.prisma.coupon.findFirst({
        where: { code: dto.code_coupon },
        select: { id: true },
      }),
    ]);
    if (!user) {
      throw ruleFailure('user_id', 'exists');
    }
    if (!code) {
      throw ruleFailure('code_coupon', 'exists');
    }
    const today = dateColumn(localToday());
    const coupon = await this.prisma.coupon.findFirst({
      where: {
        code: dto.code_coupon,
        userId: dto.user_id,
        status: 'active',
        from: { lte: today },
        to: { gte: today },
      },
    });
    return !!coupon && coupon.numUsage > coupon.remainingUsage;
  }

  private async filters(
    query: Record<string, unknown>,
    userId: string,
  ): Promise<Prisma.CouponWhereInput> {
    const where: Prisma.CouponWhereInput = { userId };
    const name = textFilter(query, 'name');
    const code = textFilter(query, 'code');
    const status = textFilter(query, 'status');
    const type = textFilter(query, 'type_coupon');
    const value = textFilter(query, 'value_coupon');
    const id = textFilter(query, 'id');
    if (name) where.name = { contains: name, mode: 'insensitive' };
    if (code) where.code = { contains: code, mode: 'insensitive' };
    where.numUsage = intFilter(query, 'num_usage');
    where.remainingUsage = intFilter(query, 'remaining_usage');
    if (status === 'active' || status === 'inactive') where.status = status;
    if (type === 'fixed' || type === 'percent') where.typeCoupon = type;
    if (value && /^\d+(\.\d+)?$/.test(value)) {
      where.valueCoupon = new Decimal(value).toString();
    }
    if (id && isUuid(id)) where.id = id;
    const from = dateFilter(query, 'from');
    const to = dateFilter(query, 'to');
    if (from) where.from = { gte: from };
    if (to) where.to = { lte: to };
    const search = textFilter(query, 'search');
    if (search) {
      const ids = await searchIds(
        this.prisma,
        'coupons',
        { column: 'user_id', value: userId },
        SEARCH_COLUMNS,
        search,
      );
      where.AND = [{ id: { in: ids } }];
    }
    return where;
  }
}
