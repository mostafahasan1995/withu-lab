import { Injectable } from '@nestjs/common';
import { toAppDateTime } from '../../common/serialization/app-time';
import type {
  QuoteRequest,
  UnitDiscountPrice,
  UnitPriceQuoter,
} from '../../catalog/common/unit-price-quoter';
import { PriceDataLoader } from '../calculator/price-data.loader';
import { calculatePrice } from '../engine/price-engine';
import type { PriceInput, RentKind } from '../engine/price-engine';
import { cut, presentPrice } from '../engine/price-presenter';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MONTH_DAYS = 30;

const isDateOnly = (text: string) => !text.includes(':');
const withTime = (text: string) =>
  isDateOnly(text) ? `${text} 00:00:00` : text;
const addMs = (text: string, ms: number) =>
  new Date(Date.parse(`${withTime(text).replace(' ', 'T')}Z`) + ms)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');

/** The period a list price is quoted for (old `UnitRepo::initializeDates`). */
export function quotePeriod(
  rentType: RentKind,
  from: string | null,
  to: string | null,
  now = new Date(),
): { from: string; to: string } {
  const current = toAppDateTime(now);
  const day = rentType === 'day';
  if ((from === null && to === null) || (from && isDateOnly(from) && !day)) {
    return day
      ? {
          from: current.slice(0, 10),
          to: toAppDateTime(new Date(now.getTime() + DAY_MS)).slice(0, 10),
        }
      : { from: current, to: toAppDateTime(new Date(now.getTime() + HOUR_MS)) };
  }
  const start = withTime(from ?? current);
  const end = withTime(to ?? addMs(start, DAY_MS));
  return day
    ? { from: start.slice(0, 10), to: end.slice(0, 10) }
    : { from: start, to: end };
}

/**
 * The `discount_price` of a unit in lists and details: the price engine for one unit
 * (WithU booking with VAT) over the searched period, or one night or hour when there is none.
 * Unlike the old code it does not save a price snapshot per listed unit.
 */
@Injectable()
export class EnginePriceQuoter implements UnitPriceQuoter {
  constructor(private readonly loader: PriceDataLoader) {}

  async quote(request: QuoteRequest): Promise<UnitDiscountPrice> {
    const period = quotePeriod(request.rentType, request.from, request.to);
    const loaded = await this.loader.load(
      [request.unitId],
      [],
      request.rentType,
      undefined,
      period,
    );
    const input: PriceInput = {
      rentType: request.rentType,
      source: 'with_u',
      ...period,
      taxRate: true,
      units: loaded.units,
      coupon: null,
      ownerDiscount: null,
      insurance: 0,
    };
    const result = calculatePrice(input);
    const details = presentPrice(result, null);
    const unit = result.units[0];
    return {
      promotional_offer: cut(unit.promotionalOffer),
      long_term_offer: cut(unit.longTermOffer),
      type_offer: unit.offer?.type ?? null,
      value_offer: unit.offer ? cut(unit.offer.value) : 0,
      price_before_discount: unit.first.beforePrice.toNumber(),
      price_after_discount: unit.first.afterPrice.toNumber(),
      total: cut(result.finalPrice),
      monthly_price: this.monthly(input),
      info_total: {
        withu_commission: cut(result.tenantCommissionAmount),
        more_info: details,
      },
    };
  }

  /** Price of 30 nights when the searched period is at least that long (day rent only). */
  private monthly(input: PriceInput): number | null {
    if (input.rentType !== 'day') {
      return null;
    }
    const days = Math.floor(
      (Date.parse(input.to) - Date.parse(input.from)) / DAY_MS,
    );
    if (days < MONTH_DAYS) {
      return null;
    }
    const to = new Date(Date.parse(input.from) + MONTH_DAYS * DAY_MS)
      .toISOString()
      .slice(0, 10);
    return cut(calculatePrice({ ...input, to }).finalPrice);
  }
}
