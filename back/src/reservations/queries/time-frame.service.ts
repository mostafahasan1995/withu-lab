import { Injectable } from '@nestjs/common';
import { dateColumn } from '../../catalog/common/app-days';
import { fromAppDateTime } from '../../common/serialization/app-time';
import { toLaravelTimestamp } from '../../common/serialization/to-api-row';
import { dbDateTime } from '../../infra/http/resource-format';
import { HOLDING_STATUSES } from '../../pricing/calculator/availability.service';
import { PrismaService } from '../../prisma/prisma.service';

const HOUR_MS = 3_600_000;
const TEN_YEARS_MS = 10 * 365.25 * 86_400_000;

const instant = (text: string | undefined, fallback: number): Date =>
  (text && (fromAppDateTime(text) ?? new Date(Date.parse(text)))) ||
  new Date(fallback);

/** `checkUnitsAvailabilityByTimeFrame`: is every unit free for the asked period? */
@Injectable()
export class TimeFrameService {
  constructor(private readonly prisma: PrismaService) {}

  async check(
    unitIds: string[],
    startDate: string | undefined,
    endDate: string | undefined,
    rentType: string | undefined,
  ) {
    const now = Date.now();
    const start = instant(startDate, now);
    const end = instant(endDate, now + TEN_YEARS_MS);
    // A booking ends at its last night or hour, which it still occupies.
    const slot =
      rentType === 'daily' || rentType === 'يومي' ? 24 * HOUR_MS : HOUR_MS;
    const [blocked, taken] = await Promise.all([
      this.prisma.blockedDate.count({
        where: {
          unitId: { in: unitIds },
          blockedDate: {
            gte: dateColumn(dbDateTime(start)?.slice(0, 10) ?? ''),
            lte: dateColumn(dbDateTime(end)?.slice(0, 10) ?? ''),
          },
        },
      }),
      this.prisma.reservedUnit.count({
        where: {
          unitId: { in: unitIds },
          from: { lte: end },
          to: { gt: new Date(start.getTime() - slot) },
          reservation: {
            is: { deletedAt: null, status: { in: [...HOLDING_STATUSES] } },
          },
        },
      }),
    ]);
    return {
      user_sent_date: {
        availability: blocked === 0 && taken === 0,
        start_date: toLaravelTimestamp(start),
        end_date: toLaravelTimestamp(end),
        generated_date: false,
      },
    };
  }
}
