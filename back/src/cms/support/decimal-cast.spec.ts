import { decimalCast } from './decimal-cast';

describe('decimalCast', () => {
  it.each([
    ['12.50', 2, '12.5'],
    ['3.00', 2, '3'],
    ['0.00', 2, '0'],
    ['100', 2, '100'],
    ['10.05', 2, '10.05'],
    ['3.7500', 4, '3.75'],
  ])('%s with %i decimals is %s', (value, precision, expected) => {
    expect(decimalCast(value, precision)).toBe(expected);
  });
});
