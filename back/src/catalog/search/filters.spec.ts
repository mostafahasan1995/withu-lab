import { asList, filled, isFilled } from './filters';
import { toCoordinate } from './geo-filter';

describe('search filters', () => {
  it('drops the values array_filter dropped', () => {
    for (const empty of ['', '0', 0, null, undefined, false, []]) {
      expect(isFilled(empty)).toBe(false);
    }
    for (const value of ['1', 'false', 5, true, ['x']]) {
      expect(isFilled(value)).toBe(true);
    }
  });

  it('keeps only the listed filters that carry a value', () => {
    expect(
      filled(
        { asc: '1', min_price: '0', max_price: '90', other: 'x', type: '' },
        ['asc', 'min_price', 'max_price', 'type'],
      ),
    ).toEqual({ asc: '1', max_price: '90' });
  });

  it('reads one value or a list as a list', () => {
    expect(asList('a')).toEqual(['a']);
    expect(asList(['a', 2])).toEqual(['a', '2']);
    expect(asList(undefined)).toEqual([]);
  });

  it('reads coordinates like MySQL compared them', () => {
    expect(toCoordinate('24.7136')).toBe(24.7136);
    expect(toCoordinate('-3')).toBe(-3);
    expect(toCoordinate('abc')).toBe(0);
    expect(toCoordinate('12abc')).toBe(12);
  });
});
