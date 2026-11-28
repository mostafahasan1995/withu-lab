import { Module } from '@nestjs/common';
import { FakePaymentGateway } from './fake-payment-gateway';
import { PAYMENT_GATEWAY } from './payment-gateway';

/** Binds the payment provider. Replace `FakePaymentGateway` here when a provider is chosen. */
@Module({
  providers: [{ provide: PAYMENT_GATEWAY, useClass: FakePaymentGateway }],
  exports: [PAYMENT_GATEWAY],
})
export class PaymentGatewayModule {}
