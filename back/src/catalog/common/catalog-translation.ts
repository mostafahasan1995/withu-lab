import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  TranslationDispatcher,
  TranslationSources,
} from '../../infra/translation';
import { toApiRow } from '../../common/serialization/to-api-row';
import {
  presentCategory,
  presentFeature,
  presentMainInfo,
  presentType,
  presentTypeHosting,
} from './row-presenters';

/** Keys of the old `MainTranslationProcess` (plural of the model class name). */
export const TRANSLATION_KEYS = {
  categories: 'UnitCategories',
  types: 'UnitTypes',
  features: 'AllFeatures',
  mainInfos: 'UnitMainInfos',
  // No admin routes change these two; the seed writes their Arabic names.
  hostings: 'TypeHostings',
  entryMethods: 'EntryMethods',
  units: 'Units',
  properties: 'Properties',
  locations: 'PropertyLocations',
} as const;

/**
 * Registers what the catalog translates and queues the jobs, like the old observers:
 * lookups (whole table into `temp_data`) and unit, property and location texts (per row, into a JSON file).
 */
@Injectable()
export class CatalogTranslation implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sources: TranslationSources,
    private readonly dispatcher: TranslationDispatcher,
  ) {}

  onModuleInit(): void {
    const { prisma } = this;
    this.constants(
      TRANSLATION_KEYS.categories,
      ['name', 'description'],
      async () => (await prisma.unitCategory.findMany()).map(presentCategory),
    );
    this.constants(TRANSLATION_KEYS.types, ['name', 'description'], async () =>
      (await prisma.unitType.findMany()).map(presentType),
    );
    this.constants(
      TRANSLATION_KEYS.features,
      ['name', 'description'],
      async () => (await prisma.allFeature.findMany()).map(presentFeature),
    );
    this.constants(TRANSLATION_KEYS.mainInfos, ['name'], async () =>
      (await prisma.unitMainInfo.findMany()).map(presentMainInfo),
    );
    this.constants(TRANSLATION_KEYS.hostings, ['name'], async () =>
      (await prisma.typeHosting.findMany()).map(presentTypeHosting),
    );
    this.constants(TRANSLATION_KEYS.entryMethods, ['name'], async () =>
      (await prisma.entryMethod.findMany()).map((row) => toApiRow(row)),
    );

    this.sources.register({
      key: TRANSLATION_KEYS.units,
      attributes: ['description', 'house_rules', 'title'],
      loadAll: () => Promise.resolve([]),
      loadOne: async (id) => {
        const row = await prisma.unit.findUnique({ where: { id } });
        return (
          row &&
          toRow(row.id, row.translateFilePath, {
            description: row.description,
            house_rules: row.houseRules,
            title: row.title,
          })
        );
      },
      saveFilePath: async (id, translateFilePath) => {
        await prisma.unit.update({
          where: { id },
          data: { translateFilePath },
        });
      },
    });
    this.sources.register({
      key: TRANSLATION_KEYS.properties,
      attributes: ['description', 'name'],
      loadAll: () => Promise.resolve([]),
      loadOne: async (id) => {
        const row = await prisma.property.findUnique({ where: { id } });
        return (
          row &&
          toRow(row.id, row.translateFilePath, {
            description: row.description,
            name: row.name,
          })
        );
      },
      saveFilePath: async (id, translateFilePath) => {
        await prisma.property.update({
          where: { id },
          data: { translateFilePath },
        });
      },
    });
    this.sources.register({
      key: TRANSLATION_KEYS.locations,
      attributes: ['city', 'street', 'neighborhood'],
      loadAll: () => Promise.resolve([]),
      loadOne: async (id) => {
        const row = await prisma.propertyLocation.findUnique({ where: { id } });
        return (
          row &&
          toRow(row.id, row.translateFilePath, {
            city: row.city,
            street: row.street,
            neighborhood: row.neighborhood,
          })
        );
      },
      saveFilePath: async (id, translateFilePath) => {
        await prisma.propertyLocation.update({
          where: { id },
          data: { translateFilePath },
        });
      },
      // A city of the cities table keeps the English name the admin gave it (جدة is not "grandmother").
      knownTexts: async (values, lang): Promise<Record<string, string>> => {
        const city = typeof values.city === 'string' ? values.city.trim() : '';
        if (lang !== 'en' || city === '') {
          return {};
        }
        const known = await prisma.city.findFirst({
          where: {
            name: { equals: city, mode: 'insensitive' },
            nameEn: { not: null },
            deletedAt: null,
          },
          select: { nameEn: true },
        });
        return known?.nameEn ? { city: known.nameEn } : {};
      },
    });
  }

  /** A lookup row was created, updated or deleted: translate the whole table. */
  lookupChanged(key: keyof typeof TRANSLATION_KEYS): Promise<void> {
    return this.dispatcher.constants(TRANSLATION_KEYS[key]);
  }

  /** A unit was created or updated. */
  unitChanged(id: string): Promise<void> {
    return this.dispatcher.content(TRANSLATION_KEYS.units, id);
  }

  propertyChanged(id: string): Promise<void> {
    return this.dispatcher.content(TRANSLATION_KEYS.properties, id);
  }

  locationChanged(id: string): Promise<void> {
    return this.dispatcher.content(TRANSLATION_KEYS.locations, id);
  }

  private constants(
    key: string,
    attributes: string[],
    loadAll: () => Promise<Record<string, unknown>[]>,
  ): void {
    this.sources.register({ key, attributes, loadAll });
  }
}

function toRow(
  id: string,
  translateFilePath: string | null,
  values: Record<string, unknown>,
) {
  return { id, translateFilePath, values };
}
