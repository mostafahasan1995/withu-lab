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
  ],
  providers: [
    AccountStatementsService,
    PaymentMethodsService,
    PayoutMethodsService,
    PaymentsDueService,
  ],
  exports: [AccountStatementsService, PaymentMethodsService],
})
export class FinanceModule {}
