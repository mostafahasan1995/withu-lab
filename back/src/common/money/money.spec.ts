import { money, percentOf, round2, sum, toMoneyString } from './money';

describe('money helpers', () => {
  it('treats null and undefined as zero', () => {
    expect(money(null).toString()).toBe('0');
    expect(money(undefined).toString()).toBe('0');
  });

  it('rounds half away from zero like PHP round()', () => {
    expect(round2('1.005').toString()).toBe('1.01');
    expect(round2('2.675').toString()).toBe('2.68');
    expect(round2('-1.005').toString()).toBe('-1.01');
    expect(round2('1.004').toString()).toBe('1');
  });

  it('formats with exactly 2 decimals', () => {
    expect(toMoneyString(5)).toBe('5.00');
    expect(toMoneyString('10.456')).toBe('10.46');
  });

  it('sums without float errors', () => {
    expect(sum([0.1, 0.2, '0.3', null]).toString()).toBe('0.6');
    expect(sum([]).toString()).toBe('0');
  });

  it('computes a percentage', () => {
    expect(percentOf(200, 15).toString()).toBe('30');
    expect(round2(percentOf('99.99', 15)).toString()).toBe('15');
  });
});
