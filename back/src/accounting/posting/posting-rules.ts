import Decimal from 'decimal.js';
import { UnprocessableEntityException } from '@nestjs/common';
import { MoneyInput, money, round2, sum } from '../../common/money';
import type { JournalLineInput } from '../journals/journal-balance';

/** Accounts a business posts to; resolved per business (see `PostingAccounts`). */
export interface RoleAccounts {
  /** Customers owe us (settings key `debtors`). */
  debtors: string;
  /** Sales revenue (settings key `sales_service_revenue`). */
  salesRevenue: string;
  /** VAT payable; purchase VAT is netted against it (settings key `value_added_tax_payable`). */
  vatPayable: string;
  /** Suppliers we owe (account key `creditors`). */
  creditors: string;
  /** Default account for purchased goods without their own account (account key `inventory`). */
  inventory: string;
}

export type Role = keyof RoleAccounts;

/** The largest rounding gap between a document total and its parts that is absorbed silently. */
export const ROUNDING_TOLERANCE = new Decimal('0.01');

/**
 * Parts of a document must add up to its total. A gap of up to one halala (per-line VAT
 * rounding) is moved into the last part; a bigger gap means wrong data and is refused.
 */
export function settleParts(
  total: MoneyInput,
  parts: readonly MoneyInput[],
): Decimal[] {
  const rounded = parts.map(round2);
  const gap = round2(total).minus(sum(rounded));
  if (gap.abs().gt(ROUNDING_TOLERANCE)) {
    throw new UnprocessableEntityException(
      'accounting.posting_totals_mismatch',
    );
  }
  if (!gap.isZero() && rounded.length) {
    const last = rounded.length - 1;
    rounded[last] = rounded[last].plus(gap);
  }
  return rounded;
}

const line = (
  accountTreeId: string,
  side: 'debit' | 'credit',
  amount: MoneyInput,
  comment?: string,
): JournalLineInput => ({
  accountTreeId,
  debit: side === 'debit' ? amount : 0,
  credit: side === 'credit' ? amount : 0,
  comment,
});

/** Lines with a zero amount are left out. */
const nonZero = (lines: JournalLineInput[]) =>
  lines.filter(
    (entry) => !money(entry.debit).isZero() || !money(entry.credit).isZero(),
  );

export interface SalesAmounts {
  totalTaxable: MoneyInput;
  totalVat: MoneyInput;
  totalIncludingVat: MoneyInput;
}

/** Sales invoice: customers owe the total; revenue and VAT payable are credited. */
export function salesInvoiceLines(
  accounts: RoleAccounts,
  amounts: SalesAmounts,
): JournalLineInput[] {
  const [taxable, vat] = settleParts(amounts.totalIncludingVat, [
    amounts.totalTaxable,
    amounts.totalVat,
  ]);
  return nonZero([
    line(accounts.debtors, 'debit', round2(amounts.totalIncludingVat)),
    line(accounts.salesRevenue, 'credit', taxable),
    line(accounts.vatPayable, 'credit', vat),
  ]);
}

/** Credit note on a sales invoice: the mirror image of the sale. */
export function salesReturnLines(
  accounts: RoleAccounts,
  amounts: SalesAmounts,
): JournalLineInput[] {
  const [taxable, vat] = settleParts(amounts.totalIncludingVat, [
    amounts.totalTaxable,
    amounts.totalVat,
  ]);
  return nonZero([
    line(accounts.salesRevenue, 'debit', taxable),
    line(accounts.vatPayable, 'debit', vat),
    line(accounts.debtors, 'credit', round2(amounts.totalIncludingVat)),
  ]);
}

export interface PurchaseAmounts {
  /** Price after discount of each product line, with the line's own account (or the default). */
  lines: readonly { accountTreeId?: string | null; amount: MoneyInput }[];
  totalVat: MoneyInput;
  totalBalance: MoneyInput;
}

function purchaseParts(accounts: RoleAccounts, amounts: PurchaseAmounts) {
  const settled = settleParts(amounts.totalBalance, [
    ...amounts.lines.map((entry) => entry.amount),
    amounts.totalVat,
  ]);
  const vat = settled.pop() as Decimal;
  return {
    goods: amounts.lines.map((entry, index) => ({
      accountTreeId: entry.accountTreeId ?? accounts.inventory,
      amount: settled[index],
    })),
    vat,
    total: round2(amounts.totalBalance),
  };
}

/** Purchase invoice: goods and input VAT are debited, the supplier is credited the total. */
export function purchaseInvoiceLines(
  accounts: RoleAccounts,
  amounts: PurchaseAmounts,
): JournalLineInput[] {
  const { goods, vat, total } = purchaseParts(accounts, amounts);
  return nonZero([
    ...goods.map((entry) => line(entry.accountTreeId, 'debit', entry.amount)),
    line(accounts.vatPayable, 'debit', vat),
    line(accounts.creditors, 'credit', total),
  ]);
}

/** Returned purchase invoice: what we owe the supplier shrinks, goods and input VAT go back. */
export function purchaseReturnLines(
  accounts: RoleAccounts,
  amounts: PurchaseAmounts,
): JournalLineInput[] {
  const { goods, vat, total } = purchaseParts(accounts, amounts);
  return nonZero([
    line(accounts.creditors, 'debit', total),
    ...goods.map((entry) => line(entry.accountTreeId, 'credit', entry.amount)),
    line(accounts.vatPayable, 'credit', vat),
  ]);
}

/** Receipt voucher: money comes into `cashAccount`, the customer's debt falls. */
export function receiptVoucherLines(
  accounts: RoleAccounts,
  cashAccount: string,
  amount: MoneyInput,
): JournalLineInput[] {
  return [
    line(cashAccount, 'debit', amount),
    line(accounts.debtors, 'credit', amount),
  ];
}

/** Payment voucher and bill payment: the supplier's balance falls, money leaves `cashAccount`. */
export function paymentVoucherLines(
  accounts: RoleAccounts,
  cashAccount: string,
  amount: MoneyInput,
): JournalLineInput[] {
  return [
    line(accounts.creditors, 'debit', amount),
    line(cashAccount, 'credit', amount),
  ];
}
