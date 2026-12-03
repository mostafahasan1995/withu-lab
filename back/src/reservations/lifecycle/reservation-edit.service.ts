import { Injectable } from '@nestjs/common';
import type Decimal from 'decimal.js';
import { customFailure } from '../../catalog/common/failures';
import { money } from '../../common/money';
import { isUuid } from '../../common/validation/is-uuid';
import type { Prisma, Reservation } from '../../generated/prisma/client';
import { dbDateTime } from '../../infra/http/resource-format';
import { PriceCalculator } from '../../pricing/calculator/price-calculator.service';
import { PriceDataLoader } from '../../pricing/calculator/price-data.loader';
import type { ReservationPriceDto } from '../../pricing/calculator/reservation-price.dto';
import type { Discount } from '../../pricing/engine/price-engine';
import { PrismaService } from '../../prisma/prisma.service';
import { planBooking, type BookingPlan } from '../booking/booking-plan';
import { PRICE_INVALID, UNITS_TAKEN } from '../booking/booking-request-checks';
import { reservationData } from '../booking/reservation-data';
import { ReservationInvoicing } from '../invoicing/reservation-invoicing.service';
import type { UpdateReservationDto } from './lifecycle.dto';

type Db = Prisma.TransactionClient;

export const EDIT_CANCELLED = 'A cancelled reservation cannot be edited.';
export const EDIT_ENDED = 'The reservation has ended and cannot be edited.';
export const EDIT_WITH_U_DATES =
  'The dates of a WithU booking cannot be changed: it was paid online at its price.';
export const EDIT_BELOW_RECEIVED =
  'The new price is less than the amount already received. Cancel the booking with a refund instead.';
export const EDIT_COUPON_GONE = 'The coupon of this booking no longer exists.';

interface QuotedUnit {
  unit_id: string;
  services?: { name: string; required: number | boolean }[];
}

/**
 * The lessor edits one of their bookings (business `update/:id`): the note, and the dates of a
 * reception booking. New dates are priced again by the price engine with the booking's own
 * choices (units, extra services, discount, VAT, insurance, coupon), checked for free units under
 * a lock like a new booking, and the booking's invoice and its journal entry are updated. What
 * was received stays received; the remaining amount follows the new price.
 */
@Injectable()
export class ReservationEdit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly calculator: PriceCalculator,
    private readonly loader: PriceDataLoader,
    private readonly invoicing: ReservationInvoicing,
  ) {}

  /** True when saved; null when the booking is not the lessor's (or unknown). */
  async update(
    lessorId: string,
    id: string,
    dto: UpdateReservationDto,
    now = new Date(),
  ): Promise<true | null> {
    const found = isUuid(id)
      ? await this.prisma.reservation.findFirst({
          where: { id, userId: lessorId, deletedAt: null },
        })
      : null;
    if (!found) {
      return null;
    }
    this.requireEditable(found, now);
    const newDates = dto.from !== undefined || dto.to !== undefined;
    let details: Record<string, unknown> | null = null;
    if (newDates) {
      if (found.reservationSource !== 'reception') {
        throw customFailure('from', EDIT_WITH_U_DATES);
      }
      details = await this.repriced(found, lessorId, dto, now);
    }
    await this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM reservations WHERE id = ${found.id}::uuid FOR UPDATE`;
        const current = await tx.reservation.findUniqueOrThrow({
          where: { id: found.id },
        });
        this.requireEditable(current, now);
        if (details) {
          await this.moveDates(tx, current, details, now);
        }
        if (dto.note !== undefined) {
          await this.saveNote(tx, current.id, dto.note);
        }
      },
      { timeout: 30_000 },
    );
    return true;
  }

  /** Not cancelled and not over (its check-out is still ahead). */
  private requireEditable(reservation: Reservation, now: Date): void {
    if (reservation.status === 'cancel') {
      throw customFailure('id', EDIT_CANCELLED);
    }
    if (!reservation.to || reservation.to.getTime() <= now.getTime()) {
      throw customFailure('id', EDIT_ENDED);
    }
  }

  /** The quote of the booking's own choices for the new dates (no snapshot is kept). */
  private async repriced(
    reservation: Reservation,
    lessorId: string,
    dto: UpdateReservationDto,
    now: Date,
  ): Promise<Record<string, unknown>> {
    const old = (reservation.priceCalculationDetails ?? {}) as Record<
      string,
      unknown
    >;
    const day = reservation.rentType === 'day';
    const current = (date: Date | null) => {
      const text = dbDateTime(date) ?? '';
      return day ? text.slice(0, 10) : text;
    };
    const lines = (old.details_unit_prices ?? []) as QuotedUnit[];
    const unitIds = lines.map((line) => line.unit_id);
    const extras = new Set(
      lines.flatMap((line) =>
        (line.services ?? []).flatMap((s) => (s.required ? [] : [s.name])),
      ),
    );
    const services = extras.size
      ? await this.prisma.unitServicePivot.findMany({
          where: { unitId: { in: unitIds } },
          include: { service: true },
        })
      : [];
    const discount = old.lessor_discount_details as Discount | null;
    const code = typeof old.code_coupon === 'string' ? old.code_coupon : null;
    const coupon = code ? await this.loader.couponByCode(code, lessorId) : null;
    if (code && !coupon) {
      throw customFailure('code_coupon', EDIT_COUPON_GONE);
    }
    const request: ReservationPriceDto = {
      reservation_source: 'reception',
      status: day ? 'day' : 'hour',
      unit_ids: unitIds,
      additional_services: [
        ...new Set(
          services.flatMap(({ service }) =>
            service && !service.required && extras.has(service.name ?? '')
              ? [service.id]
              : [],
          ),
        ),
      ],
      from: dto.from ?? current(reservation.from),
      to: dto.to ?? current(reservation.to),
      code_coupon: code,
      rent_discount_type: discount?.type ?? null,
      rent_discount_value: discount ? Number(discount.value) : null,
      tax_rate: Number(old.state_tax ?? 0) > 0,
      insurance: Number(old.insurance ?? 0),
    };
    return this.calculator.priceOf(request, now, coupon);
  }

  /** New period and prices under a lock on the units; then the invoice follows. */
  private async moveDates(
    tx: Db,
    reservation: Reservation,
    details: Record<string, unknown>,
    now: Date,
  ): Promise<void> {
    const plan = planBooking(details);
    if (!plan || !reservation.userId || !reservation.propertyId) {
      throw customFailure('from', PRICE_INVALID);
    }
    const received = money(reservation.receivedAmount);
    if (plan.finalPrice.lt(received)) {
      throw customFailure('to', EDIT_BELOW_RECEIVED);
    }
    const ids = [...plan.unitIds].sort();
    await tx.$queryRaw`SELECT id FROM units WHERE id = ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE`;
    // The booking's own nights do not count against it.
    await tx.reservedUnit.deleteMany({
      where: { reservationId: reservation.id },
    });
    const check = await this.calculator.recheck(details, now, tx);
    if (check.unavailableUnitIds.length) {
      throw customFailure('unit_ids', UNITS_TAKEN);
    }
    await tx.reservedUnit.createMany({
      data: plan.unitIds.map((unitId) => ({
        reservationId: reservation.id,
        unitId,
        from: plan.window.from,
        to: plan.window.lastSlot,
        dayHour: plan.window.dayHour as unknown as Prisma.InputJsonValue,
      })),
    });
    const updated = await tx.reservation.update({
      where: { id: reservation.id },
      data: this.pricedFields(plan, reservation, received),
    });
    await this.invoicing.updateInvoice(tx, updated);
  }

  /** The period and money columns of the new quote (the rest of the booking stays). */
  private pricedFields(
    plan: BookingPlan,
    reservation: Reservation,
    received: Decimal,
  ): Prisma.ReservationUncheckedUpdateInput {
    const data = reservationData({
      plan,
      lessorId: reservation.userId ?? '',
      propertyId: reservation.propertyId ?? '',
      tenantId: reservation.userOrdinaryId,
      status: 'accept',
      received,
      escorts: reservation.escorts,
      escortsChild: reservation.escortsChild,
      contract: reservation.contract,
      keepLessorDiscount: true,
    });
    const {
      propertyId: _property,
      userId: _lessor,
      userOrdinaryId: _tenant,
      reservationSource: _source,
      status: _status,
      escorts: _escorts,
      escortsChild: _children,
      contract: _contract,
      ...priced
    } = data;
    return priced;
  }

  /** One note per booking from this screen: the first one is replaced, empty text removes it. */
  private async saveNote(
    tx: Db,
    reservationId: string,
    note: string | null,
  ): Promise<void> {
    const text = (note ?? '').trim();
    const first = await tx.reservationNote.findFirst({
      where: { reservationId },
      orderBy: { createdAt: 'asc' },
    });
    if (!text) {
      if (first) await tx.reservationNote.delete({ where: { id: first.id } });
    } else if (first) {
      await tx.reservationNote.update({
        where: { id: first.id },
        data: { note: text },
      });
    } else {
      await tx.reservationNote.create({ data: { reservationId, note: text } });
    }
  }
}
