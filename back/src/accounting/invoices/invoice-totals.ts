import Decimal from 'decimal.js';
import { MoneyInput, money, round2, sum } from '../../common/money';

export type DiscountKind = 'fixed' | 'percent';

export interface ProductLineInput {
  count: MoneyInput;
  priceUnit: MoneyInput;
  discountValue?: MoneyInput;
  /** Defaults to `fixed`, like the old code. */
  discountType?: DiscountKind;
  /** VAT rate in percent. */
  vatPercent?: MoneyInput;
}

export interface ProductLineAmounts {
  /** count x unit price. */
  unitsPrice: Decimal;
  discount: Decimal;
  /** Taxable amount. */
  priceAfterDiscount: Decimal;
  vat: Decimal;
  /** Price after discount plus VAT. */
  total: Decimal;
}

/**
 * Amounts of one invoice line. Every derived amount is rounded to 2 decimals (the column
 * scale), so the invoice totals are exactly the sum of what is stored on the lines.
 */
export function calculateLine(line: ProductLineInput): ProductLineAmounts {
  const unitsPrice = round2(money(line.count).times(money(line.priceUnit)));
  const discountValue = money(line.discountValue);
  let discount = money(0);
  if (discountValue.gt(0)) {
    discount =
      (line.discountType ?? 'fixed') === 'percent'
        ? round2(unitsPrice.times(discountValue).div(100))
        : Decimal.min(discountValue, unitsPrice);
  }
  const priceAfterDiscount = unitsPrice.minus(discount);
  const vatPercent = money(line.vatPercent);
  const vat = vatPercent.gt(0)
    ? round2(priceAfterDiscount.times(vatPercent).div(100))
    : money(0);
  return {
    unitsPrice,
    discount: round2(discount),
    priceAfterDiscount,
    vat,
    total: priceAfterDiscount.plus(vat),
  };
}

export interface InvoiceTotals {
  totalDiscount: Decimal;
  totalTaxable: Decimal;
  totalVat: Decimal;
  totalBalance: Decimal;
}

export function calculateTotals(
  amounts: readonly ProductLineAmounts[],
): InvoiceTotals {
  return {
    totalDiscount: sum(amounts.map((a) => a.discount)),
    totalTaxable: sum(amounts.map((a) => a.priceAfterDiscount)),
    totalVat: sum(amounts.map((a) => a.vat)),
    totalBalance: sum(amounts.map((a) => a.total)),
  };
}
