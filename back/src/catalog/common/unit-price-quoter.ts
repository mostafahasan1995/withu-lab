import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { trimDecimal } from './values';

/** Provider name of the quoter that prices a unit for a period. */
export const UNIT_PRICE_QUOTER = 'UNIT_PRICE_QUOTER';

/** The old `discount_price` object of a unit in listings and details. */
export interface UnitDiscountPrice {
  promotional_offer: number;
  long_term_offer: number;
  type_offer: string | null;
  value_offer: number | string;
  price_before_discount: number | string | null;
  price_after_discount: number | string | null;
  total: number | string | null;
  monthly_price: number | string | null;
  info_total: { withu_commission: number; more_info: Record<string, unknown> };
}

export interface QuoteRequest {
  unitId: string;
  /** Base price of the unit. */
  price: Decimal.Value | null;
  rentType: 'day' | 'hour';
  /** Period of the search (`Y-m-d` or `Y-m-d H:i:s`); null means "now" for one day or hour. */
  from: string | null;
  to: string | null;
}

/**
 * Prices a unit for a period (offers, long-stay discounts, commission, tax).
 * That calculation belongs to the reservations module, which replaces `BasePriceQuoter`
 * by providing `UNIT_PRICE_QUOTER`.
 */
export interface UnitPriceQuoter {
  quote(request: QuoteRequest): Promise<UnitDiscountPrice>;
}

/** Quote without discounts, commission or tax: the base price of the unit. */
@Injectable()
export class BasePriceQuoter implements UnitPriceQuoter {
  quote({ price }: QuoteRequest): Promise<UnitDiscountPrice> {
    const base = trimDecimal(price ?? 0);
    return Promise.resolve({
      promotional_offer: 0,
      long_term_offer: 0,
      type_offer: null,
      value_offer: 0,
      price_before_discount: base,
      price_after_discount: base,
      total: base,
      monthly_price: null,
      info_total: { withu_commission: 0, more_info: {} },
    });
  }
}
