import { BadRequestException, Injectable } from '@nestjs/common';
import {
  type PageRequest,
  paginateOrAll,
} from '../../common/pagination/paginate';
import { toApiRow } from '../../common/serialization/to-api-row';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { Prisma } from '../../generated/prisma/client';
import { isId, notFoundData } from '../../infra/http/problems';
import { PrismaService } from '../../prisma/prisma.service';
import {
  filled,
  isTruthy,
  ownedUnitIds,
  relation,
  TIMESTAMPS,
} from '../social-support';
import { AddComplaintDto } from './complaint.dto';

const INCLUDE = {
  unit: { select: { id: true, title: true } },
  userOrdinary: {
    select: { id: true, username: true, companyName: true, image: true },
  },
} as const;

type ComplaintRow = Prisma.UnitComplaintGetPayload<{ include: typeof INCLUDE }>;

const present = ({ unit, userOrdinary, ...complaint }: ComplaintRow) => ({
  ...toApiRow(complaint, TIMESTAMPS),
  unit: relation(unit),
  user_ordinary: relation(userOrdinary),
});

export interface OwnerComplaintQuery {
  unit_id?: string;
  complaint?: string;
  asc?: string;
  search?: string;
}

@Injectable()
export class ComplaintsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Complaints about the units of a lessor, with filters and search. */
  async ownerList(
    ownerId: string,
    page: PageRequest,
    query: OwnerComplaintQuery,
  ) {
    const unitIds = await ownedUnitIds(this.prisma, ownerId);
    const unitId = filled(query.unit_id);
    const text = filled(query.complaint);
    const search = filled(query.search);
    const like = (value: string) =>
      ({ contains: value, mode: 'insensitive' }) as const;
    const where: Prisma.UnitComplaintWhereInput = {
      deletedAt: null,
      unitId: { in: unitId ? unitIds.filter((id) => id === unitId) : unitIds },
      AND: [
        text ? { complaint: like(text) } : {},
        search
          ? {
              OR: [
                { complaint: like(search) },
                { unit: { title: like(search) } },
                { userOrdinary: { username: like(search) } },
                { userOrdinary: { companyName: like(search) } },
              ],
            }
          : {},
      ],
    };
    return this.paged(page, where, isTruthy(query.asc) ? 'asc' : 'desc');
  }

  /** Every complaint, for the admin. */
  allForAdmin(page: PageRequest) {
    return this.paged(page, { deletedAt: null }, 'desc');
  }

  /** A tenant files one complaint per unit. */
  async add(tenantId: string, dto: AddComplaintDto) {
    await this.assertExist(dto);
    const duplicate = await this.prisma.unitComplaint.findFirst({
      where: { unitId: dto.unit_id, userOrdinaryId: tenantId, deletedAt: null },
    });
    if (duplicate) {
      throw new BadRequestException('social.add_new_complaint');
    }
    const complaint = await this.prisma.unitComplaint.create({
      data: {
        unitId: dto.unit_id,
        userOrdinaryId: tenantId,
        userId: dto.user_id,
        reasonComplaintId: dto.reason_complaint_id,
        complaint: dto.complaint ?? null,
      },
    });
    return toApiRow(complaint, TIMESTAMPS);
  }

  /** Soft-deletes a complaint and returns it. */
  async remove(id: string) {
    const complaint = isId(id)
      ? await this.prisma.unitComplaint.findFirst({
          where: { id, deletedAt: null },
        })
      : null;
    if (!complaint) {
      throw notFoundData();
    }
    await this.prisma.unitComplaint.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return toApiRow(complaint, TIMESTAMPS);
  }

  private paged(
    page: PageRequest,
    where: Prisma.UnitComplaintWhereInput,
    direction: 'asc' | 'desc',
  ) {
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.unitComplaint.findMany({
            where,
            orderBy: [{ createdAt: direction }, { id: direction }],
            include: INCLUDE,
            skip,
            take,
          })
        ).map(present),
      () => this.prisma.unitComplaint.count({ where }),
      page,
    );
  }

  /** Laravel `exists` rules of the add request. */
  private async assertExist(dto: AddComplaintDto): Promise<void> {
    const checks = [
      [
        'unit_id',
        dto.unit_id,
        (id: string) => this.prisma.unit.count({ where: { id } }),
      ],
      [
        'user_id',
        dto.user_id,
        (id: string) => this.prisma.user.count({ where: { id } }),
      ],
      [
        'reason_complaint_id',
        dto.reason_complaint_id,
        (id: string) => this.prisma.reasonComplaint.count({ where: { id } }),
      ],
    ] as const;
    const failed: string[] = [];
    for (const [path, id, count] of checks) {
      if (!isId(id) || (await count(id)) === 0) {
        failed.push(path);
      }
    }
    if (failed.length) {
      throw ruleFailure(failed, 'exists');
    }
  }
}
