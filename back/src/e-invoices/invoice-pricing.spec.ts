import {
  applyTotalDiscount,
  calculateInvoiceTotals,
  invoiceDiscount,
  paymentStatus,
} from './invoice-pricing';

const item = (price: number, quantity: number, taxPercent = 15) => ({
  price,
  quantity,
  taxPercent,
});

describe('calculateInvoiceTotals', () => {
  it('adds VAT to every line without a discount', () => {
    const totals = calculateInvoiceTotals([item(100, 2), item(50, 1)], 0, null);
    expect(totals.totalTaxable.toFixed(2)).toBe('250.00');
    expect(totals.totalVat.toFixed(2)).toBe('37.50');
    expect(totals.totalIncludingVat.toFixed(2)).toBe('287.50');
  });

  it('takes a percent discount off the lines before VAT', () => {
    const totals = calculateInvoiceTotals([item(100, 2)], 10, 'percent');
    expect(totals.totalTaxable.toFixed(2)).toBe('180.00');
    expect(totals.totalVat.toFixed(2)).toBe('27.00');
    expect(totals.totalIncludingVat.toFixed(2)).toBe('207.00');
  });

  it('splits a fixed discount over the lines and takes it off after VAT', () => {
    const totals = calculateInvoiceTotals(
      [item(100, 1), item(100, 1)],
      20,
      'fixed',
    );
    expect(totals.totalTaxable.toFixed(2)).toBe('200.00');
    expect(totals.totalVat.toFixed(2)).toBe('30.00');
    expect(totals.totalIncludingVat.toFixed(2)).toBe('210.00');
  });

  it('keeps cents exact where floats drift', () => {
    const totals = calculateInvoiceTotals([item(0.1, 3, 15)], 0, null);
    expect(totals.totalTaxable.toFixed(2)).toBe('0.30');
    expect(totals.totalIncludingVat.toFixed(2)).toBe('0.35');
  });

  it('treats an unknown tax as 0%', () => {
    const totals = calculateInvoiceTotals([item(10, 1, 0)], 0, null);
    expect(totals.totalVat.toFixed(2)).toBe('0.00');
  });
});

describe('applyTotalDiscount', () => {
  it('applies a percent discount', () => {
    const result = applyTotalDiscount(200, 10, 'percent');
    expect(result.discountAmount.toFixed(2)).toBe('20.00');
    expect(result.finalPriceAfterDiscount.toFixed(2)).toBe('180.00');
  });

  it('never takes more than the total with a fixed discount', () => {
    const result = applyTotalDiscount(50, 80, 'fixed');
    expect(result.discountAmount.toFixed(2)).toBe('50.00');
    expect(result.finalPriceAfterDiscount.toFixed(2)).toBe('0.00');
  });

  it('applies nothing without a valid type or value', () => {
    expect(applyTotalDiscount(50, 10, null).discountAmount.toFixed(2)).toBe(
      '0.00',
    );
    expect(applyTotalDiscount(50, 0, 'percent').discountAmount.toFixed(2)).toBe(
      '0.00',
    );
  });
});

describe('paymentStatus', () => {
  it('is paid, partially paid or unpaid by the amounts', () => {
    expect(paymentStatus([{ amount: '100' }, { amount: 50 }], 150)).toBe(
      'paid',
    );
    expect(paymentStatus([{ amount: 40 }], 150)).toBe('partiallyPaid');
    expect(paymentStatus([{ amount: 200 }], 150)).toBe('partiallyPaid');
    expect(paymentStatus([{}], 150)).toBe('unpaid');
  });
});

describe('invoiceDiscount', () => {
  it('is a percent of the taxable lines, or the fixed amount', () => {
    const lines = [item(100, 2), item(50, 1)];
    expect(invoiceDiscount(lines, 10, 'percent').toFixed(2)).toBe('25.00');
    expect(invoiceDiscount(lines, 12.345, 'fixed').toFixed(2)).toBe('12.35');
  });

  it('is 0 without a type or a positive value', () => {
    expect(invoiceDiscount([item(100, 1)], 10, null).toFixed(2)).toBe('0.00');
    expect(invoiceDiscount([item(100, 1)], 0, 'percent').toFixed(2)).toBe(
      '0.00',
    );
  });
});

describe('the owner coupon on an invoice', () => {
  const lines = [item(100, 2), item(50, 1)];

  it('a percent coupon comes off each line before the discount and VAT', () => {
    const coupon = { type: 'percent' as const, value: 10 };
    const totals = calculateInvoiceTotals(lines, 0, null, coupon);
    expect(totals.totalTaxable.toFixed(2)).toBe('225.00');
    expect(totals.totalVat.toFixed(2)).toBe('33.75');
    expect(totals.totalIncludingVat.toFixed(2)).toBe('258.75');
    expect(invoiceDiscount(lines, 0, null, coupon).toFixed(2)).toBe('25.00');
  });

  it('a fixed coupon is split equally over the lines, never below 0, then the invoice discount', () => {
    const coupon = { type: 'fixed' as const, value: 120 };
    // lines 200 and 50: 60 off each -> 140 and 0 (not -10)
    const totals = calculateInvoiceTotals(lines, 10, 'percent', coupon);
    expect(totals.totalTaxable.toFixed(2)).toBe('126.00');
    expect(totals.totalIncludingVat.toFixed(2)).toBe('144.90');
    // coupon 110 (60 + 50) and 10% of the 140 left
    expect(invoiceDiscount(lines, 10, 'percent', coupon).toFixed(2)).toBe(
      '124.00',
    );
  });

  it('changes nothing without a coupon', () => {
    expect(calculateInvoiceTotals(lines, 0, null, null)).toEqual(
      calculateInvoiceTotals(lines, 0, null),
    );
  });
});
