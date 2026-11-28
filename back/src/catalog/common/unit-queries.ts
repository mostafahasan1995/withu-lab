import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { UNIT_MORPH_TYPE } from './morph';
import type { UnitRow } from './unit.presenter';

/** `Unit::property()` selects only these columns; `location` is loaded with it where needed. */
export const PROPERTY_BRIEF = {
  select: {
    id: true,
    name: true,
    userId: true,
    isComplete: true,
    translateFilePath: true,
  },
} satisfies Prisma.Unit$propertyArgs;

export const PROPERTY_WITH_LOCATION = {
  select: { ...PROPERTY_BRIEF.select, location: true },
} satisfies Prisma.Unit$propertyArgs;

/** Price data most listings load: `price`, `priceLastWeek`, `longTimePrices`. */
export const PRICES = {
  price: true,
  priceLastWeek: { orderBy: { createdAt: 'asc' } },
  longTimePrices: {
    include: { longPrice: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.UnitInclude;

export const FEATURES = {
  features: {
    include: { allFeature: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.UnitInclude;

export const MAIN_INFOS = {
  mainInfos: {
    include: { unitMainInfo: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.UnitInclude;

export const DETAILS = {
  ...PRICES,
  ...FEATURES,
  category: true,
  typeHosting: true,
  unitType: true,
  exceptions: { include: { exception: true }, orderBy: { createdAt: 'asc' } },
  services: { include: { service: true }, orderBy: { createdAt: 'asc' } },
  mainDescriptions: {
    include: { unitMainDescription: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.UnitInclude;

/** The latest deal of a unit (old `latest('id')`; ids are random, so the newest row is used). */
export const LATEST_DEAL = {
  where: { deletedAt: null },
  orderBy: { createdAt: 'desc' },
  take: 1,
} satisfies Prisma.Unit$dealsArgs;

/** Loads what the Eloquent relations loaded that is not a Prisma relation (images). */
@Injectable()
export class UnitQueries {
  constructor(private readonly prisma: PrismaService) {}

  /** Adds `images` (morph relation) to the units. */
  async withImages<T extends { id: string }>(
    units: T[],
  ): Promise<(T & Pick<UnitRow, 'images'>)[]> {
    if (units.length === 0) {
      return [];
    }
    const images = await this.prisma.image.findMany({
      where: {
        imageableType: UNIT_MORPH_TYPE,
        imageableId: { in: units.map((unit) => unit.id) },
      },
      orderBy: { createdAt: 'asc' },
    });
    return units.map((unit) => ({
      ...unit,
      images: images.filter((image) => image.imageableId === unit.id),
    }));
  }
}
