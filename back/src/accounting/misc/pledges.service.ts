import { Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { PrismaService } from '../../prisma/prisma.service';
import { customFailure } from '../common/failures';
import { presentRow } from '../common/present';
import { toDateOnly } from '../common/validators';
import { Prisma } from '../../generated/prisma/client';
import { PledgeDto } from './dto/misc.dto';

const PLEDGE_VIEW = { dates: ['date'], flags: ['cashPledge', 'isHr'] } as const;

/** The HR employee of a pledge, as the business pages show it (new, additive). */
const EMPLOYEE_SELECT = {
  id: true,
  uniqueId: true,
  employeeName: true,
  firstName: true,
  lastName: true,
  jobTitle: true,
  mobileNumber: true,
  gender: true,
} as const;

type PledgeEmployee = Prisma.EmployeeGetPayload<{
  select: typeof EMPLOYEE_SELECT;
}>;

const employeeJson = (employee: PledgeEmployee | null) =>
  employee && presentRow(employee);

/** A pledge row with its `employee` (null when it has none). */
function presentPledge({
  employee,
  items,
  ...pledge
}: { employee: PledgeEmployee | null; items?: object[] } & object) {
  return {
    ...presentRow(pledge, PLEDGE_VIEW),
    employee: employeeJson(employee),
    ...(items && { items: items.map((item) => presentRow(item)) }),
  };
}

const contains = (value: string) => ({
  contains: value,
  mode: 'insensitive' as const,
});

/**
 * Search of the business list: the number (`#12` or `12`), the employee's name or job title
 * (typed on the pledge or of its HR employee) and the receive place.
 */
function searchWhere(search?: string): Prisma.PledgeWhereInput {
  if (search === undefined) return {};
  const number = search.replace(/^#/, '');
  return {
    OR: [
      { uniqueId: contains(number) },
      { employeeName: contains(search) },
      { jobTitle: contains(search) },
      { receivePlace: contains(search) },
      {
        employee: {
          is: {
            OR: [
              { employeeName: contains(search) },
              { firstName: contains(search) },
              { lastName: contains(search) },
              { jobTitle: contains(search) },
            ],
          },
        },
      },
    ],
  };
}

/** Custody (pledges) handed to employees (old `PledgeService`). */
@Injectable()
export class PledgesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: PledgeDto) {
    if (dto.employee_id) await this.assertEmployee(userId, dto.employee_id);
    // Distinct creation times keep the items in the order they were sent.
    const start = Date.now();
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
          create: (dto.data_pledge ?? []).map((item, index) => ({
            description: item.description,
            address: item.address,
            quantity: item.quantity ?? 0,
            notes: item.notes,
            createdAt: new Date(start + index),
          })),
        },
      },
    });
    return presentRow(pledge, PLEDGE_VIEW);
  }

  /** `search` (optional) narrows the list; every row also has its HR `employee` (or null). */
  async index(userId: string, page: PageRequest, search?: string) {
    const where: Prisma.PledgeWhereInput = { userId, ...searchWhere(search) };
    const result = await paginateOrAll(
      (skip, take) =>
        this.prisma.pledge.findMany({
          where,
          include: { employee: { select: EMPLOYEE_SELECT } },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        }),
      () => this.prisma.pledge.count({ where }),
      page,
    );
    return Array.isArray(result)
      ? result.map(presentPledge)
      : { ...result, data: result.data.map(presentPledge) };
  }

  /**
   * An unknown id gives an empty `data`, as before. The pledge comes with its HR `employee`
   * (or null) and its `items`.
   */
  async show(userId: string, id: string) {
    const pledge = isUuid(id)
      ? await this.prisma.pledge.findFirst({
          where: { id, userId },
          include: {
            employee: { select: EMPLOYEE_SELECT },
            items: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
          },
        })
      : null;
    return pledge && presentPledge(pledge);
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
