import { Injectable } from '@nestjs/common';
import { PageRequest, paginate } from '../../common/pagination/paginate';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { employeeWithTypeJson } from '../employees/employee-json';
import { HrLookups } from '../hr-lookups';
import {
  apiRow,
  idOrNull,
  likeDate,
  likeEmployee,
  likeEnum,
  likeText,
  missing,
  notOwned,
  searchOr,
  toDateOnly,
} from '../hr-support';
import {
  DISCOUNT_TYPES,
  DiscountDto,
  DiscountUpdateDto,
} from './adjustment.dto';

const FORMAT = { dates: ['date'] };

@Injectable()
export class DiscountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: HrLookups,
  ) {}

  list(userId: string, page: PageRequest, search?: string) {
    const where: Prisma.EmployeeDiscountWhereInput = {
      userId,
      ...searchOr(search, [
        likeDate('date', search),
        likeEnum('type', DISCOUNT_TYPES, search),
        likeText('description', search),
        likeText('uniqueId', search),
        likeEmployee(search),
      ]),
    };
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.employeeDiscount.findMany({
            where,
            include: { employee: { include: { employeeType: true } } },
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map(({ employee, ...row }) => ({
          ...apiRow(row, FORMAT),
          employee: employeeWithTypeJson(employee),
        })),
      () => this.prisma.employeeDiscount.count({ where }),
      page,
    );
  }

  async create(userId: string, dto: DiscountDto) {
    await this.lookups.employee(userId, dto.employee_id);
    const row = await this.prisma.employeeDiscount.create({
      data: {
        userId,
        ...this.toData(dto),
      } as Prisma.EmployeeDiscountUncheckedCreateInput,
    });
    return apiRow(row, FORMAT);
  }

  async update(userId: string, id: string, dto: DiscountUpdateDto) {
    await this.owned(userId, id);
    if (dto.employee_id !== undefined) {
      await this.lookups.employee(userId, dto.employee_id);
    }
    const row = await this.prisma.employeeDiscount.update({
      where: { id },
      data: this.toData(dto),
    });
    return apiRow(row, FORMAT);
  }

  async remove(userId: string, id: string) {
    if (idOrNull(id)) {
      await this.prisma.employeeDiscount.deleteMany({ where: { id, userId } });
    }
    return null;
  }

  private async owned(userId: string, id: string) {
    const row = idOrNull(id)
      ? await this.prisma.employeeDiscount.findUnique({ where: { id } })
      : null;
    if (!row) {
      throw missing('id');
    }
    if (row.userId !== userId) {
      throw notOwned('id');
    }
  }

  private toData(dto: DiscountUpdateDto) {
    return {
      employeeId: dto.employee_id,
      date: dto.date ? toDateOnly(dto.date) : undefined,
      type: dto.type,
      value: dto.value === undefined ? undefined : String(dto.value),
      description: dto.description,
    };
  }
}
