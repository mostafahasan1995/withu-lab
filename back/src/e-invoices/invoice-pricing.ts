import Decimal from 'decimal.js';
import { MoneyInput, money, round2, sum } from '../common/money';

export type DiscountType = 'fixed' | 'percent';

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
): InvoiceTotals {
  const count = Math.max(items.length, 1);
  let taxable = money(0);
  let vat = money(0);
  let total = money(0);

  for (const item of items) {
    const lineTaxable = money(item.price).times(money(item.quantity));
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
): Decimal {
  const value = money(discount);
  if (!discountType || !value.gt(0)) return money(0);
  if (discountType === 'fixed') return round2(value);
  const taxable = sum(
    items.map((item) => money(item.price).times(money(item.quantity))),
  );
  return round2(taxable.times(value).div(100));
}
