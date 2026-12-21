import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module';
import { PricingModule } from '../pricing/pricing.module';
import { ZatcaModule } from '../zatca/zatca.module';
import { BankAccountsService } from './bank-accounts.service';
import { CreditorInvoicesService } from './creditor-invoices.service';
import {
  BankAccountsController,
  CreditorInvoicesController,
  ElectronicInvoicesController,
} from './e-invoices.controller';
import { ElectronicInvoicesService } from './electronic-invoices.service';
import { InvoiceLinesService } from './invoice-lines.service';
import { InvoiceRequestChecks } from './invoice-request-checks';

/** Sales e-invoices, credit notes and ERP bank accounts; invoices are booked and sent to ZATCA. */
@Module({
  imports: [AccountingModule, PricingModule, ZatcaModule],
  controllers: [
    ElectronicInvoicesController,
    BankAccountsController,
    CreditorInvoicesController,
  ],
  providers: [
    ElectronicInvoicesService,
    CreditorInvoicesService,
    BankAccountsService,
    InvoiceRequestChecks,
    InvoiceLinesService,
  ],
})
export class EInvoicesModule {}
