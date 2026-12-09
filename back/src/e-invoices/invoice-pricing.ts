import Decimal from 'decimal.js';
import { MoneyInput, money, round2, sum } from '../common/money';

export type DiscountType = 'fixed' | 'percent';

/** The owner's coupon on an invoice (its `type_coupon` and `value_coupon`). */
export interface InvoiceCoupon {
  type: DiscountType;
  value: MoneyInput;
}

/**
 * A line's taxable amount after the coupon, the way the booking price engine applies one: a
 * percent coupon comes off each line, a fixed one is split equally over the lines; a line never
 * goes below 0. The coupon applies before the invoice's own discount and VAT.
 */
function couponedBase(
  item: PricedItem,
  coupon: InvoiceCoupon | null,
  count: number,
): Decimal {
  const base = money(item.price).times(money(item.quantity));
  if (!coupon || !money(coupon.value).gt(0)) return base;
  const after =
    coupon.type === 'percent'
      ? base.minus(base.times(money(coupon.value)).div(100))
      : base.minus(money(coupon.value).div(count));
  return Decimal.max(after, 0);
}

export interface PricedItem {
  /** Unit price: the product's selling price, or the price sent with the line. */
  price: MoneyInput;
  quantity: MoneyInput;
  /** VAT percent of the line's tax (0 when the tax is unknown). */
  taxPercent: MoneyInput;
}

export interface InvoiceTotals {
  totalTaxable: Decimal;
  totalVat: Decimal;
  totalIncludingVat: Decimal;
}

/**
 * Totals of a sales invoice, as the old `CalculatePriceInvoice::calculatePriceItems` computed them.
 * - percent (or no) discount: taken off each line before VAT.
 * - fixed discount: split evenly over the lines and taken off after VAT (the taxable total and the VAT
 *   stay those of the undiscounted lines).
 */
export function calculateInvoiceTotals(
  items: readonly PricedItem[],
  discount: MoneyInput,
  discountType: DiscountType | null,
  coupon: InvoiceCoupon | null = null,
): InvoiceTotals {
  const count = Math.max(items.length, 1);
  let taxable = money(0);
  let vat = money(0);
  let total = money(0);

  for (const item of items) {
    const lineTaxable = couponedBase(item, coupon, count);
    const rate = money(item.taxPercent).div(100);
    if (discountType === 'fixed') {
      const share = money(discount).div(count);
      taxable = taxable.plus(lineTaxable);
      vat = vat.plus(lineTaxable.times(rate));
      total = total.plus(
        lineTaxable.plus(lineTaxable.times(rate)).minus(share),
      );
    } else {
      const net =
        discountType === 'percent'
          ? lineTaxable.minus(lineTaxable.times(money(discount).div(100)))
          : lineTaxable;
      taxable = taxable.plus(net);
      vat = vat.plus(net.times(rate));
      total = total.plus(net.plus(net.times(rate)));
    }
  }
  return {
    totalTaxable: round2(taxable),
    totalVat: round2(vat),
    totalIncludingVat: round2(total),
  };
}

export interface DiscountedTotal {
  discountAmount: Decimal;
  finalPriceAfterDiscount: Decimal;
}

/** Old `calculatePriceAfterDiscount`: the credit note's discount (a fixed one never exceeds the total). */
export function applyTotalDiscount(
  total: MoneyInput,
  discount: MoneyInput,
  discountType: DiscountType | null,
): DiscountedTotal {
  const value = money(discount);
  let amount = money(0);
  if (value.gt(0)) {
    if (discountType === 'percent') {
      amount = money(total).times(value).div(100);
    } else if (discountType === 'fixed') {
      amount = Decimal.min(value, money(total));
    }
  }
  return {
    discountAmount: round2(amount),
    finalPriceAfterDiscount: round2(money(total).minus(amount)),
  };
}

export type PaymentStatus = 'paid' | 'partiallyPaid' | 'unpaid';

/** Status of a new invoice from the amounts of its payment lines. */
export function paymentStatus(
  payments: ReadonlyArray<{ amount?: MoneyInput }>,
  total: MoneyInput,
): PaymentStatus {
  const paid = sum(payments.map((payment) => payment.amount));
  if (paid.eq(money(total))) return 'paid';
  return paid.gt(0) ? 'partiallyPaid' : 'unpaid';
}

/**
 * Amount a sales invoice's discount takes off (`total_discount`): a percent of the lines'
 * taxable total, or the fixed amount (taken after VAT, see `calculateInvoiceTotals`).
 */
export function invoiceDiscount(
  items: readonly PricedItem[],
  discount: MoneyInput,
  discountType: DiscountType | null,
  coupon: InvoiceCoupon | null = null,
): Decimal {
  const count = Math.max(items.length, 1);
  const gross = sum(
    items.map((item) => money(item.price).times(money(item.quantity))),
  );
  const afterCoupon = sum(
    items.map((item) => couponedBase(item, coupon, count)),
  );
  const value = money(discount);
  let own = money(0);
  if (discountType === 'fixed' && value.gt(0)) own = value;
  if (discountType === 'percent' && value.gt(0)) {
    own = afterCoupon.times(value).div(100);
  }
  return round2(gross.minus(afterCoupon).plus(own));
}
