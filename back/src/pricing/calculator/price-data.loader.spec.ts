import { basePriceOf, datePricesApply } from './price-data.loader';

describe('base price of a unit', () => {
  const both = { price: '400', hourPrice: '60' };

  it('takes the hour price for hour bookings when the unit has one', () => {
    expect(basePriceOf(both, 'hour')).toBe('60');
    expect(basePriceOf(both, 'day')).toBe('400');
  });

  it('keeps the old price when there is no hour price', () => {
    const one = { price: '50', hourPrice: null };
    expect(basePriceOf(one, 'hour')).toBe('50');
    expect(basePriceOf(one, 'day')).toBe('50');
  });

  it('is 0 without a price row', () => {
    expect(basePriceOf(null, 'hour')).toBe(0);
    expect(basePriceOf({ price: null, hourPrice: null }, 'day')).toBe(0);
  });
});

describe('date prices of a unit', () => {
  it('count for day bookings', () => {
    expect(datePricesApply({ hourPrice: '60' }, 'day')).toBe(true);
    expect(datePricesApply(null, 'day')).toBe(true);
  });

  it('count for hour bookings only when they take `price` (no hour price)', () => {
    expect(datePricesApply({ hourPrice: null }, 'hour')).toBe(true);
    expect(datePricesApply(null, 'hour')).toBe(true);
    expect(datePricesApply({ hourPrice: '60' }, 'hour')).toBe(false);
  });
});
