import { basePriceOf } from './price-data.loader';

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
