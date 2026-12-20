import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { Prisma } from '../../generated/prisma/client';
import { HOLDING_STATUSES } from '../../pricing/calculator/availability.service';
import { PrismaService } from '../../prisma/prisma.service';
import { dateColumn, localToday, parseLocal } from '../common/app-days';
import { ruleKeyFailure } from '../common/failures';
import { dateToString } from '../common/values';
import type { UpdateCalendarDaysDto } from './business-calendar.dto';
import {
  bookingsByDay,
  type HeldBooking,
  MAX_RANGE_DAYS,
  monthDays,
  priceOn,
  rangeDays,
  type UnitRates,
} from './calendar-days';

const DAY_MS = 86_400_000;

const amount = (value: Decimal.Value | { toString(): string } | null) =>
  value === null ? null : Number(value.toString());

/** The unit as the calendar reads it: prices, settings and its discounts. */
const UNIT_INCLUDE = {
  property: { select: { id: true, name: true, userId: true } },
  price: true,
  priceLastWeek: true,
  longTimePrices: true,
} satisfies Prisma.UnitInclude;

type CalendarUnit = Prisma.UnitGetPayload<{ include: typeof UNIT_INCLUDE }>;

/** A date column filter for the days `first`..`last`. */
const between = (first: string, last: string) => ({
  gte: dateColumn(first),
  lte: dateColumn(last),
});

/**
 * The business calendar of one unit (owner only; the controller checks it): a month of days with
 * the price each night costs (its own price, else the weekend price, else the base price), the
 * blocked days and the days a real booking holds; and the changes of days, one or a range.
 */
@Injectable()
export class BusinessCalendarService {
  constructor(private readonly prisma: PrismaService) {}

  /** The owner's complete units of complete properties, for the unit picker (property, then unit). */
  async units(ownerId: string) {
    const rows = await this.prisma.unit.findMany({
      where: {
        deletedAt: null,
        isComplete: true,
        property: {
          is: { userId: ownerId, isComplete: true, deletedAt: null },
        },
      },
      select: {
        id: true,
        title: true,
        property: { select: { id: true, name: true } },
        price: { select: { type: true } },
      },
      orderBy: [{ property: { createdAt: 'asc' } }, { createdAt: 'asc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      property_id: row.property?.id ?? null,
      property_name: row.property?.name ?? null,
      rent_type: row.price?.type ?? 'day',
    }));
  }

  /** `month` (`Y-m`, already checked): the unit's settings and every day of the month. */
  async month(unitId: string, month: string, now = new Date()) {
    const days = monthDays(month) ?? [];
    const unit = await this.unit(unitId);
    const longPrices = await this.prisma.longPrice.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const percents = new Map(
      unit.longTimePrices.map((pivot) => [pivot.longPriceId, pivot.price]),
    );
    const discounts = longPrices.map((longPrice) => {
      const percent = percents.get(longPrice.id);
      return {
        id: longPrice.id,
        key: longPrice.key,
        name: longPrice.name,
        num_day: longPrice.numDay,
        enabled: percent !== undefined,
        percent: percent === undefined ? null : amount(percent),
      };
    });
    return {
      unit: {
        id: unit.id,
        title: unit.title,
        property_id: unit.property?.id ?? null,
        property_name: unit.property?.name ?? null,
        rent_type: unit.price?.type ?? 'day',
        base_price: amount(unit.price?.price ?? null),
        hour_price: amount(unit.price?.hourPrice ?? null),
        less_time_reservation: unit.lessTimeReservation,
        more_time_reservation: unit.moreTimeReservation,
        availability_window: unit.availabilityWindow,
        discounts,
        enabled_discounts: discounts.filter((d) => d.enabled).length,
      },
      month,
      today: localToday(now),
      days: await this.dayEntries(unit, days, now),
    };
  }

  /**
   * Blocks / frees the days and / or sets / removes their own price. Days a real booking holds
   * are skipped (and counted); past days cannot change.
   */
  async updateDays(
    unitId: string,
    dto: UpdateCalendarDaysDto,
    now = new Date(),
  ) {
    const to = dto.to ?? dto.from;
    if (to < dto.from) {
      throw ruleKeyFailure(
        'to',
        'after_or_equal',
        'The to must be a date after or equal to from.',
        { date: 'from' },
      );
    }
    const today = localToday(now);
    if (dto.from < today) {
      throw ruleKeyFailure(
        'from',
        'after_or_equal',
        `The from must be a date after or equal to ${today}.`,
        { date: today },
      );
    }
    const days = rangeDays(dto.from, to);
    if (days.length > MAX_RANGE_DAYS) {
      throw ruleKeyFailure(
        'to',
        'before_or_equal',
        `The to must be at most ${MAX_RANGE_DAYS} days after from.`,
        { date: `from + ${MAX_RANGE_DAYS - 1} days` },
      );
    }
    const clearPrice = dto.price === null || (dto.price as unknown) === '';
    if (dto.status === undefined && dto.price === undefined) {
      throw ruleKeyFailure(
        'status',
        'required_without',
        'The status field is required when price is not present.',
        { values: 'price' },
      );
    }
    const unit = await this.unit(unitId);
    const booked = bookingsByDay(await this.heldBookings(unit, days));
    const free = days.filter((day) => !booked.has(day));
    const dates = free.map(dateColumn);
    await this.prisma.$transaction(async (db) => {
      if (dto.status !== undefined) {
        // A whole-day block (no hours), also over a part-day block of an hour unit.
        await db.blockedDate.deleteMany({
          where: { unitId, blockedDate: { in: dates } },
        });
        if (dto.status === 'blocked') {
          await db.blockedDate.createMany({
            data: dates.map((blockedDate) => ({ unitId, blockedDate })),
          });
        }
      }
      if (dto.price !== undefined) {
        await db.unitDayPrice.deleteMany({
          where: { unitId, date: { in: dates } },
        });
        if (!clearPrice) {
          const price = new Decimal(dto.price as number);
          await db.unitDayPrice.createMany({
            data: dates.map((date) => ({ unitId, date, price })),
          });
        }
      }
    });
    return {
      changed: free.length,
      skipped_booked: days.length - free.length,
      days: await this.dayEntries(unit, days, now),
    };
  }

  /** The unit's base price (`prices.price`); a unit without a price row gets one (by the day). */
  async updateBasePrice(unitId: string, price: number) {
    const value = new Decimal(price);
    await this.prisma.price.upsert({
      where: { unitId },
      create: { unitId, price: value, type: 'day' },
      update: { price: value },
    });
    return { base_price: amount(value) };
  }

  private async unit(unitId: string): Promise<CalendarUnit> {
    return this.prisma.unit.findUniqueOrThrow({
      where: { id: unitId },
      include: UNIT_INCLUDE,
    });
  }

  /** Price, block and booking of each day. */
  private async dayEntries(unit: CalendarUnit, days: string[], now: Date) {
    if (!days.length) {
      return [];
    }
    const range = between(days[0], days[days.length - 1]);
    const [dayPrices, blocked, bookings] = await Promise.all([
      this.prisma.unitDayPrice.findMany({
        where: { unitId: unit.id, date: range },
      }),
      this.prisma.blockedDate.findMany({
        where: { unitId: unit.id, blockedDate: range },
      }),
      this.heldBookings(unit, days),
    ]);
    const hourly = unit.price?.type === 'hour';
    const rates: UnitRates = {
      base: unit.price?.price ?? null,
      weekend: Object.fromEntries(
        unit.priceLastWeek.map((row) => [row.day, row.price]),
      ),
      days: Object.fromEntries(
        dayPrices.map((row) => [dateToString(row.date), row.price]),
      ),
      hourly,
    };
    const blocks = new Map(
      blocked.map((row) => [
        dateToString(row.blockedDate),
        Array.isArray(row.hours) ? (row.hours as string[]) : [],
      ]),
    );
    const booked = bookingsByDay(bookings);
    const today = localToday(now);
    return days.map((day) => {
      const { price, source } = priceOn(day, rates);
      const hours = blocks.get(day);
      // Day units: any row blocks the day. Hour units: a row without hours blocks all of it.
      const whole = hours !== undefined && (!hourly || hours.length === 0);
      const booking = booked.get(day);
      return {
        date: day,
        price: amount(price),
        source,
        day_price: amount(rates.days[day] ?? null),
        blocked: whole,
        blocked_hours: whole || hours === undefined ? [] : hours,
        past: day < today,
        booking: booking
          ? {
              id: booking.id,
              unique_id: booking.uniqueId,
              guest: booking.guest,
            }
          : null,
      };
    });
  }

  /**
   * Bookings that hold the unit (accepted or waiting for payment) on some of the days. The guest
   * is the tenant account's name, else the name the owner saved in the customer list (reception
   * guests), else the phone.
   */
  private async heldBookings(
    unit: CalendarUnit,
    days: string[],
  ): Promise<HeldBooking[]> {
    const unitId = unit.id;
    const start = parseLocal(days[0]);
    const last = parseLocal(days[days.length - 1]);
    if (!start || !last) {
      return [];
    }
    const end = new Date(last.getTime() + DAY_MS);
    const rows = await this.prisma.reservedUnit.findMany({
      where: {
        unitId,
        reservation: {
          is: { deletedAt: null, status: { in: [...HOLDING_STATUSES] } },
        },
        // `to` is the start of the last night or hour; rows without dates are read from `day_hour`.
        OR: [
          { from: null },
          { to: null },
          {
            from: { lt: end },
            to: { gte: new Date(start.getTime() - DAY_MS) },
          },
        ],
      },
      select: {
        dayHour: true,
        reservation: {
          select: {
            id: true,
            uniqueId: true,
            userOrdinaryId: true,
            userOrdinary: {
              select: { username: true, companyName: true, phone: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    const tenantIds = rows.flatMap((row) =>
      row.reservation?.userOrdinaryId ? [row.reservation.userOrdinaryId] : [],
    );
    const ownerId = unit.property?.userId;
    const saved =
      ownerId && tenantIds.length
        ? await this.prisma.businessTenant.findMany({
            where: {
              userId: ownerId,
              userOrdinaryId: { in: tenantIds },
              deletedAt: null,
            },
            select: { userOrdinaryId: true, username: true, companyName: true },
            orderBy: { createdAt: 'asc' },
          })
        : [];
    const savedNames = new Map<string, string>();
    for (const row of saved) {
      const name = row.username ?? row.companyName;
      if (row.userOrdinaryId && name && !savedNames.has(row.userOrdinaryId)) {
        savedNames.set(row.userOrdinaryId, name);
      }
    }
    return rows.flatMap((row) => {
      const reservation = row.reservation;
      if (!reservation) {
        return [];
      }
      const guest = reservation.userOrdinary;
      const savedName = reservation.userOrdinaryId
        ? savedNames.get(reservation.userOrdinaryId)
        : undefined;
      return [
        {
          id: reservation.id,
          uniqueId: reservation.uniqueId,
          guest:
            guest?.username ??
            guest?.companyName ??
            savedName ??
            guest?.phone ??
            null,
          dayHour: row.dayHour,
        },
      ];
    });
  }
}
