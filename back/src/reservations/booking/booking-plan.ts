import Decimal from 'decimal.js';
import { money, sum } from '../../common/money';
import {
  bookingWindow,
  type BookingWindow,
  type RentKind,
} from '../common/booking-window';

export type ReservationSource = 'with_u' | 'reception';

interface UnitPriceLine {
  unit_id: string;
  deal_id?: string | null;
  offer?: { id: string } | null;
  num_days?: number;
  num_hours?: number;
  deposit?: number;
}

/** What a booking needs from its price snapshot, read once and typed. */
export interface BookingPlan {
  rentType: RentKind;
  source: ReservationSource;
  window: BookingWindow;
  unitIds: string[];
  offerIds: string[];
  dealIds: string[];
  couponCode: string | null;
  numDays: number;
  numHours: number;
  finalPrice: Decimal;
  totalPrice: Decimal;
  finalUnitPrice: Decimal;
  partialAmount: Decimal;
  /** Deposit of the first unit; a deposit payment is allowed only when it is above zero. */
  deposit: Decimal;
  lessorDiscount: { type: 'fixed' | 'percent'; value: number } | null;
  details: Record<string, unknown>;
}

/** Reads a price snapshot. Null when it is not a usable quote (no units or bad dates). */
export function planBooking(
  details: Record<string, unknown>,
): BookingPlan | null {
  const lines = (details.details_unit_prices ?? []) as UnitPriceLine[];
  const rentType = details.rent_type as RentKind;
  const source = details.reservation_source as ReservationSource;
  const window =
    typeof details.from === 'string' && typeof details.to === 'string'
      ? bookingWindow(rentType, details.from, details.to)
      : null;
  if (!lines.length || !window || !['day', 'hour'].includes(rentType)) {
    return null;
  }
  const count = (key: 'num_days' | 'num_hours') =>
    sum(lines.map((line) => line[key] ?? 0)).toNumber();
  return {
    rentType,
    source,
    window,
    unitIds: lines.map((line) => line.unit_id),
    offerIds: lines.flatMap((line) => (line.offer ? [line.offer.id] : [])),
    dealIds: lines.flatMap((line) => (line.deal_id ? [line.deal_id] : [])),
    couponCode: (details.code_coupon as string | null) ?? null,
    numDays: rentType === 'day' ? count('num_days') : 0,
    numHours: rentType === 'hour' ? count('num_hours') : 0,
    finalPrice: money(details.final_price as number),
    totalPrice: money(details.total_price as number),
    finalUnitPrice: money(details.final_unit_price as number),
    partialAmount: money(details.partial_amount as number),
    deposit: money(lines[0].deposit),
    lessorDiscount:
      (details.lessor_discount_details as BookingPlan['lessorDiscount']) ??
      null,
    details,
  };
}

/** What the tenant pays online now: nothing for a request, the deposit or the full price otherwise. */
export function onlineAmount(
  plan: BookingPlan,
  receivedAmountTenant: number | undefined,
): Decimal {
  if (receivedAmountTenant === 2) return plan.finalPrice;
  if (receivedAmountTenant === 1) return plan.partialAmount;
  return money(0);
}
