import { calculateLine, calculateTotals } from './invoice-totals';

describe('calculateLine', () => {
  it('prices a plain line with VAT', () => {
    const line = calculateLine({
      count: 3,
      priceUnit: '10.00',
      vatPercent: 15,
    });
    expect(line.unitsPrice.toFixed(2)).toBe('30.00');
    expect(line.vat.toFixed(2)).toBe('4.50');
    expect(line.total.toFixed(2)).toBe('34.50');
  });

  it('applies a percent discount before VAT', () => {
    const line = calculateLine({
      count: 2,
      priceUnit: '50.00',
      discountValue: 10,
      discountType: 'percent',
      vatPercent: 15,
    });
    expect(line.discount.toFixed(2)).toBe('10.00');
    expect(line.priceAfterDiscount.toFixed(2)).toBe('90.00');
    expect(line.total.toFixed(2)).toBe('103.50');
  });

  it('never discounts more than the line is worth (fixed)', () => {
    const line = calculateLine({ count: 1, priceUnit: 20, discountValue: 50 });
    expect(line.discount.toFixed(2)).toBe('20.00');
    expect(line.total.toFixed(2)).toBe('0.00');
  });

  it('rounds each amount to 2 decimals, so totals equal the sum of the lines', () => {
    const a = calculateLine({ count: 3, priceUnit: '3.333', vatPercent: 15 });
    const b = calculateLine({ count: 1, priceUnit: '0.01', vatPercent: 15 });
    expect(a.unitsPrice.toFixed(2)).toBe('10.00');
    expect(b.vat.toFixed(2)).toBe('0.00');
    const totals = calculateTotals([a, b]);
    expect(totals.totalBalance.eq(a.total.plus(b.total))).toBe(true);
    expect(
      totals.totalTaxable.plus(totals.totalVat).eq(totals.totalBalance),
    ).toBe(true);
  });
});
