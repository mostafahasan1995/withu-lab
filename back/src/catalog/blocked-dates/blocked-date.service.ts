import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { toApiRow } from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import { PrismaService } from '../../prisma/prisma.service';
import { dateColumn } from '../common/app-days';
import { problem } from '../common/failures';
import { dateToString } from '../common/values';
import { BlockedDateItemDto } from './blocked-date.dto';

type BlockedRow = Prisma.BlockedDateGetPayload<object>;

/**
 * The old model stored `hours` JSON-encoded twice, so the API returned the hours as a JSON text
 * (`"[\"10:00\"]"`). The column holds real JSON now; the response keeps the old shape.
 */
const present = (row: BlockedRow) => ({
  ...toApiRow(row, ['blockedDate', 'hours']),
  blocked_date: dateToString(row.blockedDate),
  hours: row.hours === null ? null : JSON.stringify(row.hours),
});

/** Days (and hours) a lessor blocks. The reservations module reads `blocked_dates` through Prisma. */
@Injectable()
export class BlockedDateService {
  constructor(private readonly prisma: PrismaService) {}

  async list(unitId: string) {
    if (!isUuid(unitId)) {
      return [];
    }
    const rows = await this.prisma.blockedDate.findMany({
      where: { unitId },
      select: { id: true, blockedDate: true },
      orderBy: { blockedDate: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      blocked_date: dateToString(row.blockedDate),
    }));
  }

  /** Blocks the days; a day that is already blocked gets its hours replaced. Hours are kept sorted. */
  async store(unitId: string, dates: BlockedDateItemDto[]) {
    return this.prisma.$transaction(async (db) => {
      const rows = [];
      for (const item of dates) {
        const blockedDate = dateColumn(item.date);
        const hours = item.hours ? [...item.hours].sort() : null;
        rows.push(
          await db.blockedDate.upsert({
            where: { unitId_blockedDate: { unitId, blockedDate } },
            create: { unitId, blockedDate, hours: hours ?? Prisma.DbNull },
            update: { hours: hours ?? Prisma.DbNull },
          }),
        );
      }
      return rows.map(present);
    });
  }

  /** Unblocks the days of `blocked_date` and answers the removed rows (`[]` when none matched). */
  async remove(unitId: string, input: unknown) {
    if (!Array.isArray(input)) {
      throw problem();
    }
    const days = input.flatMap((value) =>
      typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? [dateColumn(value)]
        : [],
    );
    const rows = await this.prisma.blockedDate.findMany({
      where: { unitId, blockedDate: { in: days } },
    });
    await this.prisma.blockedDate.deleteMany({
      where: { id: { in: rows.map((row) => row.id) } },
    });
    return rows.map(present);
  }
}
