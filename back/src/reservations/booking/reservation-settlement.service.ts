import { Injectable, Logger } from '@nestjs/common';
import { money } from '../../common/money';
import { AccountStatementsService } from '../../finance/account-statements/account-statements.service';
import type { Prisma, ReservationPayment } from '../../generated/prisma/client';
import type { Outbox } from '../common/reservation-messages';
import { ReservationInvoicing } from '../invoicing/reservation-invoicing.service';
import { CancelReservationService } from '../lifecycle/cancel-reservation.service';

type Db = Prisma.TransactionClient;

/** What the money of a payment did to its reservation. */
export type Settlement = 'confirmed' | 'ignored';

/**
 * Confirms a reservation when its online payment is paid (old `CompleteReservation`): the
 * received amount is recorded, competing requests are cancelled, and the invoices and the
 * lessor statement are written.
 */
@Injectable()
export class ReservationSettlement {
  private readonly logger = new Logger(ReservationSettlement.name);

  constructor(
    private readonly invoicing: ReservationInvoicing,
    private readonly cancellation: CancelReservationService,
    private readonly statements: AccountStatementsService,
  ) {}

  /** Runs inside the webhook transaction; the reservation row is locked until it commits. */
  async onPaid(
    tx: Db,
    payment: ReservationPayment,
    outbox: Outbox,
  ): Promise<Settlement> {
    await tx.$queryRaw`SELECT id FROM reservations WHERE id = ${payment.reservationId}::uuid FOR UPDATE`;
    const reservation = await tx.reservation.findUniqueOrThrow({
      where: { id: payment.reservationId },
    });
    if (reservation.status !== 'payment_pending') {
      // Cancelled (or already confirmed) before the money arrived: the payment is kept and needs a refund.
      this.logger.warn(
        `Payment ${payment.id} arrived for reservation ${reservation.id} in status ${reservation.status}`,
      );
      return 'ignored';
    }
    const received = money(reservation.receivedAmount).plus(payment.amount);
    const remaining = money(reservation.finalPrice).minus(received);
    const confirmed = await tx.reservation.update({
      where: { id: reservation.id },
      data: {
        status: 'accept',
        receivedAmount: received.toFixed(2),
        remainingAmount: remaining.isNegative() ? '0' : remaining.toFixed(2),
      },
    });
    await this.cancellation.cancelCompetitors(tx, reservation.id, outbox);
    await this.invoicing.createInvoice(tx, confirmed);
    await this.statements.recordPayment(reservation.id, tx);
    return 'confirmed';
  }
}
