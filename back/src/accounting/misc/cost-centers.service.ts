import { Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { PrismaService } from '../../prisma/prisma.service';
import { customFailure, requiredFailure } from '../common/failures';
import { presentRow } from '../common/present';
import { AddCostCenterDto, UpdateCostCenterDto } from './dto/misc.dto';

const HIDDEN = ['userId', 'createdAt', 'updatedAt', 'deletedAt'];

/** Cost centers; every change answers with the refreshed list (old `CostCenterService`). */
@Injectable()
export class CostCentersService {
  constructor(private readonly prisma: PrismaService) {}

  async index(userId: string, page: PageRequest) {
    const where = { userId, deletedAt: null };
    const result = await paginateOrAll(
      (skip, take) =>
        this.prisma.costCenter.findMany({
          where,
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          skip,
          take,
        }),
      () => this.prisma.costCenter.count({ where }),
      page,
    );
    const present = (row: object) => presentRow(row, { hidden: HIDDEN });
    return Array.isArray(result)
      ? result.map(present)
      : { ...result, data: result.data.map(present) };
  }

  async add(userId: string, dto: AddCostCenterDto, page: PageRequest) {
    await this.assertCodeFree(userId, dto.code);
    await this.prisma.costCenter.create({
      data: { userId, name: dto.name, code: dto.code },
    });
    return this.index(userId, page);
  }

  async update(
    userId: string,
    id: string | undefined,
    dto: UpdateCostCenterDto,
    page: PageRequest,
  ) {
    const center = await this.owned(userId, id);
    if (dto.code !== undefined)
      await this.assertCodeFree(userId, dto.code, center.id);
    await this.prisma.costCenter.update({
      where: { id: center.id },
      data: { name: dto.name, code: dto.code },
    });
    return this.index(userId, page);
  }

  async delete(userId: string, id: string | undefined, page: PageRequest) {
    const center = await this.owned(userId, id);
    await this.prisma.$transaction([
      this.prisma.accountTreeJournal.updateMany({
        where: { costCenterId: center.id },
        data: { costCenterId: null },
      }),
      this.prisma.costCenter.update({
        where: { id: center.id },
        data: { deletedAt: new Date() },
      }),
    ]);
    return this.index(userId, page);
  }

  /** The center exists (not archived) and is the business' own. */
  private async owned(userId: string, id: string | undefined) {
    if (!id) throw requiredFailure('id');
    const center = isUuid(id)
      ? await this.prisma.costCenter.findFirst({
          where: { id, deletedAt: null },
        })
      : null;
    if (!center) throw ruleFailure('id', 'exists');
    if (center.userId !== userId) {
      throw customFailure(
        'id',
        'The attribute does not belong to the authenticated user',
      );
    }
    return center;
  }

  /** Codes are unique per business, archived centers included (the database rule). */
  private async assertCodeFree(
    userId: string,
    code: string,
    ignoreId?: string,
  ) {
    const taken = await this.prisma.costCenter.count({
      where: { userId, code, ...(ignoreId && { id: { not: ignoreId } }) },
    });
    if (taken) throw ruleFailure('code', 'unique');
  }
}
