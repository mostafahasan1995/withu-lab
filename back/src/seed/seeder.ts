import { hash } from 'bcryptjs';
import type { PrismaClient } from '../generated/prisma/client';
import {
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

/** Creates the rows that are missing. Running it again changes nothing but the admin password. */
export class Seeder {
  constructor(private readonly prisma: PrismaClient) {}

  async run(admin: { email: string; password: string }): Promise<void> {
    await this.seedAdmin(admin);
    await this.seedUnitSetup();
    await this.seedLookups();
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
    const types = await this.ensureNamed(UNIT_TYPES, prisma.unitType);
    const infos = await this.ensureNamed(UNIT_MAIN_INFOS, prisma.unitMainInfo);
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
    await this.ensureNamed(TYPE_HOSTINGS, prisma.typeHosting);
    await this.ensureNamed(RESERVATION_TYPES, prisma.reservationType);
    await this.ensureNamed(ENTRY_METHODS, prisma.entryMethod);
    await this.ensureNamed(PAYMENT_METHODS, prisma.paymentMethod);
    for (const { name, code } of LANGUAGES) {
      if (!(await prisma.languagesTranslation.findFirst({ where: { code } }))) {
        await prisma.languagesTranslation.create({ data: { name, code } });
      }
    }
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

interface NamedTable {
  findFirst(args: { where: { name: string } }): Promise<{ id: string } | null>;
  create(args: { data: { name: string } }): Promise<{ id: string }>;
}
