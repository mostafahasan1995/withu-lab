import { Injectable, UnauthorizedException } from '@nestjs/common';
import Decimal from 'decimal.js';
import { customFailure } from '../../catalog/common/failures';
import { money, sum } from '../../common/money';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import type { ValidationIssue } from '../../common/validation/validation-failed.exception';
import { Prisma } from '../../generated/prisma/client';
import type { Reservation } from '../../generated/prisma/client';
import { NotificationsService } from '../../notifications/notifications.service';
import { PriceCalculator } from '../../pricing/calculator/price-calculator.service';
import { PriceDataLoader } from '../../pricing/calculator/price-data.loader';
import {
  PromotionUnavailableError,
  PromotionUsageService,
} from '../../pricing/promotions/promotion-usage.service';
import {
  ownerOf,
  PriceSnapshotService,
} from '../../pricing/snapshot/price-snapshot.service';
import { PrismaService } from '../../prisma/prisma.service';
import { paymentDueFrom } from '../common/payment-deadline';
import {
  aboutReservation,
  NEW_RESERVATION,
  type Outbox,
} from '../common/reservation-messages';
import { ReservationInvoicing } from '../invoicing/reservation-invoicing.service';
import type { AddReservationDto } from './add-reservation.dto';
import { onlineAmount, planBooking, type BookingPlan } from './booking-plan';
import {
  BookingRequestChecks,
  PRICE_INVALID,
  UNITS_TAKEN,
  type BookedUnit,
  type BookingCaller,
} from './booking-request-checks';
import { reservationData } from './reservation-data';
import { ReservationCheckout } from './reservation-checkout.service';

type Db = Prisma.TransactionClient;
type UnitDb = Pick<Db, 'unit'>;

export interface BookingResult {
  reservation: Reservation;
  /** The online payment to open, when the booking has one to make. */
  payment: Awaited<ReturnType<ReservationCheckout['start']>> | null;
}

/**
 * Books units. The availability check and the insert run in one transaction under a
 * row lock on the units, so two bookings of the same unit can never both succeed.
 */
@Injectable()
export class BookingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly snapshots: PriceSnapshotService,
    private readonly calculator: PriceCalculator,
    private readonly promotions: PromotionUsageService,
    private readonly checks: BookingRequestChecks,
    private readonly invoicing: ReservationInvoicing,
    private readonly checkout: ReservationCheckout,
    private readonly notifications: NotificationsService,
    private readonly loader: PriceDataLoader,
  ) {}

  async book(
    caller: BookingCaller,
    dto: AddReservationDto,
  ): Promise<BookingResult> {
    const owner = ownerOf(caller.actor, caller.id);
    if (!owner) {
      throw new UnauthorizedException();
    }
    const details = await this.snapshots.consume(
      dto.reservationPrice_id,
      owner,
    );
    const plan = planBooking(details);
    if (!plan) {
      throw customFailure('reservationPrice_id', PRICE_INVALID);
    }
    const units = await this.unitsOf(this.prisma, plan.unitIds);
    await this.guardQuote(caller, plan, units);
    await this.checks.check(caller, dto, plan, units);
    this.checkout.checkReturnUrl(dto.return_url);

    const outbox: Outbox = [];
    const reservation = await this.prisma.$transaction(
      (tx) => this.create(tx, caller, dto, plan, outbox),
      { timeout: 30_000 },
    );
    await Promise.all(
      outbox.map((message) => this.notifications.notify(message)),
    );

    const amount = this.paymentDue(caller, dto, plan);
    const payment = amount.gt(0)
      ? await this.checkout.start(
          reservation.id,
          reservation.uniqueId,
          amount,
          dto.return_url,
        )
      : null;
    return { reservation, payment };
  }

  /** Locks the units, checks them again, then writes everything of the booking. */
  private async create(
    tx: Db,
    caller: BookingCaller,
    dto: AddReservationDto,
    plan: BookingPlan,
    outbox: Outbox,
  ): Promise<Reservation> {
    const ids = [...plan.unitIds].sort();
    await tx.$queryRaw`SELECT id FROM units WHERE id = ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE`;
    await this.ensureStillFree(tx, plan);

    const units = await this.unitsOf(tx, plan.unitIds);
    const lessorId =
      caller.actor === 'business' ? caller.id : units[0].lessorId;
    if (!lessorId || !units[0].propertyId) {
      throw customFailure('reservationPrice_id', PRICE_INVALID);
    }
    const business = caller.actor === 'business';
    const received = business
      ? sum((dto.payment_method ?? []).map((line) => line.amount ?? 0))
      : money(0);
    const status = this.statusOf(business, units[0], plan, dto);
    const reservation = await tx.reservation.create({
      data: {
        ...reservationData({
          plan,
          lessorId,
          propertyId: units[0].propertyId,
          tenantId: business ? (dto.user_ordinary_id ?? null) : caller.id,
          status,
          received,
          escorts: dto.escorts,
          escortsChild: dto.escorts_child,
          contract: dto.contract ?? null,
          keepLessorDiscount: business,
        }),
        // An instant booking waits for its payment from now on (../common/payment-deadline.ts).
        ...(status === 'payment_pending' && {
          paymentDueAt: paymentDueFrom(new Date()),
        }),
      },
    });
    await this.reserveUnits(tx, reservation.id, plan);
    await this.takePromotions(tx, plan, lessorId);
    await this.markChats(tx, plan);
    if (dto.note) {
      await tx.reservationNote.create({
        data: { reservationId: reservation.id, note: dto.note },
      });
    }
    if (plan.source === 'with_u') {
      await this.addToCustomers(tx, reservation);
    } else {
      // A reception booking is invoiced and paid at once; a WithU booking after its payment.
      const lines = dto.payment_method ?? [];
      await this.invoicing.createInvoice(tx, reservation, lines);
      await this.invoicing.createReceipts(tx, reservation, lines);
    }
    outbox.push(
      aboutReservation(
        reservation.id,
        { actor: 'business', userId: lessorId },
        {
          title: NEW_RESERVATION.title,
          body: NEW_RESERVATION.body(reservation.uniqueId),
        },
      ),
    );
    return tx.reservation.findUniqueOrThrow({ where: { id: reservation.id } });
  }

  private statusOf(
    business: boolean,
    first: BookedUnit,
    plan: BookingPlan,
    dto: AddReservationDto,
  ): 'accept' | 'pending' | 'payment_pending' {
    if (business) return 'accept';
    if (first.reservationType === 'request') return 'pending';
    // An auto unit is held while its payment is made.
    return onlineAmount(plan, dto.received_amount_tenant).gt(0)
      ? 'payment_pending'
      : 'accept';
  }

  /** What the tenant pays online now (nothing for the lessor's own bookings and for requests). */
  private paymentDue(
    caller: BookingCaller,
    dto: AddReservationDto,
    plan: BookingPlan,
  ): Decimal {
    return caller.actor === 'ordinary'
      ? onlineAmount(plan, dto.received_amount_tenant)
      : money(0);
  }

  /** Units, offers, deals and the coupon of the quote must still be usable. */
  private async ensureStillFree(tx: Db, plan: BookingPlan): Promise<void> {
    const check = await this.calculator.recheck(plan.details, new Date(), tx);
    const issues: ValidationIssue[] = [
      ...(check.unavailableUnitIds.length
        ? customFailure('unit_ids', UNITS_TAKEN).issues
        : []),
      ...(check.unavailableOfferIds.length
        ? customFailure(
            'offer_ids',
            'The selected offer(s) are no longer available.',
          ).issues
        : []),
      ...(check.unavailableDealIds.length
        ? customFailure(
            'deal_ids',
            'The selected deal(s) are no longer available.',
          ).issues
        : []),
      ...(check.couponValid
        ? []
        : customFailure(
            'code_coupon',
            'The selected coupon is no longer available.',
          ).issues),
    ];
    if (issues.length) {
      throw new ValidationFailedException(issues);
    }
  }

  private async takePromotions(
    tx: Db,
    plan: BookingPlan,
    lessorId: string,
  ): Promise<void> {
    const coupon = plan.couponCode
      ? await tx.coupon.findFirst({
          where: { code: plan.couponCode, userId: lessorId },
          select: { id: true },
        })
      : null;
    try {
      await this.promotions.reserve(
        {
          offerIds: plan.offerIds,
          couponId: coupon?.id ?? null,
          dealIds: plan.dealIds,
        },
        tx,
      );
    } catch (error) {
      if (!(error instanceof PromotionUnavailableError)) throw error;
      throw customFailure(
        error.kind === 'offer' ? 'offer_ids' : 'code_coupon',
        error.kind === 'offer'
          ? 'The selected offer(s) are no longer available.'
          : 'The selected coupon is no longer available.',
      );
    }
  }

  private async reserveUnits(
    tx: Db,
    reservationId: string,
    plan: BookingPlan,
  ): Promise<void> {
    await tx.reservedUnit.createMany({
      data: plan.unitIds.map((unitId) => ({
        reservationId,
        unitId,
        from: plan.window.from,
        to: plan.window.lastSlot,
        dayHour: plan.window.dayHour as unknown as Prisma.InputJsonValue,
      })),
    });
  }

  /** Chats that quoted these dates now show the unit as reserved. */
  private async markChats(tx: Db, plan: BookingPlan): Promise<void> {
    await tx.unitsChat.updateMany({
      where: {
        unitId: { in: plan.unitIds },
        from: { lte: plan.window.lastSlot },
        to: { gte: plan.window.from },
      },
      data: { status: 'reserved' },
    });
  }

  /** A WithU tenant joins the lessor's customer list (once per lessor). */
  private async addToCustomers(
    tx: Db,
    reservation: Reservation,
  ): Promise<void> {
    const { userId, userOrdinaryId } = reservation;
    if (!userId || !userOrdinaryId) return;
    const listed = await tx.businessTenant.count({
      where: { userId, userOrdinaryId, deletedAt: null },
    });
    const tenant = listed
      ? null
      : await tx.userOrdinary.findUnique({ where: { id: userOrdinaryId } });
    if (!tenant) return;
    await tx.businessTenant.create({
      data: {
        userId,
        userOrdinaryId,
        username: tenant.username,
        companyName: tenant.companyName,
        identityResidence: tenant.identityResidence,
        identityType: tenant.identityType,
        nationality: tenant.nationality,
        phone: tenant.phone,
        city: tenant.city,
        dateOfBirth: tenant.dateOfBirth,
        type: tenant.type,
        country: tenant.country,
        taxNumber: tenant.taxNumber,
        fullAddress: tenant.fullAddress,
        nationalAddressStreet: tenant.nationalAddressStreet,
        nationalAddressNeighborhood: tenant.nationalAddressNeighborhood,
        nationalAddressCountry: tenant.nationalAddressCountry,
        nationalAddressPostalCode: tenant.nationalAddressPostalCode,
        nationalAddressSubNumber: tenant.nationalAddressSubNumber,
        nationalAddressBuildingNum: tenant.nationalAddressBuildingNum,
      },
    });
  }

  private async unitsOf(db: UnitDb, ids: string[]): Promise<BookedUnit[]> {
    const rows = await db.unit.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: {
        id: true,
        reservationType: true,
        propertyId: true,
        property: { select: { userId: true } },
      },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.flatMap((id) => {
      const row = byId.get(id);
      return row
        ? [
            {
              id,
              reservationType: row.reservationType,
              propertyId: row.propertyId,
              lessorId: row.property?.userId ?? null,
            },
          ]
        : [];
    });
  }

  /**
   * A tenant books WithU units at the quoted price only: no reception source and no lessor discount
   * (a quote for a tenant never has one), and the insurance of the lessor's terms.
   */
  private async guardQuote(
    caller: BookingCaller,
    plan: BookingPlan,
    units: BookedUnit[],
  ): Promise<void> {
    if (caller.actor !== 'ordinary') {
      return;
    }
    const insurance = units[0]?.lessorId
      ? money(
          await this.loader.insuranceOf(units[0].lessorId, plan.unitIds.length),
        )
      : money(0);
    const quoted = money(plan.details.insurance as number);
    if (
      plan.source !== 'with_u' ||
      plan.lessorDiscount ||
      !quoted.eq(insurance.toDecimalPlaces(2, Decimal.ROUND_FLOOR))
    ) {
      throw customFailure('reservationPrice_id', PRICE_INVALID);
    }
  }
}
