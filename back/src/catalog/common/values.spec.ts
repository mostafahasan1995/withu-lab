import {
  dateToString,
  flag,
  isOne,
  isPhpEmpty,
  parseTime,
  timeToString,
  trimDecimal,
} from './values';

describe('catalog values', () => {
  it('trims decimals like the old DecimalCast', () => {
    expect(trimDecimal('100.00')).toBe('100');
    expect(trimDecimal('100.50')).toBe('100.5');
    expect(trimDecimal(0)).toBe('0');
    expect(trimDecimal('12.345')).toBe('12.35');
    expect(trimDecimal(null)).toBeNull();
  });

  it('treats [], false and null as empty like PHP != null', () => {
    expect(isPhpEmpty([])).toBe(true);
    expect(isPhpEmpty(false)).toBe(true);
    expect(isPhpEmpty(null)).toBe(true);
    expect(isPhpEmpty(undefined)).toBe(true);
    expect(isPhpEmpty([1])).toBe(false);
    expect(isPhpEmpty({})).toBe(false);
    expect(isPhpEmpty(true)).toBe(false);
  });

  it('converts time columns', () => {
    expect(timeToString(parseTime('14:05'))).toBe('14:05:00');
    expect(timeToString(null)).toBeNull();
  });

  it('formats dates and flags', () => {
    expect(dateToString(new Date('2030-02-01T00:00:00Z'))).toBe('2030-02-01');
    expect(flag(true)).toBe(1);
    expect(flag(false)).toBe(0);
  });

  it('accepts Laravel in:1 values', () => {
    expect([1, '1', true].every(isOne)).toBe(true);
    expect([0, '0', false, 'yes', undefined].some(isOne)).toBe(false);
  });
});
