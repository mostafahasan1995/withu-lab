import Decimal from 'decimal.js';
import type { ExchangeRate } from '../../generated/prisma/client';
import { dbDateTime, isoDate } from '../http/resource-format';

/** Old `DecimalCast:4`: 4 decimals, trailing zeros and a trailing dot removed. */
export function formatRate(rate: Decimal.Value): string {
  return new Decimal(rate)
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
    .toFixed(4)
    .replace(/0+$/, '')
    .replace(/\.$/, '');
}

/** Old `ExchangeRate` model as JSON. */
export function toExchangeRateResource(rate: ExchangeRate) {
  return {
    id: rate.id,
    base_currency: rate.baseCurrency,
    target_currency: rate.targetCurrency,
    country_target: rate.countryTarget,
    country_base: rate.countryBase,
    rate: formatRate(rate.rate.toString()),
    rate_updated_at: dbDateTime(rate.rateUpdatedAt),
    auto_update: rate.autoUpdate,
    created_at: isoDate(rate.createdAt),
    updated_at: isoDate(rate.updatedAt),
  };
}

export type ExchangeRateResource = ReturnType<typeof toExchangeRateResource>;
