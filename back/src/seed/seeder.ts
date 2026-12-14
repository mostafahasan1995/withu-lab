import { hash } from 'bcryptjs';
import {
  presentCategory,
  presentFeature,
  presentMainInfo,
  presentType,
  presentTypeHosting,
} from '../catalog/common/row-presenters';
import { toApiRow } from '../common/serialization/to-api-row';
import type { Prisma, PrismaClient } from '../generated/prisma/client';
import {
  CITY_NAMES,
  ENTRY_METHODS,
  EXCEPTIONS,
  FEATURES,
  LANGUAGES,
  PAYMENT_METHODS,
  RESERVATION_TYPES,
  TYPE_HOSTINGS,
  UNIT_CATEGORIES,
  UNIT_MAIN_INFOS,
  UNIT_TYPES,
} from './reference-data';

const PASSWORD_ROUNDS = 10;

type Row = Record<string, unknown>;

/** A seeded lookup row: stored `name` (and `type` for features), and its Arabic name. */
interface Named {
  name: string;
  ar: string;
  type?: string;
}

/**
 * Creates the rows that are missing and fills in the known translations. Running it again
 * changes nothing but the admin password.
 */
export class Seeder {
  constructor(private readonly prisma: PrismaClient) {}

  async run(admin: { email: string; password: string }): Promise<void> {
    await this.seedAdmin(admin);
    await this.seedUnitSetup();
    await this.seedLookups();
    await this.runNames();
  }

  /**
   * Only the names (`npm run seed:names`): the Arabic names of the lookups that exist and the
   * English names of the known cities. No admin, no new rows, safe to run again on a shared
   * server.
   */
  async runNames(): Promise<void> {
    await this.seedArabicNames();
    await this.seedCityNames();
  }

  private async seedAdmin({
    email,
    password,
  }: {
    email: string;
    password: string;
  }): Promise<void> {
    const hashed = await hash(password, PASSWORD_ROUNDS);
    await this.prisma.admin.upsert({
      where: { email },
      create: { name: 'Admin', email, password: hashed },
      update: { password: hashed },
    });
  }

  private async seedUnitSetup(): Promise<void> {
    const { prisma } = this;
    for (const { name, address } of UNIT_CATEGORIES) {
      if (!(await prisma.unitCategory.findFirst({ where: { name } }))) {
        await prisma.unitCategory.create({ data: { name, address } });
      }
    }
    const types = await this.ensureNamed(
      UNIT_TYPES.map((type) => type.name),
      prisma.unitType,
    );
    const infos = await this.ensureNamed(
      UNIT_MAIN_INFOS.map((info) => info.name),
      prisma.unitMainInfo,
    );
    for (const unitTypeId of types) {
      for (const unitMainInfoId of infos) {
        await prisma.unitTypeUnitMainInfoPivot.upsert({
          where: { unitTypeId_unitMainInfoId: { unitTypeId, unitMainInfoId } },
          create: { unitTypeId, unitMainInfoId },
          update: {},
        });
      }
    }
    for (const { name, type } of FEATURES) {
      if (!(await prisma.allFeature.findFirst({ where: { name, type } }))) {
        await prisma.allFeature.create({ data: { name, type } });
      }
    }
    for (const title of EXCEPTIONS) {
      if (!(await prisma.exception.findFirst({ where: { title } }))) {
        await prisma.exception.create({ data: { title } });
      }
    }
  }

  private async seedLookups(): Promise<void> {
    const { prisma } = this;
    await this.ensureNamed(
      TYPE_HOSTINGS.map((hosting) => hosting.name),
      prisma.typeHosting,
    );
    await this.ensureNamed(RESERVATION_TYPES, prisma.reservationType);
    await this.ensureNamed(
      ENTRY_METHODS.map((method) => method.name),
      prisma.entryMethod,
    );
    await this.ensureNamed(PAYMENT_METHODS, prisma.paymentMethod);
    for (const { name, code } of LANGUAGES) {
      if (!(await prisma.languagesTranslation.findFirst({ where: { code } }))) {
        await prisma.languagesTranslation.create({ data: { name, code } });
      }
    }
  }

  /**
   * Arabic names of the seeded lookups, where the API reads them for `lang: ar`: the rows the
   * translation job keeps in temp_data `<Key>.ar` (keys of `CatalogTranslation`). The job writes
   * them only when an admin changes a lookup, so seeded rows had none and Arabic pages showed
   * "Chalet" or "Wi-Fi". Every row of the table is written (the API reads only these rows);
   * a row the seed does not know keeps its current translation. English is the stored name.
   */
  private async seedArabicNames(): Promise<void> {
    const { prisma } = this;
    await this.saveArabic(
      'UnitCategories',
      (await prisma.unitCategory.findMany()).map(presentCategory),
      UNIT_CATEGORIES,
    );
    await this.saveArabic(
      'UnitTypes',
      (await prisma.unitType.findMany()).map(presentType),
      UNIT_TYPES,
    );
    await this.saveArabic(
      'AllFeatures',
      (await prisma.allFeature.findMany()).map(presentFeature),
      FEATURES,
    );
    await this.saveArabic(
      'UnitMainInfos',
      (await prisma.unitMainInfo.findMany()).map(presentMainInfo),
      UNIT_MAIN_INFOS,
    );
    await this.saveArabic(
      'TypeHostings',
      (await prisma.typeHosting.findMany()).map(presentTypeHosting),
      TYPE_HOSTINGS,
    );
    await this.saveArabic(
      'EntryMethods',
      (await prisma.entryMethod.findMany()).map((row) => toApiRow(row)),
      ENTRY_METHODS,
    );
  }

  private async saveArabic(
    key: string,
    rows: Row[],
    seeded: readonly Named[],
  ): Promise<void> {
    const tempKey = `${key}.ar`;
    const current = await this.prisma.tempData.findFirst({
      where: { key: tempKey },
    });
    const before = Array.isArray(current?.data) ? (current.data as Row[]) : [];
    const data = rows.map((row) => {
      const known = seeded.find(
        (item) =>
          item.name === row.name &&
          (item.type === undefined || item.type === row.type),
      );
      const old = before.find((item) => item.id === row.id);
      return {
        ...row,
        ...(old && 'name' in old && { name: old.name }),
        ...(old && 'description' in old && { description: old.description }),
        ...(known && { name: known.ar }),
      };
    });
    await this.prisma.$transaction([
      this.prisma.tempData.deleteMany({ where: { key: tempKey } }),
      this.prisma.tempData.create({
        data: { key: tempKey, data: toJson(data) },
      }),
    ]);
  }

  /**
   * English names of the common Saudi cities, for a city stored under its Arabic name that has
   * none (a name an admin set stays). The English city list the API serves (`Cities.en`, machine
   * translated before) gets them too; from now on the translation job uses them itself.
   */
  private async seedCityNames(): Promise<void> {
    const { prisma } = this;
    for (const { ar, en } of CITY_NAMES) {
      await prisma.city.updateMany({
        where: { name: ar, nameEn: null },
        data: { nameEn: en },
      });
    }
    const stored = await prisma.tempData.findFirst({
      where: { key: 'Cities.en' },
    });
    if (!stored || !Array.isArray(stored.data)) {
      return;
    }
    const english = new Map(
      (
        await prisma.city.findMany({
          where: { deletedAt: null, nameEn: { not: null } },
          select: { id: true, nameEn: true },
        })
      ).map((city) => [city.id, city.nameEn]),
    );
    const rows = (stored.data as Row[]).map((row) => {
      const name = english.get(String(row.id));
      return name ? { ...row, name, name_en: name } : row;
    });
    await prisma.tempData.update({
      where: { id: stored.id },
      data: { data: toJson(rows) },
    });
  }

  /** Creates the missing rows of a table that only has a `name`; returns the ids of all of them. */
  private async ensureNamed(
    names: readonly string[],
    table: NamedTable,
  ): Promise<string[]> {
    const ids: string[] = [];
    for (const name of names) {
      const row =
        (await table.findFirst({ where: { name } })) ??
        (await table.create({ data: { name } }));
      ids.push(row.id);
    }
    return ids;
  }
}

/** Dates and decimals of a row become plain JSON, as the translation job stores them. */
function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

interface NamedTable {
  findFirst(args: { where: { name: string } }): Promise<{ id: string } | null>;
  create(args: { data: { name: string } }): Promise<{ id: string }>;
}
