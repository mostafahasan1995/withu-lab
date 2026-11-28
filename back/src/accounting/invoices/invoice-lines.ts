import { Prisma } from '../../generated/prisma/client';
import { toMoneyString } from '../../common/money';
import type { InvoiceProductDto } from './dto/invoice.dto';
import {
  InvoiceTotals,
  ProductLineAmounts,
  calculateLine,
  calculateTotals,
} from './invoice-totals';

export interface PricedLine {
  input: InvoiceProductDto;
  amounts: ProductLineAmounts;
}

/** Prices every product line of a request. */
export const priceLines = (
  products: readonly InvoiceProductDto[],
): PricedLine[] =>
  products.map((input) => ({
    input,
    amounts: calculateLine({
      count: input.count,
      priceUnit: input.price_unit,
      discountValue: input.discount_value,
      discountType: input.discount_type ?? 'fixed',
      vatPercent: input.VAT_percent,
    }),
  }));

export const totalsOf = (lines: readonly PricedLine[]): InvoiceTotals =>
  calculateTotals(lines.map((line) => line.amounts));

/** Invoice columns for the totals; the unpaid balance starts as the whole total. */
export const totalsData = (totals: InvoiceTotals) => ({
  totalDiscount: totals.totalDiscount,
  totalTaxable: totals.totalTaxable,
  totalVat: totals.totalVat,
  totalBalance: totals.totalBalance,
  remainingBalance: totals.totalBalance,
});

/** The totals as the old response showed them (PHP floats). */
export const totalsResponse = (totals: InvoiceTotals) => ({
  total_discount: totals.totalDiscount.toNumber(),
  total_taxable: totals.totalTaxable.toNumber(),
  total_VAT: totals.totalVat.toNumber(),
  total_balance: totals.totalBalance.toNumber(),
});

/** `product_invoices` rows of an invoice. */
export const lineRows = (
  userId: string,
  invoiceId: string,
  lines: readonly PricedLine[],
): Prisma.ProductInvoiceCreateManyInput[] =>
  lines.map(({ input, amounts }) => ({
    invoiceId,
    userId,
    productId: input.product_id,
    categoryName: input.category_name ?? null,
    accountTreeId: input.account_tree_id ?? null,
    count: input.count,
    priceUnit: toMoneyString(input.price_unit),
    priceAllUnits: amounts.unitsPrice,
    discountValue: toMoneyString(input.discount_value),
    amountDiscountValue: amounts.discount,
    priceAfterDiscount: amounts.priceAfterDiscount,
    discountType: input.discount_type ?? 'fixed',
    taxId: input.tax_id ?? null,
    amountTax: amounts.vat,
    total: amounts.total,
  }));

/** Posting amounts of the priced lines (goods are booked at the taxable amount). */
export const postingLines = (lines: readonly PricedLine[]) =>
  lines.map(({ input, amounts }) => ({
    accountTreeId: input.account_tree_id,
    amount: amounts.priceAfterDiscount,
  }));
