import { EventEmitter2 } from '@nestjs/event-emitter';
import { UnprocessableEntityException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ChartSeeder } from '../../src/accounting/seed/chart-seeder.service';
import { JournalPostingService } from '../../src/accounting/posting/journal-posting.service';
import { JOURNAL_SOURCE } from '../../src/accounting/posting/source-types';
import { BUSINESS_USER_CREATED } from '../../src/users/user-events';
import {
  Fixture,
  createFixture,
  entryOf,
  removeBusiness,
} from './accounting-fixture';

describe('Chart seeding and automatic journal entries (e2e)', () => {
  let f: Fixture;
  let posting: JournalPostingService;
  let userId: string;
  const sale = (over: object = {}) => ({
    userId,
    sourceId: randomUUID(),
    date: '2025-11-01',
    totalTaxable: '100.00',
    totalVat: '15.00',
    totalIncludingVat: '115.00',
    ...over,
  });
  const journalsOf = (sourceType: string, sourceId: string) =>
    f.prisma.journal.count({
      where: { sourceType, sourceId, deletedAt: null },
    });

  beforeAll(async () => {
    f = await createFixture();
    posting = f.app.get(JournalPostingService);
    userId = f.business.id;
  });
  afterAll(() => f.close());

  describe('seeding when a business is created', () => {
    it('listens to BUSINESS_USER_CREATED and seeds the chart once', async () => {
      const user = await f.prisma.user.create({
        data: {
          phone: `9665${Math.floor(Math.random() * 1e8)
            .toString()
            .padStart(8, '0')}`,
        },
      });
      try {
        const events = f.app.get(EventEmitter2);
        await events.emitAsync(BUSINESS_USER_CREATED, { userId: user.id });
        expect(
          await f.prisma.accountTree.count({ where: { userId: user.id } }),
        ).toBe(70);

        const settings =
          await f.prisma.accountingGeneralSetting.findUniqueOrThrow({
            where: { userId: user.id },
          });
        expect(settings.documentHeaderFooterColor).toBe('0xFF5A409B');
        const ids = settings.accountIds as Record<string, string>;
        const debtors = await f.prisma.accountTree.findUniqueOrThrow({
          where: { id: ids.debtors },
        });
        expect(debtors).toMatchObject({ code: '01.02.03', userId: user.id });

        // Running it again (a retry, or the first use of the tree) adds nothing.
        await events.emitAsync(BUSINESS_USER_CREATED, { userId: user.id });
        expect(
          await f.prisma.accountTree.count({ where: { userId: user.id } }),
        ).toBe(70);
        expect(
          await f.prisma.accountingGeneralSetting.count({
            where: { userId: user.id },
          }),
        ).toBe(1);

        // Every account hangs under a visible parent and has a main type.
        const accounts = await f.prisma.accountTree.findMany({
          where: { userId: user.id },
          include: { types: true, parent: true },
        });
        expect(
          accounts.every(
            (a) =>
              a.parent &&
              (a.parent.userId === null || a.parent.userId === user.id),
          ),
        ).toBe(true);
        expect(accounts.every((a) => a.types.some((t) => t.mainType))).toBe(
          true,
        );
      } finally {
        await removeBusiness(f.prisma, user.id);
      }
    });

    it('does not duplicate accounts when two seeds run at the same time', async () => {
      const user = await f.prisma.user.create({
        data: {
          phone: `9665${Math.floor(Math.random() * 1e8)
            .toString()
            .padStart(8, '0')}`,
        },
      });
      try {
        const events = f.app.get(EventEmitter2);
        await Promise.all([
          events.emitAsync(BUSINESS_USER_CREATED, { userId: user.id }),
          events.emitAsync(BUSINESS_USER_CREATED, { userId: user.id }),
          events.emitAsync(BUSINESS_USER_CREATED, { userId: user.id }),
        ]);
        expect(
          await f.prisma.accountTree.count({ where: { userId: user.id } }),
        ).toBe(70);
      } finally {
        await removeBusiness(f.prisma, user.id);
      }
    });

    it('fills in only the accounts a business is missing', async () => {
      const land = await f.account('land');
      await f.prisma.accountTreeType.deleteMany({
        where: { accountTreeId: land },
      });
      await f.prisma.accountTree.delete({ where: { id: land } });
      await f.app.get(ChartSeeder).seedBusiness(userId);
      const restored = await f.prisma.accountTree.findMany({
        where: { userId, code: '01.01.01.01' },
      });
      expect(restored).toHaveLength(1);
      expect(await f.prisma.accountTree.count({ where: { userId } })).toBe(70);
    });
  });

  describe('sales e-invoice', () => {
    it('debits debtors, credits revenue and VAT, and balances', async () => {
      const input = sale();
      const journal = await posting.postEInvoice(input);
      expect(journal).toMatchObject({
        userId,
        sourceType: JOURNAL_SOURCE.EINVOICE,
        sourceId: input.sourceId,
        type: 'manual',
      });
      expect(journal?.amount.toFixed(2)).toBe('115.00');
      const [entry] = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.EINVOICE,
        input.sourceId,
      );
      expect(entry.lines).toEqual({
        debtors: '115.00/0.00',
        sales_service_revenue: '0.00/100.00',
        value_added_tax_payable: '0.00/15.00',
      });
      expect(entry.debit.eq(entry.credit)).toBe(true);
    });

    it('is idempotent: posting the same document again keeps one journal', async () => {
      const input = sale();
      const first = await posting.postEInvoice(input);
      const second = await posting.postEInvoice(input);
      expect(second?.id).toBe(first?.id);
      expect(await journalsOf(JOURNAL_SOURCE.EINVOICE, input.sourceId)).toBe(1);
      expect(
        await f.prisma.accountTreeJournal.count({
          where: { journalId: first!.id },
        }),
      ).toBe(3);
    });

    it('replaces the lines when the document changed', async () => {
      const input = sale();
      const first = await posting.postEInvoice(input);
      await posting.postEInvoice({
        ...input,
        totalTaxable: '200',
        totalVat: '30',
        totalIncludingVat: '230',
      });
      const [entry] = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.EINVOICE,
        input.sourceId,
      );
      expect(entry.journal.id).toBe(first!.id);
      expect(entry.lines.debtors).toBe('230.00/0.00');
      expect(entry.journal.amount.toFixed(2)).toBe('230.00');
    });

    it('creates only one journal for parallel calls', async () => {
      const input = sale();
      await Promise.all(
        Array.from({ length: 6 }, () => posting.postEInvoice(input)),
      );
      expect(await journalsOf(JOURNAL_SOURCE.EINVOICE, input.sourceId)).toBe(1);
    });

    it('absorbs a one halala rounding gap into the VAT line and still balances', async () => {
      const input = sale({
        totalTaxable: '33.33',
        totalVat: '5.00',
        totalIncludingVat: '38.34',
      });
      await posting.postEInvoice(input);
      const [entry] = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.EINVOICE,
        input.sourceId,
      );
      expect(entry.lines.value_added_tax_payable).toBe('0.00/5.01');
      expect(entry.debit.eq(entry.credit)).toBe(true);
    });

    it('refuses totals that do not add up and posts nothing', async () => {
      const input = sale({ totalIncludingVat: '120.00' });
      await expect(posting.postEInvoice(input)).rejects.toBeInstanceOf(
        UnprocessableEntityException,
      );
      expect(await journalsOf(JOURNAL_SOURCE.EINVOICE, input.sourceId)).toBe(0);
    });

    it('posts nothing for a zero amount', async () => {
      const input = sale({
        totalTaxable: 0,
        totalVat: 0,
        totalIncludingVat: 0,
      });
      expect(await posting.postEInvoice(input)).toBeNull();
      expect(await journalsOf(JOURNAL_SOURCE.EINVOICE, input.sourceId)).toBe(0);
    });

    it('runs inside the caller transaction: a rollback removes the entry', async () => {
      const input = sale();
      await expect(
        f.prisma.$transaction(async (tx) => {
          await posting.postEInvoice(input, tx);
          expect(
            await tx.journal.count({ where: { sourceId: input.sourceId } }),
          ).toBe(1);
          throw new Error('caller failed');
        }),
      ).rejects.toThrow('caller failed');
      expect(await journalsOf(JOURNAL_SOURCE.EINVOICE, input.sourceId)).toBe(0);

      await f.prisma.$transaction((tx) => posting.postEInvoice(input, tx));
      expect(await journalsOf(JOURNAL_SOURCE.EINVOICE, input.sourceId)).toBe(1);
    });

    it('uses the accounts chosen in the general settings', async () => {
      const other = await f.account('prepaid_rent');
      const settings =
        await f.prisma.accountingGeneralSetting.findUniqueOrThrow({
          where: { userId },
        });
      const original = settings.accountIds as Record<string, string>;
      await f.prisma.accountingGeneralSetting.update({
        where: { userId },
        data: { accountIds: { ...original, debtors: other } },
      });
      const input = sale();
      await posting.postEInvoice(input);
      const [entry] = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.EINVOICE,
        input.sourceId,
      );
      expect(entry.lines.prepaid_rent).toBe('115.00/0.00');
      await f.prisma.accountingGeneralSetting.update({
        where: { userId },
        data: { accountIds: original },
      });
    });
  });

  describe('other documents', () => {
    it('books a credit note as the mirror of the sale', async () => {
      const input = sale();
      await posting.postReturnedEInvoice(input);
      const [entry] = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.CREDITOR_EINVOICE,
        input.sourceId,
      );
      expect(entry.lines).toEqual({
        debtors: '0.00/115.00',
        sales_service_revenue: '100.00/0.00',
        value_added_tax_payable: '15.00/0.00',
      });
    });

    it('books purchase and returned purchase invoices', async () => {
      const rent = await f.account('rent_expenses');
      const base = {
        userId,
        date: new Date('2025-11-02'),
        lines: [
          { accountTreeId: rent, amount: '70.00' },
          { accountTreeId: null, amount: '30.00' },
        ],
        totalVat: '15.00',
        totalBalance: '115.00',
      };
      const purchase = { ...base, sourceId: randomUUID() };
      await posting.postPurchaseInvoice(purchase);
      expect(
        (
          await entryOf(
            f.prisma,
            JOURNAL_SOURCE.ACCOUNTING_INVOICE,
            purchase.sourceId,
          )
        )[0].lines,
      ).toEqual({
        rent_expenses: '70.00/0.00',
        inventory: '30.00/0.00',
        value_added_tax_payable: '15.00/0.00',
        creditors: '0.00/115.00',
      });
      const back = { ...base, sourceId: randomUUID() };
      await posting.postReturnedInvoice(back);
      expect(
        (
          await entryOf(
            f.prisma,
            JOURNAL_SOURCE.ACCOUNTING_INVOICE,
            back.sourceId,
          )
        )[0].lines.creditors,
      ).toBe('115.00/0.00');
    });

    it('books vouchers and bill payments, and skips a voucher without an account', async () => {
      const cash = await f.account('cash_in_treasury');
      const receipt = {
        userId,
        sourceId: randomUUID(),
        date: '2025-11-03',
        bondType: 'catch' as const,
        accountTreeId: cash,
        amount: '40.25',
      };
      await posting.postFinancialBond(receipt);
      expect(
        (
          await entryOf(
            f.prisma,
            JOURNAL_SOURCE.FINANCIAL_BOND,
            receipt.sourceId,
          )
        )[0].lines,
      ).toEqual({ cash_in_treasury: '40.25/0.00', debtors: '0.00/40.25' });

      const payment = {
        ...receipt,
        sourceId: randomUUID(),
        bondType: 'exchange' as const,
      };
      await posting.postFinancialBond(payment);
      expect(
        (
          await entryOf(
            f.prisma,
            JOURNAL_SOURCE.FINANCIAL_BOND,
            payment.sourceId,
          )
        )[0].lines,
      ).toEqual({ creditors: '40.25/0.00', cash_in_treasury: '0.00/40.25' });

      expect(
        await posting.postFinancialBond({
          ...receipt,
          sourceId: randomUUID(),
          accountTreeId: null,
        }),
      ).toBeNull();

      const bill = {
        userId,
        sourceId: randomUUID(),
        date: '2025-11-04',
        accountTreeId: cash,
        amountPaid: '9.99',
      };
      await posting.postBillPayment(bill);
      expect(
        (await entryOf(f.prisma, JOURNAL_SOURCE.BILL_PAYMENT, bill.sourceId))[0]
          .lines,
      ).toEqual({ creditors: '9.99/0.00', cash_in_treasury: '0.00/9.99' });
    });

    it('cancels the entry of a removed document', async () => {
      const input = sale();
      await posting.postEInvoice(input);
      await posting.removeEntry(JOURNAL_SOURCE.EINVOICE, input.sourceId);
      expect(await journalsOf(JOURNAL_SOURCE.EINVOICE, input.sourceId)).toBe(0);
      await posting.postEInvoice(input);
      expect(await journalsOf(JOURNAL_SOURCE.EINVOICE, input.sourceId)).toBe(1);
    });
  });

  it('says so when a default account is missing from the chart', async () => {
    const creditors = await f.account('creditors');
    await f.prisma.accountTree.update({
      where: { id: creditors },
      data: { deletedAt: new Date() },
    });
    await expect(
      posting.postFinancialBond({
        userId,
        sourceId: randomUUID(),
        date: '2025-11-05',
        bondType: 'exchange',
        accountTreeId: await f.account('cash_in_treasury'),
        amount: 5,
      }),
    ).rejects.toThrow('accounting.posting_account_missing');
    await f.prisma.accountTree.update({
      where: { id: creditors },
      data: { deletedAt: null },
    });
  });
});
