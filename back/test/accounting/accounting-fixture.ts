import { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { TokenService } from '../../src/auth/token/token.service';
import { ChartSeeder } from '../../src/accounting/seed/chart-seeder.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';

export interface Business {
  id: string;
  headers: Record<string, string>;
}

export interface Fixture {
  app: NestExpressApplication;
  prisma: PrismaService;
  business: Business;
  /** Another business, to prove one cannot reach the other's data. */
  other: Business;
  server: () => ReturnType<NestExpressApplication['getHttpServer']>;
  /** id of the business' account with this seeded key. */
  account: (key: string, userId?: string) => Promise<string>;
  /** Removes both businesses, then runs `extra` (for shared rows they referenced), then closes the app. */
  close: (extra?: () => Promise<void>) => Promise<void>;
}

const randomPhone = () =>
  `9665${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

async function createBusiness(
  app: NestExpressApplication,
  prisma: PrismaService,
  lang: string,
): Promise<Business> {
  const user = await prisma.user.create({
    data: { phone: randomPhone(), username: 'Accounting Test' },
  });
  await app.get(ChartSeeder).seedBusiness(user.id);
  const { access_token } = await app
    .get(TokenService)
    .issue('business', user.id);
  return {
    id: user.id,
    headers: { Authorization: `Bearer ${access_token}`, lang },
  };
}

/** Boots the app with two seeded businesses (the second one only exists to test isolation). */
export async function createFixture(lang = 'en'): Promise<Fixture> {
  const app = await createTestApp();
  const prisma = app.get(PrismaService);
  const business = await createBusiness(app, prisma, lang);
  const other = await createBusiness(app, prisma, lang);
  return {
    app,
    prisma,
    business,
    other,
    server: () => app.getHttpServer(),
    account: async (key, userId = business.id) =>
      (
        await prisma.accountTree.findFirstOrThrow({
          where: { accountKey: key, OR: [{ userId }, { userId: null }] },
        })
      ).id,
    close: async (extra) => {
      await removeBusiness(prisma, business.id);
      await removeBusiness(prisma, other.id);
      await extra?.();
      await app.close();
    },
  };
}

/** Deletes everything a business owns, children before parents. */
export async function removeBusiness(
  prisma: PrismaService,
  userId: string,
): Promise<void> {
  const mine = { where: { userId } };
  await prisma.accountTreeJournal.deleteMany({
    where: { journal: { userId } },
  });
  await prisma.journal.deleteMany(mine);
  await prisma.journalsEasy.deleteMany({ where: { ownerId: userId } });
  await prisma.financialBond.deleteMany(mine);
  await prisma.billPayment.deleteMany(mine);
  await prisma.productInvoice.deleteMany(mine);
  await prisma.creditorNotice.deleteMany({ where: { to: userId } });
  await prisma.accountingInvoice.deleteMany({
    where: { userId, type: 'returned' },
  });
  await prisma.accountingInvoice.deleteMany(mine);
  await prisma.fixedAsset.deleteMany(mine);
  await prisma.fixedAssetsCategory.deleteMany(mine);
  await prisma.dataPledge.deleteMany({ where: { pledge: { userId } } });
  await prisma.pledge.deleteMany(mine);
  await prisma.costCenter.deleteMany(mine);
  await prisma.paymentAccountSetting.deleteMany(mine);
  await prisma.accountingGeneralSetting.deleteMany(mine);
  await prisma.product.deleteMany(mine);
  await prisma.productUnit.deleteMany(mine);
  await prisma.supplier.deleteMany(mine);
  await prisma.businessTenant.deleteMany(mine);
  const accounts = await prisma.accountTree.findMany({
    where: { userId },
    select: { id: true },
  });
  const ids = accounts.map((account) => account.id);
  await prisma.accountTreeType.deleteMany({
    where: { accountTreeId: { in: ids } },
  });
  await prisma.accountTree.updateMany({
    where: { userId },
    data: { parentId: null },
  });
  await prisma.accountTree.deleteMany(mine);
  await prisma.user.deleteMany({ where: { id: userId } });
}

export const uniqueName = (prefix: string) =>
  `${prefix}-${randomUUID().slice(0, 8)}`;

/** Reference rows an invoice needs. */
export async function createSupplier(prisma: PrismaService, userId: string) {
  return prisma.supplier.create({
    data: {
      userId,
      name: uniqueName('Supplier'),
      companyName: 'Acme',
      phone: '0500000000',
      email: 'supplier@example.test',
    },
  });
}

export async function createProduct(
  prisma: PrismaService,
  userId: string,
  count = 0,
) {
  return prisma.product.create({
    data: { userId, name: uniqueName('Product'), code: uniqueName('P'), count },
  });
}

export async function createPaymentTerm(prisma: PrismaService) {
  return prisma.paymentTerm.create({
    data: { name: uniqueName('Net'), numDays: 30 },
  });
}

/** All journal lines of a document, as `{ account key: debit/credit }`. */
export async function entryOf(
  prisma: PrismaService,
  sourceType: string,
  sourceId: string,
) {
  const journals = await prisma.journal.findMany({
    where: { sourceType, sourceId, deletedAt: null },
    include: { lines: { include: { accountTree: true } } },
  });
  return journals.map((journal) => ({
    journal,
    lines: Object.fromEntries(
      journal.lines.map((line) => [
        line.accountTree.accountKey,
        `${line.debit.toFixed(2)}/${line.credit.toFixed(2)}`,
      ]),
    ),
    debit: journal.lines.reduce(
      (total, line) => total.plus(line.debit),
      journal.amount.minus(journal.amount),
    ),
    credit: journal.lines.reduce(
      (total, line) => total.plus(line.credit),
      journal.amount.minus(journal.amount),
    ),
  }));
}
