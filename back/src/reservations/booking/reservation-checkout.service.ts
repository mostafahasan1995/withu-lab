import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import type Decimal from 'decimal.js';
import { toMoneyString } from '../../common/money';
import type { ReservationPayment } from '../../generated/prisma/client';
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

/** Starts online payments of reservations through the payment gateway. */
@Injectable()
export class ReservationCheckout {
  private readonly logger = new Logger(ReservationCheckout.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  /**
   * Opens a checkout for `amount`. The payment row is saved first, so a provider failure
   * leaves a failed payment on record and the reservation can be paid again.
   */
  async start(reservationId: string, uniqueId: string | null, amount: Decimal) {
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
}
