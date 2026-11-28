import { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { TokenService } from '../../src/auth/token/token.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';

/** Two business accounts, an employee type and an account of the first one, with a real token each. */
export interface World {
  app: NestExpressApplication;
  prisma: PrismaService;
  userId: string;
  otherUserId: string;
  /** Request headers (`Authorization`, `lang: en`) of the first business account. */
  headers: Record<string, string>;
  otherHeaders: Record<string, string>;
  employeeTypeId: string;
  accountId: string;
  /** Deletes everything the tests created for the two accounts. */
  close: (extraCleanup?: () => Promise<void>) => Promise<void>;
}

const phone = () =>
  `9665${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

export async function createWorld(): Promise<World> {
  const app = await createTestApp();
  const prisma = app.get(PrismaService);
  const tokens = app.get(TokenService);
  const tag = randomUUID().slice(0, 8);

  const [user, other] = await Promise.all(
    ['First', 'Other'].map((name) =>
      prisma.user.create({ data: { phone: phone(), username: `WH ${name}` } }),
    ),
  );
  const type = await prisma.employeeType.create({
    data: { name: `WH type ${tag}` },
  });
  const account = await prisma.accountTree.create({
    data: {
      position: 1,
      nameEn: `WH account ${tag}`,
      nameAr: `WH account ${tag}`,
      code: tag,
      canReceiveAndPay: false,
      accountNature: 'debit',
      userId: user.id,
    },
  });
  const headersOf = async (id: string) => ({
    Authorization: `Bearer ${(await tokens.issue('business', id)).access_token}`,
    lang: 'en',
  });

  return {
    app,
    prisma,
    userId: user.id,
    otherUserId: other.id,
    headers: await headersOf(user.id),
    otherHeaders: await headersOf(other.id),
    employeeTypeId: type.id,
    accountId: account.id,
    close: async (extraCleanup) => {
      const userIds = [user.id, other.id];
      const owned = { userId: { in: userIds } };
      const products = await prisma.product.findMany({
        where: owned,
        select: { id: true },
      });
      const productIds = products.map((p) => p.id);
      await prisma.productUnitPivot.deleteMany({
        where: { productId: { in: productIds } },
      });
      await prisma.productsCombined.deleteMany({
        where: { mainProductId: { in: productIds } },
      });
      await prisma.stocking.deleteMany({ where: owned });
      await prisma.product.deleteMany({ where: owned });
      await prisma.wareHouse.deleteMany({ where: owned });
      await prisma.productBrand.deleteMany({ where: owned });
      await prisma.productUnit.deleteMany({ where: owned });
      await prisma.productCategory.deleteMany({ where: owned });
      await prisma.supplier.deleteMany({ where: owned });
      await prisma.socialInsurancePlan.deleteMany({ where: owned });
      await prisma.salarySetting.deleteMany({ where: owned });
      await prisma.accountTree.deleteMany({ where: owned });
      await prisma.employee.updateMany({
        where: owned,
        data: { managerId: null },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.employeeType.deleteMany({ where: { id: type.id } });
      await extraCleanup?.();
      await app.close();
    },
  };
}
