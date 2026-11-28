import { Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { PrismaService } from '../../prisma/prisma.service';
import { customFailure } from '../common/failures';
import { presentRow } from '../common/present';
import { toDateOnly } from '../common/validators';
import { PledgeDto } from './dto/misc.dto';

const PLEDGE_VIEW = { dates: ['date'], flags: ['cashPledge', 'isHr'] } as const;

/** Custody (pledges) handed to employees (old `PledgeService`). */
@Injectable()
export class PledgesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: PledgeDto) {
    if (dto.employee_id) await this.assertEmployee(userId, dto.employee_id);
    const pledge = await this.prisma.pledge.create({
      data: {
        userId,
        employeeName: dto.employee_name,
        jobTitle: dto.job_title,
        date: dto.date ? toDateOnly(dto.date) : undefined,
        receivePlace: dto.receive_place,
        amount: dto.amount?.toString(),
        cashPledge: dto.cash_pledge ?? false,
        isHr: dto.is_hr ?? false,
        employeeId: dto.employee_id,
        items: {
          create: (dto.data_pledge ?? []).map((item) => ({
            description: item.description,
            address: item.address,
            quantity: item.quantity ?? 0,
            notes: item.notes,
          })),
        },
      },
    });
    return presentRow(pledge, PLEDGE_VIEW);
  }

  async index(userId: string, page: PageRequest) {
    const where = { userId };
    const result = await paginateOrAll(
      (skip, take) =>
        this.prisma.pledge.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        }),
      () => this.prisma.pledge.count({ where }),
      page,
    );
    const present = (row: object) => presentRow(row, PLEDGE_VIEW);
    return Array.isArray(result)
      ? result.map(present)
      : { ...result, data: result.data.map(present) };
  }

  /** An unknown id gives an empty `data`, as before. */
  async show(userId: string, id: string) {
    const pledge = isUuid(id)
      ? await this.prisma.pledge.findFirst({ where: { id, userId } })
      : null;
    return pledge && presentRow(pledge, PLEDGE_VIEW);
  }

  async delete(userId: string, id: string): Promise<void> {
    if (!isUuid(id)) return;
    await this.prisma.$transaction([
      this.prisma.dataPledge.deleteMany({ where: { pledge: { id, userId } } }),
      this.prisma.pledge.deleteMany({ where: { id, userId } }),
    ]);
  }

  /** Old `exists:employees,id` and `UserOwnsModel(Employee)`. */
  private async assertEmployee(userId: string, id: string) {
    const employee = isUuid(id)
      ? await this.prisma.employee.findFirst({ where: { id } })
      : null;
    if (!employee) throw ruleFailure('employee_id', 'exists');
    if (employee.userId !== userId) {
      throw customFailure(
        'employee_id',
        'The selected record does not belong to the authenticated user.',
      );
    }
  }
}
