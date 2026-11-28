// Must come first: the app reads the storage folder from the environment when AppModule loads.
import { storageDir } from '../infra/storage-env';
import { rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import { TokenService } from '../../src/auth/token/token.service';
import { InMemoryJobQueue } from '../../src/infra/queue/in-memory-job-queue';
import { JOB_QUEUE } from '../../src/infra/queue/job-queue';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';
import { createActor, TestActor } from '../infra/actor-headers';

export { createActor };
export type { TestActor };

export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

export const pngFile = (filename = 'unit.png') => ({
  buffer: PNG,
  options: { filename, contentType: 'image/png' },
});

export interface CatalogApp {
  app: NestExpressApplication;
  prisma: PrismaService;
  queue: InMemoryJobQueue;
  close: () => Promise<void>;
}

export async function startCatalogApp(): Promise<CatalogApp> {
  const app = await createTestApp();
  return {
    app,
    prisma: app.get(PrismaService),
    queue: app.get(JOB_QUEUE),
    close: async () => {
      await app.close();
      rmSync(storageDir, { recursive: true, force: true });
    },
  };
}

/** A tenant account and a real token for it (the favorites flag of the public search). */
export async function createOrdinary(app: NestExpressApplication) {
  const prisma = app.get(PrismaService);
  const user = await prisma.userOrdinary.create({
    data: {
      username: 'Catalog Test Tenant',
      email: `${randomUUID()}@catalog-test.example`,
    },
  });
  const { access_token } = await app
    .get(TokenService)
    .issue('ordinary', user.id);
  return {
    id: user.id,
    headers: { Authorization: `Bearer ${access_token}` },
    remove: async () => {
      await prisma.favorite.deleteMany({ where: { userOrdinaryId: user.id } });
      await prisma.userOrdinary.delete({ where: { id: user.id } });
    },
  };
}

/** The business user id behind a test actor. */
export async function businessIdOf(
  prisma: PrismaService,
  headers: Record<string, string>,
): Promise<string> {
  const token = headers.Authorization.split(' ')[1];
  const [, payload] = token.split('.');
  const { sub } = JSON.parse(Buffer.from(payload, 'base64url').toString()) as {
    sub: string;
  };
  const user = await prisma.user.findUniqueOrThrow({ where: { id: sub } });
  return user.id;
}

/** Lookup rows a unit can point at, created with a unique tag. */
export async function createFixture(prisma: PrismaService) {
  const tag = randomUUID().slice(0, 8);
  const name = `E2E fixture ${tag}`;
  const unitType = await prisma.unitType.create({
    data: { name, description: 'type' },
  });
  const category = await prisma.unitCategory.create({
    data: { name, description: 'category' },
  });
  const typeHosting = await prisma.typeHosting.create({ data: { name } });
  const mainInfo = await prisma.unitMainInfo.create({ data: { name } });
  const mainDescription = await prisma.unitMainDescription.create({
    data: { name },
  });
  const feature = await prisma.allFeature.create({
    data: { name, type: 'feature' },
  });
  const safety = await prisma.allFeature.create({
    data: { name: `${name} s`, type: 'safety_element' },
  });
  const exception = await prisma.exception.create({ data: { title: name } });
  const longPrice = await prisma.longPrice.create({
    data: {
      key: `e2e-${tag}`,
      name,
      description: 'long stay',
      longPrice: 5,
      numDay: 7,
      type: 'day',
    },
  });
  return {
    tag,
    name,
    unitTypeId: unitType.id,
    categoryId: category.id,
    typeHostingId: typeHosting.id,
    mainInfoId: mainInfo.id,
    mainDescriptionId: mainDescription.id,
    featureId: feature.id,
    safetyId: safety.id,
    exceptionId: exception.id,
    longPriceId: longPrice.id,
    remove: async () => {
      await prisma.unitCategory.delete({ where: { id: category.id } });
      await prisma.unitType.delete({ where: { id: unitType.id } });
      await prisma.typeHosting.delete({ where: { id: typeHosting.id } });
      await prisma.unitMainInfo.delete({ where: { id: mainInfo.id } });
      await prisma.unitMainDescription.delete({
        where: { id: mainDescription.id },
      });
      await prisma.allFeature.deleteMany({
        where: { id: { in: [feature.id, safety.id] } },
      });
      await prisma.exception.delete({ where: { id: exception.id } });
      await prisma.longPrice.delete({ where: { id: longPrice.id } });
    },
  };
}

/** Removes a business user with everything that hangs under it (properties, units, notifications). */
export async function removeBusiness(prisma: PrismaService, userId: string) {
  // These two pivots do not cascade from units.
  const unitWhere = { unit: { property: { userId } } };
  await prisma.allFeatureUnitPivot.deleteMany({ where: unitWhere });
  await prisma.unitServicePivot.deleteMany({ where: unitWhere });
  await prisma.notification.deleteMany({ where: { userId } });
  await prisma.service.deleteMany({ where: { userId } });
  await prisma.user.delete({ where: { id: userId } });
}
