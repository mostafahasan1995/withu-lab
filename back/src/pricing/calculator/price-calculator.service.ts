import { Injectable } from '@nestjs/common';
import { problem } from '../../catalog/common/failures';
import type { Prisma } from '../../generated/prisma/client';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { EmptyPeriodError, calculatePrice } from '../engine/price-engine';
import type { Discount, PriceInput, RentKind } from '../engine/price-engine';
import { presentPrice } from '../engine/price-presenter';
import { PriceSnapshotService } from '../snapshot/price-snapshot.service';
import type { SnapshotOwner } from '../snapshot/price-snapshot.service';
import { AvailabilityService } from './availability.service';
import { PriceDataLoader } from './price-data.loader';
import type { ReservationPriceDto } from './reservation-price.dto';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const asDate = (text: string) => Date.parse(`${text.replace(' ', 'T')}Z`);

const invalid = (path: string, rule: string, fallback: string, args = {}) =>
  new ValidationFailedException([{ path, rule, args, fallback }]);

/** What a snapshot says about the units, offers, deals and coupon it used. */
export interface PriceRecheck {
  unavailableUnitIds: string[];
  /** Offers that are inactive, used up or out of their period. */
  unavailableOfferIds: string[];
  /** Deals that were switched off or have expired. */
  unavailableDealIds: string[];
  couponValid: boolean;
  /** True when nothing above is wrong. */
  ok: boolean;
}

/**
 * The reservation price: loads the data, runs the pure engine, saves a snapshot and
 * returns the old `CalculateTheReservationPrice` response.
 */
@Injectable()
export class PriceCalculator {
  constructor(
    private readonly loader: PriceDataLoader,
    private readonly snapshots: PriceSnapshotService,
    private readonly availability: AvailabilityService,
  ) {}

  /** The price of a booking request, saved as a snapshot bound to `owner` (null: anonymous). */
  async calculate(
    dto: ReservationPriceDto,
    owner: SnapshotOwner | null,
    now = new Date(),
  ): Promise<Record<string, unknown>> {
    return this.saveQuote(await this.priceOf(dto, now), owner, now);
  }

  /** Saves a price from `priceOf` as the snapshot a booking is made from. */
  async saveQuote(
    details: Record<string, unknown>,
    owner: SnapshotOwner | null,
    now = new Date(),
  ): Promise<Record<string, unknown>> {
    const id = await this.snapshots.save(details, owner, now);
    return { ...details, reservation_price_id: id };
  }

  /**
   * The price of a booking request (the old response without a snapshot). `coupon` replaces the
   * coupon lookup: an edited booking keeps the coupon it was booked with, even when that coupon
   * has no uses left (this booking used one) or its period is over.
   */
  async priceOf(
    dto: ReservationPriceDto,
    now = new Date(),
    coupon?: Discount | null,
  ): Promise<Record<string, unknown>> {
    this.checkDates(dto);
    await this.checkIds(dto);
    const loaded = await this.loader.load(
      dto.unit_ids,
      dto.additional_services ?? [],
      dto.status,
      now,
      { from: dto.from, to: dto.to },
    );
    const input: PriceInput = {
      rentType: dto.status,
      source: dto.reservation_source,
      from: dto.from,
      to: dto.to,
      taxRate: dto.tax_rate ?? false,
      units: loaded.units,
      coupon:
        coupon === undefined
          ? await this.couponOf(dto, loaded.lessorId, now)
          : coupon,
      ownerDiscount: this.ownerDiscount(dto),
      insurance: dto.insurance ?? loaded.insurance,
    };
    try {
      return presentPrice(calculatePrice(input), dto.code_coupon ?? null);
    } catch (error) {
      throw error instanceof EmptyPeriodError ? problem() : error;
    }
  }

  /**
   * Checks again, just before booking, that a snapshot is still good: units free, offers and
   * deals still active, coupon still usable. Pass the booking transaction as `tx` to read inside it.
   */
  async recheck(
    details: Record<string, unknown>,
    now = new Date(),
    tx?: Prisma.TransactionClient,
  ): Promise<PriceRecheck> {
    const rows = (details.details_unit_prices ?? []) as {
      unit_id: string;
      deal_id?: string | null;
      offer?: { id: string } | null;
    }[];
    const unitIds = rows.map((row) => row.unit_id);
    const rentType = details.rent_type as RentKind;
    const step = rentType === 'day' ? 86_400_000 : 3_600_000;
    const end = new Date(
      Date.parse(`${(details.to as string).replace(' ', 'T')}Z`) + step,
    );
    const to =
      rentType === 'day'
        ? end.toISOString().slice(0, 10)
        : end.toISOString().slice(0, 19).replace('T', ' ');
    const unavailableUnitIds = await this.availability.unavailableUnits(
      unitIds,
      rentType,
      details.from as string,
      to,
      tx,
    );
    const offerIds = rows.flatMap((row) => (row.offer ? [row.offer.id] : []));
    const dealIds = rows.flatMap((row) => (row.deal_id ? [row.deal_id] : []));
    const [offers, deals] = await this.loader.stillActive(
      offerIds,
      dealIds,
      now,
    );
    const unavailableOfferIds = offerIds.filter((id) => !offers.has(id));
    const unavailableDealIds = dealIds.filter((id) => !deals.has(id));
    const code = details.code_coupon as string | null;
    const lessorId = await this.loader.lessorOf(unitIds[0]);
    const couponValid =
      !code ||
      (!!lessorId && !!(await this.loader.usableCoupon(code, lessorId, now)));
    return {
      unavailableUnitIds,
      unavailableOfferIds,
      unavailableDealIds,
      couponValid,
      ok:
        !unavailableUnitIds.length &&
        !unavailableOfferIds.length &&
        !unavailableDealIds.length &&
        couponValid,
    };
  }

  private checkDates(dto: ReservationPriceDto): void {
    const day = dto.status === 'day';
    const pattern = day ? DATE : DATE_TIME;
    const format = day ? 'Y-m-d' : 'Y-m-d H:i:s';
    for (const field of ['from', 'to'] as const) {
      const value = dto[field];
      if (!pattern.test(value) || Number.isNaN(asDate(value))) {
        throw invalid(
          field,
          'date_format',
          `The ${field} does not match the format ${format}.`,
          { format },
        );
      }
    }
    if (asDate(dto.to) <= asDate(dto.from)) {
      throw invalid(
        'to',
        'after',
        'The to date/time must be after the from date/time.',
        { date: 'from' },
      );
    }
    if (
      dto.rent_discount_type === 'percent' &&
      (dto.rent_discount_value ?? 0) > 100
    ) {
      throw invalid(
        'rent_discount_value',
        'custom',
        'The rent discount must be less than or equal to 100 .',
      );
    }
  }

  private async checkIds(dto: ReservationPriceDto): Promise<void> {
    const units = await this.loader.existingUnitIds(dto.unit_ids);
    const badUnit = dto.unit_ids.findIndex((id) => !units.has(id));
    if (badUnit >= 0) {
      throw invalid(
        `unit_ids.${badUnit}`,
        'custom',
        'One or more unit IDs are invalid.',
      );
    }
    const wanted = dto.additional_services ?? [];
    const services = await this.loader.existingServiceIds(wanted);
    const badService = wanted.findIndex((id) => !services.has(id));
    if (badService >= 0) {
      throw invalid(
        `additional_services.${badService}`,
        'custom',
        'One or more additional services are invalid.',
      );
    }
  }

  private async couponOf(
    dto: ReservationPriceDto,
    lessorId: string | null,
    now: Date,
  ): Promise<Discount | null> {
    if (!dto.code_coupon) {
      return null;
    }
    const coupon = lessorId
      ? await this.loader.usableCoupon(dto.code_coupon, lessorId, now)
      : null;
    if (!coupon) {
      throw invalid(
        'code_coupon',
        'custom',
        'The selected coupon is no longer available.',
      );
    }
    return coupon;
  }

  private ownerDiscount(dto: ReservationPriceDto): Discount | null {
    return dto.rent_discount_type
      ? { type: dto.rent_discount_type, value: dto.rent_discount_value ?? 0 }
      : null;
  }
}
