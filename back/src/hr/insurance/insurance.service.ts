import { Injectable } from '@nestjs/common';
import { PageRequest, paginate } from '../../common/pagination/paginate';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { HrLookups } from '../hr-lookups';
import {
  apiRow,
  idOrNull,
  likeText,
  missing,
  notOwned,
  searchOr,
} from '../hr-support';
import { InsurancePlanDto, InsurancePlanUpdateDto } from './insurance.dto';

/** Code and names of a plan's account, shown in the dashboard list (new, additive). */
const ACCOUNT = {
  select: { id: true, code: true, nameAr: true, nameEn: true },
} as const;

const accountJson = (
  account: { id: string; code: string; nameAr: string; nameEn: string } | null,
) =>
  account && {
    id: account.id,
    code: account.code,
    name_ar: account.nameAr,
    name_en: account.nameEn,
  };

@Injectable()
export class InsuranceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: HrLookups,
  ) {}

  list(userId: string, page: PageRequest, search?: string) {
    const where: Prisma.SocialInsurancePlanWhereInput = {
      userId,
      ...searchOr(search, [likeText('name', search)]),
    };
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.socialInsurancePlan.findMany({
            where,
            include: { deductionsAccount: ACCOUNT, expensesAccount: ACCOUNT },
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map(({ deductionsAccount, expensesAccount, ...row }) => ({
          ...apiRow(row),
          deductions_account: accountJson(deductionsAccount),
          expenses_account: accountJson(expensesAccount),
        })),
      () => this.prisma.socialInsurancePlan.count({ where }),
      page,
    );
  }

  async create(userId: string, dto: InsurancePlanDto) {
    await this.checkAccounts(userId, dto);
    const row = await this.prisma.socialInsurancePlan.create({
      data: {
        userId,
        ...this.toData(dto),
      } as Prisma.SocialInsurancePlanUncheckedCreateInput,
    });
    return apiRow(row);
  }

  async update(userId: string, id: string, dto: InsurancePlanUpdateDto) {
    const plan = idOrNull(id)
      ? await this.prisma.socialInsurancePlan.findUnique({ where: { id } })
      : null;
    if (!plan) {
      throw missing('id');
    }
    if (plan.userId !== userId) {
      throw notOwned('id');
    }
    await this.checkAccounts(userId, dto);
    const row = await this.prisma.socialInsurancePlan.update({
      where: { id },
      data: this.toData(dto),
    });
    return apiRow(row);
  }

  async remove(userId: string, id: string) {
    if (idOrNull(id)) {
      await this.prisma.socialInsurancePlan.deleteMany({
        where: { id, userId },
      });
    }
    return null;
  }

  /** Each account must exist and be one of the user's own or the shared (default) accounts. */
  private async checkAccounts(userId: string, dto: InsurancePlanUpdateDto) {
    for (const path of [
      'account_tree_deductions',
      'account_tree_expenses',
    ] as const) {
      if (dto[path] !== undefined) {
        await this.lookups.accountTree(dto[path], path, userId);
      }
    }
  }

  private toData(dto: InsurancePlanUpdateDto) {
    const decimal = (value?: number) =>
      value === undefined ? undefined : String(value);
    return {
      name: dto.name,
      employeeShare: decimal(dto.employee_share),
      companyShare: decimal(dto.company_share),
      accountTreeDeductions: dto.account_tree_deductions,
      accountTreeExpenses: dto.account_tree_expenses,
    };
  }
}
