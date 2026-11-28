import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { PaymentGatewayModule } from './gateway/payment-gateway.module';
import { PaymentWebhookService } from './payment-webhook.service';
import { PaymentsWebhookController } from './payments-webhook.controller';

/** The payment provider webhook; checkouts are opened by the reservations module. */
@Module({
  imports: [PaymentGatewayModule, ReservationsModule, NotificationsModule],
  controllers: [PaymentsWebhookController],
  providers: [PaymentWebhookService],
})
export class PaymentsModule {}
