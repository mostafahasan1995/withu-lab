import { toText } from '../common/values';
import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { toApiRow } from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import type { Prisma } from '../../generated/prisma/client';
import { RentType, WeekendDay } from '../../generated/prisma/client';
import { presentPrice, presentPriceLastWeek } from '../common/row-presenters';

/** A Prisma client or an open transaction. */
export type Db = Prisma.TransactionClient;

export interface MainInfoInput {
  id: string;
  count?: unknown;
}

export interface LongPriceInput {
  id: string;
  price: unknown;
}

export interface LastWeekPriceInput {
  day: string;
  price: unknown;
}

export interface NewServiceInput {
  name?: unknown;
  ide?: unknown;
  price?: unknown;
  required?: unknown;
}

/** `hour_price` of a request: undefined when not sent, null when sent empty (it clears the column). */
export function hourPriceValue(value: unknown): Decimal | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  return value === null || value === '' ? null : new Decimal(toText(value));
}

/** Link rows of a belongs-to-many save, as the old pivot models serialised. */
const link = (row: object) => toApiRow(row);

const toCount = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : 0;
};

const asBool = (value: unknown): boolean =>
  value === true || value === 1 || value === '1' || value === 'true';

/**
 * Writes of the parts of a unit (features, rules, main info, prices, services) shared by the
 * add wizard, the update wizard and the per-part update routes.
 * Every method takes the client so callers can run several of them in one transaction.
 */
@Injectable()
export class UnitParts {
  /** Ids that exist in `all_features` (the old `AllFeature::find($id)` skips the others). */
  private async existing(
    db: Db,
    model: 'allFeature' | 'unitMainDescription' | 'exception',
    ids: unknown[],
  ): Promise<string[]> {
    const valid = ids.filter(
      (id): id is string => typeof id === 'string' && isUuid(id),
    );
    const where = { id: { in: valid } };
    const rows =
      model === 'allFeature'
        ? await db.allFeature.findMany({ where, select: { id: true } })
        : model === 'unitMainDescription'
          ? await db.unitMainDescription.findMany({
              where,
              select: { id: true },
            })
          : await db.exception.findMany({ where, select: { id: true } });
    const found = new Set(rows.map((row) => row.id));
    return valid.filter((id) => found.has(id));
  }

  async addFeatures(db: Db, unitId: string, ids: unknown[]) {
    const featureIds = await this.existing(db, 'allFeature', ids);
    await db.allFeatureUnitPivot.createMany({
      data: featureIds.map((allFeatureId) => ({ allFeatureId, unitId })),
      skipDuplicates: true,
    });
    return this.featureLinks(db, unitId, featureIds);
  }

  async replaceFeatures(db: Db, unitId: string, ids: unknown[]) {
    await db.allFeatureUnitPivot.deleteMany({ where: { unitId } });
    return this.addFeatures(db, unitId, ids);
  }

  async clearFeatures(db: Db, unitId: string) {
    await db.allFeatureUnitPivot.deleteMany({ where: { unitId } });
  }

  private async featureLinks(db: Db, unitId: string, featureIds: string[]) {
    const rows = await db.allFeatureUnitPivot.findMany({
      where: { unitId, allFeatureId: { in: featureIds } },
    });
    return rows.map(link);
  }

  async addExceptions(db: Db, unitId: string, ids: unknown[]) {
    const found = await this.existing(db, 'exception', ids);
    if (found.length !== ids.length) {
      // Old `storeExceptionforUnit` stops at the first unknown id and answers null.
      return null;
    }
    await db.exceptionUnitPivot.createMany({
      data: found.map((exceptionId) => ({ exceptionId, unitId })),
      skipDuplicates: true,
    });
    const rows = await db.exceptionUnitPivot.findMany({
      where: { unitId, exceptionId: { in: found } },
    });
    return rows.map(link);
  }

  async replaceExceptions(db: Db, unitId: string, ids: unknown[]) {
    await this.clearExceptions(db, unitId);
    const found = await this.existing(db, 'exception', ids);
    await db.exceptionUnitPivot.createMany({
      data: found.map((exceptionId) => ({ exceptionId, unitId })),
      skipDuplicates: true,
    });
    const rows = await db.exceptionUnitPivot.findMany({
      where: { unitId, exceptionId: { in: found } },
    });
    return rows.map(link);
  }

  async clearExceptions(db: Db, unitId: string) {
    await db.exceptionUnitPivot.deleteMany({ where: { unitId } });
  }

  async addMainItems(db: Db, unitId: string, ids: unknown[]) {
    const found = await this.existing(db, 'unitMainDescription', ids);
    await db.unitMainDescreptionPivot.createMany({
      data: found.map((unitMainDescriptionId) => ({
        unitMainDescriptionId,
        unitId,
      })),
      skipDuplicates: true,
    });
    const rows = await db.unitMainDescreptionPivot.findMany({
      where: { unitId, unitMainDescriptionId: { in: found } },
    });
    return rows.map(link);
  }

  /** Replaces the main items; the answer is the last link created (`[]` when none), like the old code. */
  async replaceMainItems(db: Db, unitId: string, ids: unknown[]) {
    await this.clearMainItems(db, unitId);
    const links = await this.addMainItems(db, unitId, ids);
    return links.at(-1) ?? [];
  }

  async clearMainItems(db: Db, unitId: string) {
    await db.unitMainDescreptionPivot.deleteMany({ where: { unitId } });
  }

  /** `count` is read as is on add; the update path defaults it to 0. */
  async addMainInfos(
    db: Db,
    unitId: string,
    unitTypeId: string,
    items: MainInfoInput[],
  ) {
    const ids = items.map((item) => item.id).filter((id) => isUuid(id));
    const known = new Set(
      (
        await db.unitMainInfo.findMany({
          where: { id: { in: ids } },
          select: { id: true },
        })
      ).map((row) => row.id),
    );
    const rows = items
      .filter((item) => known.has(item.id))
      .map((item) => ({
        unitId,
        unitTypeId,
        unitMainInfoId: item.id,
        count: toCount(item.count),
      }));
    await db.unitMainInfoPivot.createMany({ data: rows, skipDuplicates: true });
    return db.unitMainInfoPivot.findMany({
      where: { unitId, unitMainInfoId: { in: [...known] } },
    });
  }

  async replaceMainInfos(
    db: Db,
    unitId: string,
    unitTypeId: string,
    items: MainInfoInput[],
  ) {
    await this.clearMainInfos(db, unitId);
    const links = await this.addMainInfos(db, unitId, unitTypeId, items);
    return links.length ? link(links[links.length - 1]) : [];
  }

  async clearMainInfos(db: Db, unitId: string) {
    await db.unitMainInfoPivot.deleteMany({ where: { unitId } });
  }

  /** One base price per unit; `hourPrice` undefined keeps the saved hour price, null clears it. */
  async upsertPrice(
    db: Db,
    unitId: string,
    price: unknown,
    type: string,
    hourPrice?: unknown,
  ) {
    const data = {
      price: new Decimal(String(price)),
      type: type as RentType,
      hourPrice: hourPriceValue(hourPrice),
    };
    const row = await db.price.upsert({
      where: { unitId },
      create: { ...data, unitId },
      update: data,
    });
    return presentPrice(row);
  }

  /** Weekend prices, one per day. */
  async upsertLastWeekPrices(
    db: Db,
    unitId: string,
    items: LastWeekPriceInput[],
  ) {
    const rows = [];
    for (const item of items) {
      const day = item.day as WeekendDay;
      const price = new Decimal(String(item.price));
      rows.push(
        await db.priceLastWeek.upsert({
          where: { unitId_day: { unitId, day } },
          create: { unitId, day, price },
          update: { price },
        }),
      );
    }
    return rows.map(presentPriceLastWeek);
  }

  /** Long-stay discounts. Answers null when a long price id does not exist (old behaviour). */
  async upsertLongPrices(db: Db, unitId: string, items: LongPriceInput[]) {
    const rows = [];
    for (const item of items) {
      const exists = isUuid(item.id)
        ? await db.longPrice.findUnique({ where: { id: item.id } })
        : null;
      if (!exists) {
        return null;
      }
      const price = new Decimal(String(item.price));
      rows.push(
        await db.longPriceUnitPivot.upsert({
          where: { longPriceId_unitId: { longPriceId: item.id, unitId } },
          create: { longPriceId: item.id, unitId, price },
          update: { price },
        }),
      );
    }
    return rows.map((row) => ({
      ...toApiRow(row),
      price: Number(row.price),
    }));
  }

  /** New services of the owner `ownerId`, linked to the unit. */
  async addNewServices(
    db: Db,
    ownerId: string,
    unitId: string,
    items: NewServiceInput[],
  ) {
    const ids: string[] = [];
    for (const item of items) {
      const service = await db.service.create({
        data: {
          name: item.name === undefined ? undefined : toText(item.name),
          ide: toCount(item.ide),
          price: new Decimal(toText(item.price ?? 0)),
          required: asBool(item.required),
          userId: ownerId,
        },
      });
      ids.push(service.id);
    }
    await this.addSelectedServices(db, unitId, ids);
  }

  async addSelectedServices(db: Db, unitId: string, serviceIds: string[]) {
    await db.unitServicePivot.createMany({
      data: serviceIds.map((serviceId) => ({ serviceId, unitId })),
      skipDuplicates: true,
    });
  }

  /** Replaces the services of a unit (the unit's links only; the service rows stay). */
  async replaceServices(
    db: Db,
    ownerId: string,
    unitId: string,
    items: NewServiceInput[],
  ) {
    await db.unitServicePivot.deleteMany({ where: { unitId } });
    await this.addNewServices(db, ownerId, unitId, items);
  }
}
