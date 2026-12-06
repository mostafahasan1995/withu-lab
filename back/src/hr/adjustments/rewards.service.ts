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
import { REWARD_TYPES, RewardDto } from './adjustment.dto';

const FORMAT = { dates: ['date'] };

@Injectable()
export class RewardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: HrLookups,
  ) {}

  list(userId: string, page: PageRequest, search?: string) {
    const where: Prisma.EmployeeRewardWhereInput = {
      userId,
      ...searchOr(search, [
        likeDate('date', search),
        likeEnum('type', REWARD_TYPES, search),
        likeText('description', search),
        likeText('uniqueId', search),
        likeEmployee(search),
      ]),
    };
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.employeeReward.findMany({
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
      () => this.prisma.employeeReward.count({ where }),
      page,
    );
  }

  async create(userId: string, dto: RewardDto) {
    await this.lookups.employee(userId, dto.employee_id);
    const row = await this.prisma.employeeReward.create({
      data: this.toData(userId, dto),
    });
    return apiRow(row, FORMAT);
  }

  async update(userId: string, id: string, dto: RewardDto) {
    await this.owned(userId, id);
    await this.lookups.employee(userId, dto.employee_id);
    const row = await this.prisma.employeeReward.update({
      where: { id },
      data: this.toData(userId, dto),
    });
    return apiRow(row, FORMAT);
  }

  async remove(userId: string, id: string) {
    if (idOrNull(id)) {
      await this.prisma.employeeReward.deleteMany({ where: { id, userId } });
    }
    return true;
  }

  private async owned(userId: string, id: string) {
    const row = idOrNull(id)
      ? await this.prisma.employeeReward.findUnique({ where: { id } })
      : null;
    if (!row) {
      throw missing('id');
    }
    if (row.userId !== userId) {
      throw notOwned('id');
    }
  }

  private toData(userId: string, dto: RewardDto) {
    return {
      userId,
      employeeId: dto.employee_id,
      date: toDateOnly(dto.date),
      type: dto.type,
      value: String(dto.value),
      description: dto.description,
    };
  }
}
