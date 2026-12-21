import { Module } from '@nestjs/common';
import { AccountStatementsService } from './account-statements/account-statements.service';
import {
  AdminAccountStatementsController,
  BusinessAccountStatementsController,
} from './account-statements/account-statements.controllers';
import {
  AdminPaymentMethodsController,
  BusinessPaymentMethodsController,
} from './payment-methods/payment-methods.controllers';
import { PaymentMethodsService } from './payment-methods/payment-methods.service';
import {
  AdminPaymentsController,
  BusinessPaymentsController,
} from './payments-due/payments-due.controllers';
import { PaymentsDueService } from './payments-due/payments-due.service';
import { PayoutMethodsController } from './payout-methods/payout-methods.controller';
import { PayoutMethodsService } from './payout-methods/payout-methods.service';
import { CustomerPaymentsController } from './customer-payments/customer-payments.controller';
import { CustomerPaymentsService } from './customer-payments/customer-payments.service';

/** Lessor account statements, payouts, payment methods and payout (receiving) methods. */
@Module({
  controllers: [
    BusinessAccountStatementsController,
    AdminAccountStatementsController,
    BusinessPaymentMethodsController,
    AdminPaymentMethodsController,
    PayoutMethodsController,
    BusinessPaymentsController,
    AdminPaymentsController,
    CustomerPaymentsController,
  ],
  providers: [
    AccountStatementsService,
    PaymentMethodsService,
    PayoutMethodsService,
    PaymentsDueService,
    CustomerPaymentsService,
  ],
  exports: [AccountStatementsService, PaymentMethodsService],
})
export class FinanceModule {}
