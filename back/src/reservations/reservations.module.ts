import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module';
import { CatalogModule } from '../catalog/catalog.module';
import { FinanceModule } from '../finance/finance.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentGatewayModule } from '../payments/gateway/payment-gateway.module';
import { PricingModule } from '../pricing/pricing.module';
import { AdminReservationsController } from './admin-reservations.controller';
import { BookingRequestChecks } from './booking/booking-request-checks';
import { BookingService } from './booking/booking.service';
import { ReservationCheckout } from './booking/reservation-checkout.service';
import { ReservationSettlement } from './booking/reservation-settlement.service';
import { BusinessReservationsController } from './business-reservations.controller';
import { ContractController } from './contracts/contract.controller';
import { ContractService } from './contracts/contract.service';
import { CustomerController } from './customers/customer.controller';
import { CustomerService } from './customers/customer.service';
import { ReservationInvoicing } from './invoicing/reservation-invoicing.service';
import { CancelReservationService } from './lifecycle/cancel-reservation.service';
import { ReservationActions } from './lifecycle/reservation-actions.service';
import { ReservationEdit } from './lifecycle/reservation-edit.service';
import { ReservationScheduler } from './lifecycle/reservation-scheduler';
import { OrdinaryReservationsController } from './ordinary-reservations.controller';
import { ReservationQueries } from './queries/reservation-queries.service';
import { TimeFrameService } from './queries/time-frame.service';
import { ReservationRoutes } from './reservation-routes.service';
import {
  BusinessTermsController,
  PublicTermsController,
} from './terms/terms.controllers';
import { TermsService } from './terms/terms.service';

/**
 * Terms, contracts, the customer list and the reservations of lessors, tenants and the admin:
 * booking (with a row lock), cancellation, online payment and the 12-hour clean-up job.
 */
@Module({
  imports: [
    AccountingModule,
    CatalogModule,
    FinanceModule,
    NotificationsModule,
    PaymentGatewayModule,
    PricingModule,
  ],
  controllers: [
    PublicTermsController,
    BusinessTermsController,
    ContractController,
    CustomerController,
    BusinessReservationsController,
    OrdinaryReservationsController,
    AdminReservationsController,
  ],
  providers: [
    TermsService,
    ContractService,
    CustomerService,
    ReservationQueries,
    TimeFrameService,
    ReservationRoutes,
    BookingRequestChecks,
    BookingService,
    ReservationCheckout,
    ReservationInvoicing,
    CancelReservationService,
    ReservationSettlement,
    ReservationActions,
    ReservationEdit,
    ReservationScheduler,
  ],
  exports: [ReservationSettlement],
})
export class ReservationsModule {}
