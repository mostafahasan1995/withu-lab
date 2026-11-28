import { Injectable } from '@nestjs/common';
import type { NewNotification } from '../../notifications/notifications.service';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PromotionUsageService } from '../../pricing/promotions/promotion-usage.service';
import type { PaymentLineDto } from '../booking/add-reservation.dto';
import {
  aboutReservation,
  CANCELLED_RESERVATION,
  type Outbox,
} from '../common/reservation-messages';
import { ReservationInvoicing } from '../invoicing/reservation-invoicing.service';

type Db = Prisma.TransactionClient;

export interface CancelOptions {
  /** Tells this person instead of the tenant (set when the tenant cancels). */
  notify?: Pick<NewNotification, 'actor' | 'userId'>;
  /** What is paid back, for the credit note. */
  payments?: PaymentLineDto[];
}

interface QuoteLine {
  offer?: { id: string } | null;
}

/** Cancels reservations: frees the units, gives promotions back, tells people, returns invoices (old `CancelReservation`). */
@Injectable()
export class CancelReservationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly promotions: PromotionUsageService,
    private readonly invoicing: ReservationInvoicing,
  ) {}

  /**
   * Cancels the given reservations that are not cancelled yet; returns their ids.
   * Notifications are added to `outbox` for the caller to send after the commit.
   */
  async cancel(
    tx: Db,
    ids: string[],
    outbox: Outbox,
    options: CancelOptions = {},
  ): Promise<string[]> {
    const reservations = await tx.reservation.findMany({
      where: { id: { in: ids }, status: { not: 'cancel' } },
      orderBy: { createdAt: 'asc' },
    });
    if (!reservations.length) {
      return [];
    }
    const cancelled = reservations.map((reservation) => reservation.id);
    await tx.reservation.updateMany({
      where: { id: { in: cancelled } },
      data: { status: 'cancel' },
    });
    for (const reservation of reservations) {
      await this.promotions.release(await this.usedBy(tx, reservation), tx);
    }
    await tx.reservedUnit.deleteMany({
      where: { reservationId: { in: cancelled } },
    });
    for (const reservation of reservations) {
      const to = options.notify ?? this.tenantOf(reservation);
      if (to) {
        outbox.push(
          aboutReservation(reservation.id, to, {
            title: CANCELLED_RESERVATION.title,
            body: options.notify
              ? CANCELLED_RESERVATION.body(reservation.uniqueId)
              : CANCELLED_RESERVATION.bodyOfService(reservation.uniqueId),
          }),
        );
      }
    }
    // The old code returned the invoices of the first reservation only.
    const first = reservations[0];
    const returned = await this.invoicing.returnInvoices(
      tx,
      first,
      options.payments ?? [],
    );
    if (returned && first.userId) {
      outbox.push(
        aboutReservation(
          first.id,
          { actor: 'business', userId: first.userId },
          {
            title: CANCELLED_RESERVATION.title,
            body: CANCELLED_RESERVATION.bodyOfService(first.uniqueId),
          },
        ),
      );
    }
    return cancelled;
  }

  /**
   * A reservation was confirmed: cancels the waiting requests that overlap its units and period
   * (old `ReservationCancellation`, which looked at the first unit only).
   */
  async cancelCompetitors(
    tx: Db,
    reservationId: string,
    outbox: Outbox,
  ): Promise<string[]> {
    const own = await tx.reservedUnit.findMany({ where: { reservationId } });
    const rivals = await tx.reservedUnit.findMany({
      where: {
        reservationId: { not: reservationId },
        OR: own.map((unit) => ({
          unitId: unit.unitId,
          from: { lte: unit.to ?? undefined },
          to: { gte: unit.from ?? undefined },
        })),
        reservation: {
          is: { status: { in: ['pending', 'payment_pending'] } },
        },
      },
      select: { reservationId: true },
    });
    const ids = [
      ...new Set(
        rivals.flatMap((r) => (r.reservationId ? [r.reservationId] : [])),
      ),
    ];
    return own.length ? this.cancel(tx, ids, outbox) : [];
  }

  private tenantOf(reservation: {
    userOrdinaryId: string | null;
  }): Pick<NewNotification, 'actor' | 'userId'> | null {
    return reservation.userOrdinaryId
      ? { actor: 'ordinary', userId: reservation.userOrdinaryId }
      : null;
  }

  /** Offers and coupon the booking took (from its saved quote). */
  private async usedBy(
    tx: Db,
    reservation: {
      userId: string | null;
      priceCalculationDetails: Prisma.JsonValue;
    },
  ) {
    const details = (reservation.priceCalculationDetails ?? {}) as {
      details_unit_prices?: QuoteLine[];
      code_coupon?: string | null;
    };
    const offerIds = (details.details_unit_prices ?? []).flatMap((line) =>
      line.offer ? [line.offer.id] : [],
    );
    const coupon =
      details.code_coupon && reservation.userId
        ? await tx.coupon.findFirst({
            where: { code: details.code_coupon, userId: reservation.userId },
            select: { id: true },
          })
        : null;
    return { offerIds, couponId: coupon?.id ?? null };
  }
}
