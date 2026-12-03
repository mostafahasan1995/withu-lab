import { Injectable } from '@nestjs/common';
import { normalizePhone } from '../../common/phone/normalize-phone';
import { PageRequest, paginate } from '../../common/pagination/paginate';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { employeeJson } from '../employees/employee-json';
import { HrLookups } from '../hr-lookups';
import {
  apiRow,
  idOrNull,
  likeDate,
  likeEnum,
  likeText,
  missing,
  notOwned,
  searchOr,
  toDateOnly,
  toTimeOnly,
} from '../hr-support';
import { attendanceDuration } from './attendance.rules';
import {
  AdvanceDto,
  AttendanceDto,
  END_OF_SERVICE_REASONS,
  EndOfServiceDto,
} from './records.dto';

const ADVANCE = { dates: ['date', 'startDate', 'endDate'] };
const ATTENDANCE = {
  dates: ['date'],
  times: ['entryTime', 'exitTime', 'duration'],
};

/** Also matches the employee's login name or first / last name (the dashboard's search box). */
const employeeNamed = (search?: string) =>
  search === undefined
    ? null
    : {
        employee: {
          is: {
            OR: [
              likeText('employeeName', search),
              likeText('firstName', search),
              likeText('lastName', search),
            ],
          },
        },
      };

/**
 * Advances, attendances and end-of-service benefits: add and list, like the old routes. Advances
 * can also be edited and deleted by their owner (the business HR pages).
 */
@Injectable()
export class RecordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: HrLookups,
  ) {}

  listAdvances(userId: string, page: PageRequest, search?: string) {
    const where: Prisma.AdvanceWhereInput = {
      userId,
      ...searchOr(search, [
        likeText('phone', search),
        likeText('jobName', search),
        likeText('employeeName', search),
        likeText('uniqueId', search),
      ]),
    };
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.advance.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map((row) => apiRow(row, ADVANCE)),
      () => this.prisma.advance.count({ where }),
      page,
    );
  }

  async createAdvance(userId: string, dto: AdvanceDto) {
    const data = await this.advanceData(userId, dto);
    const row = await this.prisma.advance.create({
      data: { userId, ...data },
    });
    return apiRow(row, ADVANCE);
  }

  /** Replaces every field of one of the user's advances (same rules as `createAdvance`). */
  async updateAdvance(userId: string, id: string, dto: AdvanceDto) {
    const found = idOrNull(id)
      ? await this.prisma.advance.findUnique({ where: { id } })
      : null;
    if (!found) {
      throw missing('id');
    }
    if (found.userId !== userId) {
      throw notOwned('id');
    }
    const data = await this.advanceData(userId, dto);
    const row = await this.prisma.advance.update({ where: { id }, data });
    return apiRow(row, ADVANCE);
  }

  /** Deletes one of the user's advances; another user's id or an unknown id changes nothing. */
  async removeAdvance(userId: string, id: string) {
    if (idOrNull(id)) {
      await this.prisma.advance.deleteMany({ where: { id, userId } });
    }
    return true;
  }

  /** The columns of an advance; the employee must be one of the user's. */
  private async advanceData(userId: string, dto: AdvanceDto) {
    await this.lookups.employee(userId, dto.employee_id);
    const phone = normalizePhone(dto.phone);
    if (!phone) {
      // The old request turned an unusable phone into null, so `required` failed.
      throw new ValidationFailedException([
        {
          path: 'phone',
          rule: 'required',
          args: {},
          fallback: 'The phone field is required.',
        },
      ]);
    }
    return {
      employeeId: dto.employee_id,
      employeeName: dto.employee_name,
      jobName: dto.job_name,
      phone,
      advanceAmount: String(dto.advance_amount),
      discountAmount: String(dto.discount_amount),
      date: toDateOnly(dto.date),
      startDate: toDateOnly(dto.start_date),
      endDate: toDateOnly(dto.end_date),
    };
  }

  listAttendances(userId: string, page: PageRequest, search?: string) {
    const where: Prisma.EmployeeAttendanceWhereInput = {
      userId,
      ...searchOr(search, [likeDate('date', search), employeeNamed(search)]),
    };
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.employeeAttendance.findMany({
            where,
            include: { employee: true },
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map(({ employee, ...row }) => ({
          ...apiRow(row, ATTENDANCE),
          employee: employeeJson(employee),
        })),
      () => this.prisma.employeeAttendance.count({ where }),
      page,
    );
  }

  /** Stores the day as sent; the duration is the gap between entry and exit (`H:i`). */
  async createAttendance(userId: string, dto: AttendanceDto) {
    await this.lookups.employee(userId, dto.employee_id);
    const duration = attendanceDuration(dto.entry_time, dto.exit_time);
    const row = await this.prisma.employeeAttendance.create({
      data: {
        userId,
        employeeId: dto.employee_id,
        date: toDateOnly(dto.date),
        entryTime: toTimeOnly(dto.entry_time),
        longitudeEntry: dto.longitude_entry,
        latitudeEntry: dto.latitude_entry,
        exitTime: toTimeOnly(dto.exit_time),
        longitudeExit: dto.longitude_exit,
        latitudeExit: dto.latitude_exit,
        duration: toTimeOnly(duration),
      },
    });
    // The old response echoed the request values.
    return {
      ...apiRow(row, ATTENDANCE),
      date: dto.date,
      entry_time: dto.entry_time,
      exit_time: dto.exit_time,
      duration,
    };
  }

  listEndOfService(userId: string, page: PageRequest, search?: string) {
    const where: Prisma.EndOfServiceBenefitWhereInput = {
      userId,
      ...searchOr(search, [
        likeDate('date', search),
        likeEnum('reason', END_OF_SERVICE_REASONS, search),
        employeeNamed(search),
      ]),
    };
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.endOfServiceBenefit.findMany({
            where,
            include: {
              employee: {
                select: {
                  id: true,
                  employeeName: true,
                  firstName: true,
                  lastName: true,
                },
              },
            },
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map(({ employee, ...row }) => ({
          ...apiRow(row, { dates: ['date'] }),
          employee: employee && apiRow(employee),
        })),
      () => this.prisma.endOfServiceBenefit.count({ where }),
      page,
    );
  }

  async createEndOfService(userId: string, dto: EndOfServiceDto) {
    await this.lookups.employee(userId, dto.employee_id);
    const row = await this.prisma.endOfServiceBenefit.create({
      data: {
        userId,
        employeeId: dto.employee_id,
        reason: dto.reason,
        date: toDateOnly(dto.date),
        note: dto.note,
        amount: String(dto.amount),
      },
    });
    return apiRow(row, { dates: ['date'] });
  }
}
