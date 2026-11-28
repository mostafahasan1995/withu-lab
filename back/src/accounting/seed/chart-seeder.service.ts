import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ACCOUNT_TYPES,
  TEMPLATE_ACCOUNTS,
  TEMPLATE_ACCOUNT_TYPES,
} from './account-seed.data';
import { planUserAccounts } from './user-accounts-plan';

/** Account codes the general settings point to (old `AccountingGeneralSettingsSeeder`). */
export const DEFAULT_SETTING_ACCOUNTS: Record<string, string> = {
  sales_service_revenue: '04.01.01',
  debtors: '01.02.03',
  value_added_tax_payable: '02.01.05',
};
const HEADER_FOOTER_COLOR = '0xFF5A409B';
const PAYMENT_METHODS = ['Cash', 'DeferredPayment'];
const CASH_ACCOUNT_CODE = '01.02.01.01';

/**
 * Default chart of accounts. Every step is idempotent: a business that already has
 * accounts or settings only gets what is missing.
 */
@Injectable()
export class ChartSeeder {
  constructor(private readonly prisma: PrismaService) {}

  /** Seeds one business: accounts, general settings and payment account settings. */
  async seedBusiness(userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // The listener and the first read of the tree may seed at the same time: one at a time.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`chart:${userId}`}, 0))`;
      await this.ensureTemplate(tx);
      await this.seedAccounts(tx, userId);
      await this.seedGeneralSettings(tx, userId);
      await this.seedPaymentSettings(tx, userId);
    });
  }

  /** Whether the business has at least one account of its own. */
  async hasAccounts(userId: string): Promise<boolean> {
    return (await this.prisma.accountTree.count({ where: { userId } })) > 0;
  }

  /** The shared account types and root accounts (no owner) that every chart hangs on. */
  async ensureTemplate(
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<void> {
    await db.accountTypeTree.createMany({
      data: ACCOUNT_TYPES,
      skipDuplicates: true,
    });
    await db.accountTree.createMany({
      data: TEMPLATE_ACCOUNTS.map(({ accountKey, ...account }) => ({
        ...account,
        accountKey,
        options: account.options as unknown as Prisma.InputJsonValue,
        balance: 0,
      })),
      skipDuplicates: true,
    });
    await db.accountTreeType.createMany({
      data: TEMPLATE_ACCOUNT_TYPES.map((link) => ({
        accountTreeId: link.accountId,
        accountTypeTreeId: link.typeId,
        mainType: link.main,
      })),
      skipDuplicates: true,
    });
  }

  private async seedAccounts(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<void> {
    const rows = await tx.accountTree.findMany({
      where: { userId },
      select: { id: true, code: true },
    });
    const planned = planUserAccounts(
      new Map(rows.map((row) => [row.code, row.id])),
    );
    if (!planned.length) {
      return;
    }
    await tx.accountTree.createMany({
      data: planned.map(({ id, seed, parentId }) => ({
        id,
        userId,
        parentId,
        accountKey: seed.key,
        nameAr: seed.nameAr,
        nameEn: seed.nameEn,
        descriptionAr: seed.descriptionAr,
        descriptionEn: seed.descriptionEn,
        code: seed.code,
        position: seed.position,
        canReceiveAndPay: seed.canReceiveAndPay,
        options: seed.options as unknown as Prisma.InputJsonValue,
        accountNature: seed.accountNature,
        balance: 0,
      })),
    });
    await tx.accountTreeType.createMany({
      data: planned.map(({ id, seed }) => ({
        accountTreeId: id,
        accountTypeTreeId: seed.typeId,
        mainType: true,
      })),
      skipDuplicates: true,
    });
  }

  private async seedGeneralSettings(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<void> {
    const accounts = await tx.accountTree.findMany({
      where: { userId, code: { in: Object.values(DEFAULT_SETTING_ACCOUNTS) } },
      select: { id: true, code: true },
    });
    const idOf = (code: string) => accounts.find((a) => a.code === code)?.id;
    const accountIds = Object.fromEntries(
      Object.entries(DEFAULT_SETTING_ACCOUNTS).map(([key, code]) => [
        key,
        idOf(code) ?? null,
      ]),
    );
    await tx.accountingGeneralSetting.upsert({
      where: { userId },
      create: {
        userId,
        documentHeaderFooterColor: HEADER_FOOTER_COLOR,
        accountIds,
      },
      update: {},
    });
    await tx.accountingGeneralSetting.updateMany({
      where: { userId, accountIds: { equals: Prisma.DbNull } },
      data: { accountIds },
    });
  }

  /** One account setting per payment method the business lacks (Cash and DeferredPayment use the cash account). */
  async seedPaymentSettings(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<void> {
    const [methods, cash] = await Promise.all([
      tx.paymentMethod.findMany({
        where: { name: { in: PAYMENT_METHODS } },
        select: { id: true },
      }),
      tx.accountTree.findFirst({
        where: { userId, code: CASH_ACCOUNT_CODE },
        select: { id: true },
      }),
    ]);
    if (!cash || !methods.length) {
      return;
    }
    await tx.paymentAccountSetting.createMany({
      data: methods.map((method) => ({
        userId,
        paymentMethodId: method.id,
        accountTreeId: cash.id,
      })),
      skipDuplicates: true,
    });
  }
}
