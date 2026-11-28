import {
  MoneyInput,
  money,
  round2,
  sum,
  toMoneyString,
} from '../../common/money';
import Decimal from 'decimal.js';
import type { UblLine, UblTaxSubtotal, UblTotals } from './types';

export interface RawLine {
  name: string;
  quantity: MoneyInput;
  price: MoneyInput;
  totalPrice: MoneyInput;
  taxPercent: MoneyInput;
  taxAmount: MoneyInput;
}

export function toUblLines(lines: readonly RawLine[]): UblLine[] {
  return lines.map((line, index) => ({
    id: String(index + 1),
    name: line.name,
    quantity: toMoneyString(line.quantity),
    unitPrice: toMoneyString(line.price),
    lineExtension: toMoneyString(line.totalPrice),
    taxPercent: toMoneyString(line.taxPercent),
    taxAmount: toMoneyString(line.taxAmount),
    lineTotal: toMoneyString(
      money(line.totalPrice).plus(money(line.taxAmount)),
    ),
  }));
}

/** Splits `amount` in proportion to `weights`; the last part takes the rounding remainder. */
function allocate(amount: Decimal, weights: Decimal[]): Decimal[] {
  const total = sum(weights);
  let left = amount;
  return weights.map((weight, index) => {
    const part =
      index === weights.length - 1 || total.isZero()
        ? left
        : round2(amount.times(weight).div(total));
    left = left.minus(part);
    return part;
  });
}

/**
 * Document totals that always add up, from the totals stored on the invoice:
 * the allowance is what makes lines + VAT equal the stored total, and it is spread over the
 * VAT rates in proportion to their lines. ZATCA-VERIFY: the old discount rules can give a VAT
 * that is not exactly rate x taxable for a fixed discount; ZATCA may answer with a warning.
 */
export function buildTotals(
  lines: readonly RawLine[],
  totalVat: MoneyInput,
  totalIncludingVat: MoneyInput,
): { totals: UblTotals; subtotals: UblTaxSubtotal[] } {
  const lineSum = round2(sum(lines.map((line) => line.totalPrice)));
  const vat = round2(totalVat);
  const total = round2(totalIncludingVat);
  const allowance = Decimal.max(lineSum.plus(vat).minus(total), 0);

  const groups = new Map<string, Decimal>();
  for (const line of lines) {
    const key = round2(line.taxPercent).toFixed(2);
    groups.set(key, (groups.get(key) ?? money(0)).plus(money(line.totalPrice)));
  }
  const percents = [...groups.keys()];
  const sums = percents.map((key) => groups.get(key) ?? money(0));
  const discounts = allocate(allowance, sums);
  const taxables = sums.map((value, i) => round2(value.minus(discounts[i])));
  const taxes = allocate(
    vat,
    taxables.map((value, i) => value.times(percents[i])),
  );

  return {
    totals: {
      lineExtension: toMoneyString(lineSum),
      allowance: toMoneyString(allowance),
      taxExclusive: toMoneyString(lineSum.minus(allowance)),
      taxInclusive: toMoneyString(lineSum.minus(allowance).plus(vat)),
      taxAmount: toMoneyString(vat),
      prepaid: '0.00',
      payable: toMoneyString(lineSum.minus(allowance).plus(vat)),
    },
    subtotals: percents.map((percent, i) => ({
      category: money(percent).gt(0) ? 'S' : 'Z',
      percent,
      taxable: toMoneyString(taxables[i]),
      tax: toMoneyString(taxes[i]),
    })),
  };
}
