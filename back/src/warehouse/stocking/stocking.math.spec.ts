import { money } from '../../common/money';
import { stockDifference, stockingAmounts } from './stocking.math';

const counted = (current: string, actual: string, price: string) => {
  const line = { currentQuantity: current, actualQuantity: actual, price };
  return { difference: stockDifference(line), price: money(price) };
};

describe('stockDifference', () => {
  it('is counted minus system quantity: 12 counted, 10 in the system = +2', () => {
    expect(
      stockDifference({
        currentQuantity: 10,
        actualQuantity: 12,
        price: 1,
      }).toString(),
    ).toBe('2');
  });

  it('is negative when goods are missing: 7.5 counted, 10 in the system = -2.5', () => {
    expect(
      stockDifference({
        currentQuantity: '10',
        actualQuantity: '7.5',
        price: 1,
      }).toString(),
    ).toBe('-2.5');
  });
});

describe('stockingAmounts', () => {
  it('values excess at +2 * 12.50 = 25.00', () => {
    const { excess, missing } = stockingAmounts([counted('10', '12', '12.50')]);
    expect(excess.toFixed(2)).toBe('25.00');
    expect(missing.toFixed(2)).toBe('0.00');
  });

  it('values missing quantities as a negative amount: -3 * 4.00 = -12.00', () => {
    const { excess, missing } = stockingAmounts([counted('10', '7', '4.00')]);
    expect(excess.toFixed(2)).toBe('0.00');
    expect(missing.toFixed(2)).toBe('-12.00');
  });

  it('splits a mixed count: excess 2 * 12.50 + 1 * 0.10, missing -3 * 4.00 and a zero line', () => {
    const { excess, missing } = stockingAmounts([
      counted('10', '12', '12.50'), // +25.00
      counted('5', '6', '0.10'), // +0.10
      counted('10', '7', '4.00'), // -12.00
      counted('8', '8', '99.00'), // 0, counts as missing side
    ]);
    expect(excess.toFixed(2)).toBe('25.10');
    expect(missing.toFixed(2)).toBe('-12.00');
  });

  it('rounds to 2 decimals, ties away from zero: 0.5 * 0.01 = 0.005 -> 0.01', () => {
    const { excess } = stockingAmounts([counted('0', '0.5', '0.01')]);
    expect(excess.toFixed(2)).toBe('0.01');
  });

  it('is 0 / 0 for an empty count', () => {
    const { excess, missing } = stockingAmounts([]);
    expect(excess.toFixed(2)).toBe('0.00');
    expect(missing.toFixed(2)).toBe('0.00');
  });
});
