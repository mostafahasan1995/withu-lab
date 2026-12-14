import { Injectable } from '@nestjs/common';
import type Decimal from 'decimal.js';
import { dateColumn, localToday } from '../../catalog/common/app-days';
import { dateToString } from '../../catalog/common/values';
import { isUuid } from '../../common/validation/is-uuid';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  Discount,
  RentKind,
  UnitPricingInput,
} from '../engine/price-engine';

export const NEW_PROPERTY_PROMOTION_KEY = 'NEW_PROPERTY_PROMOTION';
/** The new-property promotion applies while the unit has had at most this many bookings. */
const PROMOTION_MAX_BOOKINGS = 2;

/**
 * Night or hour price of a unit: hour bookings take the hour price of a unit that rents by the
 * day and by the hour (`hour_price`); everything else takes `price`, as before.
 */
export function basePriceOf(
  price: {
    price: Decimal.Value | null;
    hourPrice: Decimal.Value | null;
  } | null,
  rentType: RentKind,
): Decimal.Value {
  const hour = rentType === 'hour' ? price?.hourPrice : null;
  return hour ?? price?.price ?? 0;
}

/**
 * Date prices (business calendar) replace `price` on their date, so they count for day bookings,
 * and for hour bookings only when those take `price` (the unit has no `hour_price`).
 */
export function datePricesApply(
  price: { hourPrice: Decimal.Value | null } | null,
  rentType: RentKind,
): boolean {
  return rentType === 'day' || (price?.hourPrice ?? null) === null;
}

/** The booked period (`Y-m-d` or `Y-m-d H:i:s`): only its date prices are read. */
export interface PricedPeriod {
  from: string;
  to: string;
}

export interface LoadedPricing {
  units: UnitPricingInput[];
  /** Lessor of the first unit: owner of the coupon and of the insurance terms. */
  lessorId: string | null;
  /** Insurance of the lessor's terms, for all units. */
  insurance: Decimal.Value;
}

/** Reads what the price engine needs from the database (no calculation happens here). */
/** A unit to price is gone (deleted, or never there) by the time its pricing data is read. */
export class UnitNotPriceableError extends Error {
  constructor(readonly unitId: string) {
    super(`Unit ${unitId} not found`);
  }
}

@Injectable()
export class PriceDataLoader {
  constructor(private readonly prisma: PrismaService) {}

  /** Units that exist and are not deleted, by id. */
  async existingUnitIds(ids: string[]): Promise<Set<string>> {
    const rows = await this.prisma.unit.findMany({
      where: { id: { in: ids.filter(isUuid) }, deletedAt: null },
      select: { id: true },
    });
    return new Set(rows.map((row) => row.id));
  }

  async existingServiceIds(ids: string[]): Promise<Set<string>> {
    const rows = await this.prisma.service.findMany({
      where: { id: { in: ids.filter(isUuid) } },
      select: { id: true },
    });
    return new Set(rows.map((row) => row.id));
  }

  /** The coupon of a lessor that can be used right now, or null. */
  async usableCoupon(
    code: string,
    lessorId: string,
    now = new Date(),
  ): Promise<(Discount & { id: string }) | null> {
    const today = dateColumn(localToday(now));
    const coupon = await this.prisma.coupon.findFirst({
      where: {
        userId: lessorId,
        code,
        status: 'active',
        from: { lte: today },
        to: { gte: today },
      },
    });
    return coupon && coupon.remainingUsage < coupon.numUsage
      ? { id: coupon.id, type: coupon.typeCoupon, value: coupon.valueCoupon }
      : null;
  }

  /** The lessor's coupon with this code, whatever its uses and period (an edited booking keeps it). */
  async couponByCode(
    code: string,
    lessorId: string,
  ): Promise<(Discount & { id: string }) | null> {
    const coupon = await this.prisma.coupon.findFirst({
      where: { userId: lessorId, code },
      orderBy: { createdAt: 'desc' },
    });
    return coupon
      ? { id: coupon.id, type: coupon.typeCoupon, value: coupon.valueCoupon }
      : null;
  }

  /** Offers (in their period, with uses left) and deals that are still on. */
  async stillActive(
    offerIds: string[],
    dealIds: string[],
    now = new Date(),
  ): Promise<[Set<string>, Set<string>]> {
    const today = dateColumn(localToday(now));
    const [offers, deals] = await Promise.all([
      this.prisma.offer.findMany({
        where: {
          id: { in: offerIds },
          status: 'active',
          from: { lte: today },
          to: { gte: today },
        },
      }),
      this.prisma.deal.findMany({
        where: {
          id: { in: dealIds },
          status: 'active',
          deletedAt: null,
          expireAt: { gt: now },
        },
        select: { id: true },
      }),
    ]);
    return [
      new Set(
        offers.filter((o) => o.remainingUsage < o.numUsage).map((o) => o.id),
      ),
      new Set(deals.map((d) => d.id)),
    ];
  }

  async lessorOf(unitId: string | undefined): Promise<string | null> {
    if (!unitId) {
      return null;
    }
    const unit = await this.prisma.unit.findUnique({
      where: { id: unitId },
      select: { property: { select: { userId: true } } },
    });
    return unit?.property?.userId ?? null;
  }

  async load(
    unitIds: string[],
    serviceIds: string[],
    rentType: RentKind,
    now = new Date(),
    period?: PricedPeriod,
  ): Promise<LoadedPricing> {
    const today = dateColumn(localToday(now));
    const rows = await this.prisma.unit.findMany({
      where: { id: { in: unitIds }, deletedAt: null },
      include: {
        property: { select: { userId: true } },
        price: true,
        priceLastWeek: true,
        dayPrices: period
          ? {
              where: {
                date: {
                  gte: dateColumn(period.from.slice(0, 10)),
                  lte: dateColumn(period.to.slice(0, 10)),
                },
              },
            }
          : true,
        longTimePrices: { include: { longPrice: true } },
        services: {
          include: { service: true },
          orderBy: { createdAt: 'asc' },
        },
        deals: {
          where: { status: 'active', deletedAt: null, expireAt: { gt: now } },
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
        offers: {
          where: { status: 'active', from: { lte: today }, to: { gte: today } },
          orderBy: { createdAt: 'asc' },
        },
        _count: { select: { reservedUnits: true } },
      },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const units = unitIds.map((id): UnitPricingInput => {
      const row = byId.get(id);
      if (!row) {
        throw new UnitNotPriceableError(id);
      }
      const offer = row.offers.find((o) => o.remainingUsage < o.numUsage);
      const hasPromotion = row.longTimePrices.some(
        (pivot) => pivot.longPrice?.key === NEW_PROPERTY_PROMOTION_KEY,
      );
      const chosen = new Set(serviceIds);
      const services = row.services
        .flatMap((pivot) => (pivot.service ? [pivot.service] : []))
        .filter((s) => s.required || chosen.has(s.id))
        .sort((a, b) => Number(b.required) - Number(a.required));
      return {
        unitId: row.id,
        title: row.title,
        deposit: row.deposit,
        basePrice: basePriceOf(row.price, rentType),
        weekendPrices: Object.fromEntries(
          row.priceLastWeek.map((p) => [p.day, p.price]),
        ),
        dayPrices: datePricesApply(row.price, rentType)
          ? Object.fromEntries(
              row.dayPrices.map((p) => [dateToString(p.date), p.price]),
            )
          : {},
        deal:
          rentType === 'day' && row.deals[0]
            ? { id: row.deals[0].id, price: row.deals[0].price }
            : null,
        newPropertyPromotion:
          hasPromotion && row._count.reservedUnits <= PROMOTION_MAX_BOOKINGS,
        longStay: row.longTimePrices
          .filter((pivot) => (pivot.longPrice?.numDay ?? 0) !== 0)
          .map((pivot) => ({
            numDay: pivot.longPrice?.numDay ?? 0,
            percent: pivot.price,
          })),
        offer: offer
          ? { id: offer.id, type: offer.typeOffer, value: offer.valueOffer }
          : null,
        services: services.map((s) => ({
          name: s.name,
          price: s.price,
          required: s.required,
        })),
      };
    });
    const lessorId = byId.get(unitIds[0])?.property?.userId ?? null;
    return {
      units,
      lessorId,
      insurance: await this.insuranceOf(lessorId, unitIds.length),
    };
  }

  async insuranceOf(
    lessorId: string | null,
    units: number,
  ): Promise<Decimal.Value> {
    if (!lessorId) {
      return 0;
    }
    const terms = await this.prisma.termsConditionsUser.findUnique({
      where: { userId: lessorId },
    });
    return terms?.insurance ? terms.insuranceValue.mul(units).toString() : 0;
  }
}
