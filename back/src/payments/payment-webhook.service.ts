import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { money } from '../common/money';
import type { Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import type { Outbox } from '../reservations/common/reservation-messages';
import { ReservationSettlement } from '../reservations/booking/reservation-settlement.service';
import {
  InvalidWebhookSignatureError,
  MalformedWebhookError,
  PAYMENT_GATEWAY,
  type PaymentEvent,
  type PaymentGateway,
  type WebhookRequest,
} from './gateway/payment-gateway';

/** Applies the notifications of the payment provider to reservation payments. */
@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
    private readonly settlement: ReservationSettlement,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Verifies the provider's signature, then records the outcome of the payment. A paid
   * payment confirms its reservation in the same transaction. Repeated events change nothing.
   */
  async handle(request: WebhookRequest): Promise<true> {
    const event = this.parse(request);
    const outbox: Outbox = [];
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM reservation_payments
        WHERE provider = ${this.gateway.name} AND provider_payment_id = ${event.providerPaymentId} FOR UPDATE`;
      const payment = await tx.reservationPayment.findUnique({
        where: {
          provider_providerPaymentId: {
            provider: this.gateway.name,
            providerPaymentId: event.providerPaymentId,
          },
        },
      });
      if (!payment) {
        throw new NotFoundException('reservations.unknown_payment');
      }
      if (payment.status !== 'pending') {
        return;
      }
      await this.apply(tx, payment, event, outbox);
    });
    await Promise.all(
      outbox.map((message) => this.notifications.notify(message)),
    );
    return true;
  }

  private async apply(
    tx: Prisma.TransactionClient,
    payment: Prisma.ReservationPaymentGetPayload<object>,
    event: PaymentEvent,
    outbox: Outbox,
  ): Promise<void> {
    const mismatch =
      event.outcome === 'paid' &&
      event.amount !== undefined &&
      !money(event.amount).eq(payment.amount);
    if (mismatch) {
      this.logger.error(
        `Payment ${payment.id}: provider reports ${event.amount}, expected ${payment.amount.toString()}`,
      );
    }
    const outcome = mismatch ? 'failed' : event.outcome;
    const updated = await tx.reservationPayment.update({
      where: { id: payment.id },
      data: {
        status: outcome,
        failureReason: mismatch
          ? 'amount_mismatch'
          : (event.failureReason ?? null),
        providerPayload: event.payload as Prisma.InputJsonObject,
        paidAt: outcome === 'paid' ? new Date() : null,
      },
    });
    if (outcome === 'paid') {
      await this.settlement.onPaid(tx, updated, outbox);
    }
  }

  private parse(request: WebhookRequest): PaymentEvent {
    try {
      return this.gateway.parseWebhook(request);
    } catch (error) {
      if (error instanceof InvalidWebhookSignatureError) {
        throw new UnauthorizedException('reservations.invalid_signature');
      }
      if (error instanceof MalformedWebhookError) {
        throw new BadRequestException('reservations.unknown_payment');
      }
      throw error;
    }
  }
}
