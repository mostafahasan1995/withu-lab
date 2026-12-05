import { Module } from '@nestjs/common';
import { FinancialBondsController } from './bonds/financial-bonds.controller';
import { FinancialBondsService } from './bonds/financial-bonds.service';
import { AccountLookup } from './common/account-lookup';
import { AccountTreeController } from './coa/account-tree.controller';
import { AccountTreeExcelService } from './coa/account-tree-excel.service';
import { AccountTreeService } from './coa/account-tree.service';
import {
  InvoiceToolsController,
  PurchaseInvoicesController,
  ReturnedInvoicesController,
} from './invoices/invoices.controller';
import { InvoiceExcelService } from './invoices/invoice-excel.service';
import { InvoiceReferences } from './invoices/invoice-references.service';
import { InvoiceSupportService } from './invoices/invoice-support.service';
import { PurchaseInvoicesService } from './invoices/purchase-invoices.service';
import { ReturnedInvoicesService } from './invoices/returned-invoices.service';
import { JournalLedger } from './journals/journal-ledger';
import { JournalsEasyController } from './journals/journals-easy.controller';
import { JournalsEasyService } from './journals/journals-easy.service';
import {
  JournalsController,
  ManualJournalsController,
} from './journals/journals.controller';
import { JournalsService } from './journals/journals.service';
import { CostCentersService } from './misc/cost-centers.service';
import { FixedAssetsService } from './misc/fixed-assets.service';
import {
  AccountingSettingsController,
  CostCentersController,
  FixedAssetsCategoryController,
  FixedAssetsController,
  PledgesController,
  TaxesController,
} from './misc/misc.controllers';
import { PledgesService } from './misc/pledges.service';
import { ReferenceDataService } from './misc/reference-data.service';
import { BillPaymentsController } from './payments/bill-payments.controller';
import { BillPaymentsService } from './payments/bill-payments.service';
import { JournalPostingService } from './posting/journal-posting.service';
import { PostingAccounts } from './posting/posting-accounts.service';
import { ChartSeedListener } from './seed/chart-seed.listener';
import { ChartSeeder } from './seed/chart-seeder.service';
import { AccountingSettingsService } from './settings/accounting-settings.service';

/**
 * ERP accounting: chart of accounts, journals, vouchers, purchase invoices, bill payments,
 * pledges, fixed assets, cost centers and settings. Other modules book their documents
 * through the exported `JournalPostingService`.
 */
@Module({
  controllers: [
    AccountTreeController,
    JournalsController,
    ManualJournalsController,
    JournalsEasyController,
    FinancialBondsController,
    PurchaseInvoicesController,
    ReturnedInvoicesController,
    InvoiceToolsController,
    BillPaymentsController,
    PledgesController,
    FixedAssetsCategoryController,
    FixedAssetsController,
    AccountingSettingsController,
    CostCentersController,
    TaxesController,
  ],
  providers: [
    AccountLookup,
    AccountTreeService,
    AccountTreeExcelService,
    ChartSeeder,
    ChartSeedListener,
    JournalLedger,
    JournalsService,
    JournalsEasyService,
    JournalPostingService,
    PostingAccounts,
    FinancialBondsService,
    InvoiceReferences,
    PurchaseInvoicesService,
    ReturnedInvoicesService,
    InvoiceSupportService,
    InvoiceExcelService,
    BillPaymentsService,
    PledgesService,
    FixedAssetsService,
    CostCentersService,
    AccountingSettingsService,
    ReferenceDataService,
  ],
  exports: [JournalPostingService, ChartSeeder],
})
export class AccountingModule {}
