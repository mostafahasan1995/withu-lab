import { Injectable } from '@nestjs/common';
import { dateColumn, parseLocal } from '../../catalog/common/app-days';
import { dateToString } from '../../catalog/common/values';
import { buildCalendar } from '../../catalog/units/unit-calendar';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { RentKind } from '../engine/price-engine';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Reservation statuses that hold a unit: a booking waiting for its payment holds it too. */
export const HOLDING_STATUSES = ['accept', 'payment_pending'] as const;

/** Days and hours that are blocked or booked, and whether units are free for a period. */
@Injectable()
export class AvailabilityService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * `reservation/getOverlappingDaysWithHours`: the blocked and booked days of all the units
   * merged into one calendar (the old route ignored the dates it received).
   */
  async calendar(unitIds: string[]) {
    const [blocked, reserved, firstPrice] = await Promise.all([
      this.prisma.blockedDate.findMany({ where: { unitId: { in: unitIds } } }),
      this.prisma.reservedUnit.findMany({
        where: {
          unitId: { in: unitIds },
          reservation: { is: { deletedAt: null } },
        },
      }),
      this.prisma.price.findFirst({ where: { unitId: { in: unitIds } } }),
    ]);
    return buildCalendar(
      blocked.map((row) => ({
        day: dateToString(row.blockedDate),
        hours: Array.isArray(row.hours) ? (row.hours as string[]) : null,
      })),
      reserved.flatMap((row) =>
        row.reservationId && Array.isArray(row.dayHour)
          ? [
              {
                reservationId: row.reservationId,
                dayHour: row.dayHour as { day: string; hours: string[] }[],
              },
            ]
          : [],
      ),
      firstPrice?.type === 'hour',
    );
  }

  /**
   * Units that cannot be booked from `from` to `to` (the booking dates, `to` excluded):
   * a blocked day inside the period, or a holding booking that overlaps it.
   * A saved booking ends at its last night or hour, so it still occupies that whole slot.
   * Pass the booking transaction as `tx` to read inside it.
   */
  async unavailableUnits(
    unitIds: string[],
    rentType: RentKind,
    from: string,
    to: string,
    tx?: Prisma.TransactionClient,
  ): Promise<string[]> {
    const db = tx ?? this.prisma;
    const slot = rentType === 'day' ? DAY_MS : HOUR_MS;
    const start = parseLocal(from);
    const end = parseLocal(to);
    if (!start || !end) {
      return [];
    }
    const lastDay = new Date(end.getTime() - 1).toISOString().slice(0, 10);
    const [blocked, reserved] = await Promise.all([
      db.blockedDate.findMany({
        where: {
          unitId: { in: unitIds },
          blockedDate: {
            gte: dateColumn(from.slice(0, 10)),
            lte: dateColumn(
              lastDay > from.slice(0, 10) ? lastDay : from.slice(0, 10),
            ),
          },
        },
      }),
      db.reservedUnit.findMany({
        where: {
          unitId: { in: unitIds },
          from: { lt: end },
          to: { gt: new Date(start.getTime() - slot) },
          reservation: {
            is: { deletedAt: null, status: { in: [...HOLDING_STATUSES] } },
          },
        },
        select: { unitId: true },
      }),
    ]);
    const taken = new Set(
      reserved.flatMap((r) => (r.unitId ? [r.unitId] : [])),
    );
    for (const row of blocked) {
      if (
        row.unitId &&
        this.blocks(
          rentType,
          dateToString(row.blockedDate),
          row.hours,
          start,
          end,
        )
      ) {
        taken.add(row.unitId);
      }
    }
    return unitIds.filter((id) => taken.has(id));
  }

  /** A blocked day stops day bookings; for hour bookings only its blocked hours (all day when none). */
  private blocks(
    rentType: RentKind,
    day: string,
    hours: unknown,
    start: Date,
    end: Date,
  ): boolean {
    const blockedHours = Array.isArray(hours) ? (hours as string[]) : [];
    if (rentType === 'day' || blockedHours.length === 0) {
      return true;
    }
    for (let t = start.getTime(); t < end.getTime(); t += HOUR_MS) {
      const local = new Date(t + 3 * HOUR_MS).toISOString();
      if (
        local.slice(0, 10) === day &&
        blockedHours.includes(`${local.slice(11, 13)}:00`)
      ) {
        return true;
      }
    }
    return false;
  }
}
