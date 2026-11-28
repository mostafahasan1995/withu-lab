import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaService } from '../../src/prisma/prisma.service';
import {
  businessIdOf,
  createActor,
  removeBusiness,
  TestActor,
} from '../catalog/catalog-test-app';

export interface PricingWorld {
  owner: TestActor;
  ownerId: string;
  /** Headers of the owner with `lang: en`. */
  OWNER: Record<string, string>;
  /** A day unit: price 100, deposit 20. */
  dayUnitId: string;
  /** A day unit (100/night) with the two services below attached. */
  serviceUnitId: string;
  /** An hourly unit: 50 per hour. */
  hourUnitId: string;
  propertyId: string;
  /** Required service of the day unit (30). */
  requiredServiceId: string;
  /** Optional service of the day unit (20). */
  optionalServiceId: string;
  remove: () => Promise<void>;
}

/** A lessor with day units (100/night, deposit 20), one of them with services, and an hourly unit (50/hour). */
export async function createPricingWorld(
  app: NestExpressApplication,
): Promise<PricingWorld> {
  const prisma = app.get(PrismaService);
  const owner = await createActor(app, 'business');
  const ownerId = await businessIdOf(prisma, owner.headers);
  const tag = randomUUID().slice(0, 8);
  const property = await prisma.property.create({
    data: {
      userId: ownerId,
      name: `Pricing prop ${tag}`,
      isComplete: true,
    },
  });
  const unit = (title: string, price: number, type: 'day' | 'hour') =>
    prisma.unit.create({
      data: {
        propertyId: property.id,
        title,
        status: 'active',
        isComplete: true,
        reservationType: 'auto',
        deposit: 20,
        price: { create: { price, type } },
      },
    });
  const dayUnit = await unit('Pricing day unit', 100, 'day');
  const hourUnit = await unit('Pricing hour unit', 50, 'hour');
  const serviceUnit = await unit('Pricing service unit', 100, 'day');
  const [required, optional] = await Promise.all([
    prisma.service.create({
      data: { name: 'Cleaning', price: 30, required: true, userId: ownerId },
    }),
    prisma.service.create({
      data: { name: 'Breakfast', price: 20, required: false, userId: ownerId },
    }),
  ]);
  await prisma.unitServicePivot.createMany({
    data: [required.id, optional.id].map((serviceId) => ({
      serviceId,
      unitId: serviceUnit.id,
    })),
  });
  return {
    owner,
    ownerId,
    OWNER: { ...owner.headers, lang: 'en' },
    dayUnitId: dayUnit.id,
    serviceUnitId: serviceUnit.id,
    hourUnitId: hourUnit.id,
    propertyId: property.id,
    requiredServiceId: required.id,
    optionalServiceId: optional.id,
    remove: async () => {
      // Snapshots, coupons, offers and deals of the lessor go with the units and the user.
      await prisma.reservationPrice.deleteMany({});
      await removeBusiness(prisma, ownerId);
    },
  };
}

/** Today plus `days`, as `Y-m-d` (app time zone). */
export function dayFromNow(days: number): string {
  return new Date(Date.now() + 3 * 3_600_000 + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}
