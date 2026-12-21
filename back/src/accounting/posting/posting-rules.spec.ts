import { UnprocessableEntityException } from '@nestjs/common';
import { sum } from '../../common/money';
import { normalizeBalancedLines } from '../journals/journal-balance';
import {
  RoleAccounts,
  paymentVoucherLines,
  purchaseInvoiceLines,
  purchaseReturnLines,
  receiptVoucherLines,
  salesInvoiceLines,
  salesReturnLines,
  settleParts,
  stockCountLines,
} from './posting-rules';

const accounts: RoleAccounts = {
  debtors: 'debtors',
  salesRevenue: 'revenue',
  vatPayable: 'vat',
  creditors: 'creditors',
  inventory: 'inventory',
};

const byAccount = (lines: ReturnType<typeof salesInvoiceLines>) =>
  Object.fromEntries(
    lines.map((l) => [
      l.accountTreeId,
      `${String(l.debit)}/${String(l.credit)}`.replace(/\.00/g, ''),
    ]),
  );

/** Every rule's output must be accepted by the balance check. */
const balanced = (lines: ReturnType<typeof salesInvoiceLines>) => {
  const normalized = normalizeBalancedLines(lines);
  expect(
    sum(normalized.map((l) => l.debit)).eq(
      sum(normalized.map((l) => l.credit)),
    ),
  ).toBe(true);
};

describe('settleParts', () => {
  it('moves a one halala gap into the last part', () => {
    expect(settleParts('115.00', ['100.00', '14.99']).map(String)).toEqual([
      '100',
      '15',
    ]);
  });

  it('refuses a bigger gap', () => {
    expect(() => settleParts('115.00', ['100.00', '14.00'])).toThrow(
      UnprocessableEntityException,
    );
  });
});

describe('sales rules', () => {
  const amounts = {
    totalTaxable: '100.00',
    totalVat: '15.00',
    totalIncludingVat: '115.00',
  };

  it('debits debtors and credits revenue and VAT', () => {
    const lines = salesInvoiceLines(accounts, amounts);
    expect(byAccount(lines)).toEqual({
      debtors: '115/0',
      revenue: '0/100',
      vat: '0/15',
    });
    balanced(lines);
  });

  it('leaves out the VAT line of a zero-VAT sale', () => {
    const lines = salesInvoiceLines(accounts, {
      totalTaxable: '50.00',
      totalVat: '0',
      totalIncludingVat: '50.00',
    });
    expect(lines.map((l) => l.accountTreeId)).toEqual(['debtors', 'revenue']);
  });

  it('absorbs a rounding gap in the VAT line and still balances', () => {
    const lines = salesInvoiceLines(accounts, {
      totalTaxable: '33.33',
      totalVat: '5.00',
      totalIncludingVat: '38.34',
    });
    expect(byAccount(lines).vat).toBe('0/5.01');
    balanced(lines);
  });

  it('mirrors the sale for a credit note', () => {
    const lines = salesReturnLines(accounts, amounts);
    expect(byAccount(lines)).toEqual({
      revenue: '100/0',
      vat: '15/0',
      debtors: '0/115',
    });
    balanced(lines);
  });
});

describe('purchase rules', () => {
  const amounts = {
    lines: [
      { accountTreeId: 'rent', amount: '60.00' },
      { accountTreeId: null, amount: '40.00' },
    ],
    totalVat: '15.00',
    totalBalance: '115.00',
  };

  it('debits goods and VAT, credits creditors', () => {
    const lines = purchaseInvoiceLines(accounts, amounts);
    expect(byAccount(lines)).toEqual({
      rent: '60/0',
      inventory: '40/0',
      vat: '15/0',
      creditors: '0/115',
    });
    balanced(lines);
  });

  it('reverses it for a returned invoice', () => {
    const lines = purchaseReturnLines(accounts, amounts);
    expect(byAccount(lines)).toEqual({
      creditors: '115/0',
      rent: '0/60',
      inventory: '0/40',
      vat: '0/15',
    });
    balanced(lines);
  });
});

describe('stock count rules', () => {
  const amounts = (excess: string, shortage: string) => ({
    revenueAccount: 'surplus',
    costAccount: 'shortageCost',
    excess,
    shortage,
  });
  const triple = (l: { accountTreeId: string; debit: unknown; credit: unknown }) =>
    `${l.accountTreeId}:${String(l.debit)}/${String(l.credit)}`.replace(
      /\.00/g,
      '',
    );

  it('debits inventory and credits revenue for a surplus', () => {
    const lines = stockCountLines('inventory', amounts('150.00', '0'));
    expect(lines.map(triple)).toEqual([
      'inventory:150/0',
      'surplus:0/150',
    ]);
    balanced(lines);
  });

  it('debits the cost account and credits inventory for a shortage', () => {
    const lines = stockCountLines('inventory', amounts('0', '70.00'));
    expect(lines.map(triple)).toEqual([
      'shortageCost:70/0',
      'inventory:0/70',
    ]);
    balanced(lines);
  });

  it('posts both sides and still balances when a count has surplus and shortage', () => {
    const lines = stockCountLines('inventory', amounts('150.00', '70.00'));
    expect(lines.map(triple)).toEqual([
      'inventory:150/0',
      'surplus:0/150',
      'shortageCost:70/0',
      'inventory:0/70',
    ]);
    balanced(lines);
  });

  it('posts nothing when there is no difference', () => {
    expect(stockCountLines('inventory', amounts('0', '0'))).toEqual([]);
  });
});

describe('vouchers', () => {
  it('a receipt moves money in and lowers what customers owe', () => {
    const lines = receiptVoucherLines(accounts, 'cash', '80.50');
    expect(byAccount(lines)).toEqual({ cash: '80.50/0', debtors: '0/80.50' });
    balanced(lines);
  });

  it('a payment lowers what is owed to suppliers and moves money out', () => {
    const lines = paymentVoucherLines(accounts, 'bank', '20.00');
    expect(byAccount(lines)).toEqual({ creditors: '20/0', bank: '0/20' });
    balanced(lines);
  });
});
