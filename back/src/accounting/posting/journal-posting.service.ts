import { Injectable } from '@nestjs/common';
import { MoneyInput, money } from '../../common/money';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { Db, inTransaction } from '../common/db';
import { toDateOnly } from '../common/validators';
import type { JournalLineInput } from '../journals/journal-balance';
import { JournalLedger } from '../journals/journal-ledger';
import { PostingAccounts } from './posting-accounts.service';
import {
  PurchaseAmounts,
  RoleAccounts,
  Role,
  SalesAmounts,
  StockCountAmounts,
  paymentVoucherLines,
  purchaseInvoiceLines,
  purchaseReturnLines,
  receiptVoucherLines,
  salesInvoiceLines,
  salesReturnLines,
  stockCountLines,
} from './posting-rules';
import { JOURNAL_SOURCE, JournalSourceType } from './source-types';

type DateInput = Date | string;

interface Posting {
  /** Business (lessor) that owns the books. */
  userId: string;
  /** Id of the document that causes the entry. */
  sourceId: string;
  date: DateInput;
  description?: string | null;
}

export interface EInvoicePosting extends Posting, SalesAmounts {}

export interface ReturnedEInvoicePosting extends Posting, SalesAmounts {}

export interface PurchaseInvoicePosting extends Posting, PurchaseAmounts {}

export interface ReturnedInvoicePosting extends Posting, PurchaseAmounts {}

export interface FinancialBondPosting extends Posting {
  bondType: 'catch' | 'exchange';
  /** The cash, bank or settlement account the money moves through; without it nothing is posted. */
  accountTreeId: string | null;
  amount: MoneyInput;
}

export interface BillPaymentPosting extends Posting {
  /** Account the supplier was paid from. */
  accountTreeId: string | null;
  amountPaid: MoneyInput;
}

export interface StockingPosting extends Posting, StockCountAmounts {}

/**
 * Automatic journal entries for business events. Other modules (e-invoices, reservations)
 * call these inside their own transaction (`tx`); without `tx` each call runs in its own.
 *
 * Every method is idempotent per document: posting the same `sourceId` again replaces the
 * lines of the existing entry instead of adding a second one. All entries go through the
 * ledger, so they always balance. A document with a zero amount posts nothing (returns null).
 */
@Injectable()
export class JournalPostingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: JournalLedger,
    private readonly accounts: PostingAccounts,
  ) {}

  /** Sales e-invoice: Dr debtors, Cr sales revenue and VAT payable. */
  postEInvoice(input: EInvoicePosting, tx?: Db) {
    return this.post(
      JOURNAL_SOURCE.EINVOICE,
      input,
      tx,
      ['debtors', 'salesRevenue', 'vatPayable'],
      (accounts) => salesInvoiceLines(accounts as RoleAccounts, input),
    );
  }

  /** Credit note of a sales e-invoice: the reverse of `postEInvoice`. */
  postReturnedEInvoice(input: ReturnedEInvoicePosting, tx?: Db) {
    return this.post(
      JOURNAL_SOURCE.CREDITOR_EINVOICE,
      input,
      tx,
      ['debtors', 'salesRevenue', 'vatPayable'],
      (accounts) => salesReturnLines(accounts as RoleAccounts, input),
    );
  }

  /** Purchase invoice: Dr goods accounts and VAT, Cr creditors. */
  postPurchaseInvoice(input: PurchaseInvoicePosting, tx?: Db) {
    return this.post(
      JOURNAL_SOURCE.ACCOUNTING_INVOICE,
      input,
      tx,
      ['creditors', 'inventory', 'vatPayable'],
      (accounts) => purchaseInvoiceLines(accounts as RoleAccounts, input),
    );
  }

  /** Returned purchase invoice: Dr creditors, Cr goods accounts and VAT. */
  postReturnedInvoice(input: ReturnedInvoicePosting, tx?: Db) {
    return this.post(
      JOURNAL_SOURCE.ACCOUNTING_INVOICE,
      input,
      tx,
      ['creditors', 'inventory', 'vatPayable'],
      (accounts) => purchaseReturnLines(accounts as RoleAccounts, input),
    );
  }

  /** Receipt (`catch`): Dr cash/bank, Cr debtors. Payment (`exchange`): Dr creditors, Cr cash/bank. */
  async postFinancialBond(input: FinancialBondPosting, tx?: Db) {
    if (!input.accountTreeId) return null;
    const cash = input.accountTreeId;
    const roles: Role[] =
      input.bondType === 'catch' ? ['debtors'] : ['creditors'];
    return this.post(
      JOURNAL_SOURCE.FINANCIAL_BOND,
      input,
      tx,
      roles,
      (accounts) =>
        input.bondType === 'catch'
          ? receiptVoucherLines(accounts as RoleAccounts, cash, input.amount)
          : paymentVoucherLines(accounts as RoleAccounts, cash, input.amount),
    );
  }

  /** Payment of a purchase invoice: Dr creditors, Cr the paying account. */
  async postBillPayment(input: BillPaymentPosting, tx?: Db) {
    if (!input.accountTreeId) return null;
    const cash = input.accountTreeId;
    return this.post(
      JOURNAL_SOURCE.BILL_PAYMENT,
      input,
      tx,
      ['creditors'],
      (accounts) =>
        paymentVoucherLines(accounts as RoleAccounts, cash, input.amountPaid),
    );
  }

  /**
   * Approved stock count: Dr inventory / Cr the chosen revenue account for the excess value,
   * Dr the chosen cost account / Cr inventory for the shortage value. A count with no
   * difference posts nothing.
   */
  postStocking(input: StockingPosting, tx?: Db) {
    return this.post(
      JOURNAL_SOURCE.STOCKING,
      input,
      tx,
      ['inventory'],
      (accounts) => stockCountLines(accounts.inventory as string, input),
    );
  }

  /** Cancels the entry of a deleted document (the journal is archived, not erased). */
  async removeEntry(
    sourceType: JournalSourceType,
    sourceId: string,
    tx?: Db,
  ): Promise<void> {
    await inTransaction(this.prisma, tx, async (db) => {
      await this.lock(db, sourceType, sourceId);
      await db.journal.updateMany({
        where: { sourceType, sourceId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    });
  }

  private async post(
    sourceType: JournalSourceType,
    input: Posting,
    tx: Db | undefined,
    roles: readonly Role[],
    buildLines: (accounts: Partial<RoleAccounts>) => JournalLineInput[],
  ) {
    return inTransaction(this.prisma, tx, async (db) => {
      await this.lock(db, sourceType, input.sourceId);
      const accounts = await this.accounts.resolve(db, input.userId, roles);
      const lines = buildLines(accounts);
      if (!lines.some((entry) => money(entry.debit).gt(0))) {
        await db.journal.updateMany({
          where: { sourceType, sourceId: input.sourceId, deletedAt: null },
          data: { deletedAt: new Date() },
        });
        return null;
      }
      const date = toDateOnly(input.date);
      const existing = await db.journal.findFirst({
        where: { sourceType, sourceId: input.sourceId, deletedAt: null },
      });
      if (!existing) {
        return this.ledger.create(
          {
            userId: input.userId,
            date,
            description: input.description,
            source: { type: sourceType, id: input.sourceId },
            lines,
          },
          db,
        );
      }
      await this.ledger.replaceLines(existing.id, lines, db);
      return db.journal.update({
        where: { id: existing.id },
        data: { date, description: input.description ?? null },
      });
    });
  }

  /** One writer per document at a time, so two parallel calls cannot both create the entry. */
  private async lock(db: Db, sourceType: string, sourceId: string) {
    await db.$executeRaw(
      Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${sourceType}:${sourceId}`}, 0))`,
    );
  }
}
