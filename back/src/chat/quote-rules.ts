import { ORDINARY_MORPH_TYPE } from '../common/morph-types';

/** The fields of a `reservation_prices` row that decide whether a chat may use it. */
export interface QuoteSnapshot {
  ownerId: string | null;
  ownerType: string | null;
  expiresAt: Date;
  priceDetails: unknown;
}

/**
 * A tenant may attach a price quote to a chat when it is not expired and is either
 * anonymous or the tenant's own, and (if it names its unit) it is a quote for that unit.
 */
export function canAttachQuote(
  quote: QuoteSnapshot,
  tenantId: string,
  unitId: string,
  now: Date,
): boolean {
  const ownedByTenant =
    quote.ownerId === tenantId && quote.ownerType === ORDINARY_MORPH_TYPE;
  const unowned = quote.ownerId === null && quote.ownerType === null;
  const quotedUnit = firstQuotedUnit(quote.priceDetails);
  return (
    quote.expiresAt > now &&
    (unowned || ownedByTenant) &&
    (quotedUnit === undefined || quotedUnit === unitId)
  );
}

function firstQuotedUnit(details: unknown): string | undefined {
  const prices = (details as { details_unit_prices?: unknown } | null)
    ?.details_unit_prices;
  const unit = Array.isArray(prices)
    ? (prices[0] as { unit_id?: unknown } | undefined)?.unit_id
    : undefined;
  return typeof unit === 'string' ? unit : undefined;
}

/** `from` and `to` of the quote, as the text the pricing module stored. */
export function quotedDates(details: unknown): { from?: string; to?: string } {
  const { from, to } = (details ?? {}) as { from?: unknown; to?: unknown };
  return {
    from: typeof from === 'string' ? from : undefined,
    to: typeof to === 'string' ? to : undefined,
  };
}
