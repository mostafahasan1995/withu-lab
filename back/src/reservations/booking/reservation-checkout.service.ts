import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Decimal from 'decimal.js';
import { customFailure } from '../../catalog/common/failures';
import { toMoneyString } from '../../common/money';
import { isUuid } from '../../common/validation/is-uuid';
import { EnvironmentVariables } from '../../config/env.validation';
import type { ReservationPayment } from '../../generated/prisma/client';
import { dbDateTime } from '../../infra/http/resource-format';
import { PrismaService } from '../../prisma/prisma.service';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../../payments/gateway/payment-gateway';

/** The payment a client opens to pay for a reservation. */
export const presentPayment = (payment: ReservationPayment) => ({
  id: payment.id,
  status: payment.status,
  amount: payment.amount.toFixed(2),
  currency: payment.currency,
  checkout_url: payment.checkoutUrl,
});

/** A payment as its tenant reads it on the result page (polled while it is `pending`). */
export const presentPaymentStatus = (payment: ReservationPayment) => ({
  id: payment.id,
  reservation_id: payment.reservationId,
  status: payment.status,
  amount: payment.amount.toFixed(2),
  currency: payment.currency,
  failure_reason: payment.failureReason,
  paid_at: dbDateTime(payment.paidAt),
  created_at: dbDateTime(payment.createdAt),
});

export const RETURN_URL_NOT_ALLOWED = 'The return url is not allowed.';

/**
 * The client's return URL with the ids the result page needs: `reservation_id` and `payment_id`
 * are set in its query (the client cannot know them before the booking exists).
 */
export function returnUrlWithIds(
  url: string,
  reservationId: string,
  paymentId: string,
): string {
  const target = new URL(url);
  target.searchParams.set('reservation_id', reservationId);
  target.searchParams.set('payment_id', paymentId);
  return target.toString();
}

/** `https://a.sa, https://b.sa/` -> the origins `https://a.sa` and `https://b.sa`. */
export function originsOf(setting: string | undefined): string[] {
  return (setting ?? '').split(',').flatMap((item) => {
    try {
      return item.trim() ? [new URL(item.trim()).origin] : [];
    } catch {
      return [];
    }
  });
}

/** Starts online payments of reservations through the payment gateway. */
@Injectable()
export class ReservationCheckout {
  private readonly logger = new Logger(ReservationCheckout.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  /**
   * A client's return URL must be on one of `PAYMENT_RETURN_ORIGINS` when that setting is given,
   * so a checkout never sends the payer to another site. Checked before anything is written.
   */
  checkReturnUrl(url: string | null | undefined): void {
    if (!url) return;
    const allowed = originsOf(
      this.config.get('PAYMENT_RETURN_ORIGINS', { infer: true }),
    );
    if (allowed.length && !allowed.includes(new URL(url).origin)) {
      throw customFailure('return_url', RETURN_URL_NOT_ALLOWED);
    }
  }

  /**
   * Opens a checkout for `amount`. The payment row is saved first, so a provider failure
   * leaves a failed payment on record and the reservation can be paid again. With a
   * `returnUrl`, the provider sends the payer back there (with the reservation and payment ids).
   */
  async start(
    reservationId: string,
    uniqueId: string | null,
    amount: Decimal,
    returnUrl?: string | null,
  ) {
    const payment = await this.prisma.reservationPayment.create({
      data: {
        reservationId,
        provider: this.gateway.name,
        amount: toMoneyString(amount),
      },
    });
    try {
      const checkout = await this.gateway.createCheckout({
        reference: payment.id,
        amount: toMoneyString(amount),
        currency: payment.currency,
        description: `Reservation ${uniqueId ?? reservationId}`,
        ...(returnUrl && {
          returnUrl: returnUrlWithIds(returnUrl, reservationId, payment.id),
        }),
      });
      return presentPayment(
        await this.prisma.reservationPayment.update({
          where: { id: payment.id },
          data: {
            providerPaymentId: checkout.providerPaymentId,
            checkoutUrl: checkout.checkoutUrl,
          },
        }),
      );
    } catch (error) {
      this.logger.error(`Checkout of payment ${payment.id} failed`, error);
      await this.prisma.reservationPayment.update({
        where: { id: payment.id },
        data: { status: 'failed', failureReason: 'checkout_failed' },
      });
      throw new BadGatewayException('reservations.gateway_unavailable');
    }
  }

  /** A payment of one of the tenant's reservations; null for any other (or an unknown id). */
  async paymentOf(tenantId: string, paymentId: string) {
    const payment = isUuid(paymentId)
      ? await this.prisma.reservationPayment.findFirst({
          where: {
            id: paymentId,
            reservation: { is: { userOrdinaryId: tenantId, deletedAt: null } },
          },
        })
      : null;
    return payment && presentPaymentStatus(payment);
  }
}
