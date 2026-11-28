import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import {
  JournalLineInput,
  LINE_NEEDS_AMOUNT,
  NOT_BALANCED,
  journalAmount,
  normalizeBalancedLines,
} from './journal-balance';

const line = (
  debit: string | number,
  credit: string | number,
): JournalLineInput => ({ accountTreeId: 'a', debit, credit });

const issuesOf = (lines: JournalLineInput[]) => {
  try {
    normalizeBalancedLines(lines);
  } catch (error) {
    return (error as ValidationFailedException).issues;
  }
  return [];
};

describe('normalizeBalancedLines', () => {
  it('accepts a balanced journal and keeps the line order', () => {
    const lines = normalizeBalancedLines([line(100, 0), line(0, 100)]);
    expect(lines.map((l) => l.debit.toFixed(2))).toEqual(['100.00', '0.00']);
  });

  it('accepts decimal strings that add up exactly (no float drift)', () => {
    expect(() =>
      normalizeBalancedLines([line('0.1', 0), line('0.2', 0), line(0, '0.3')]),
    ).not.toThrow();
  });

  it('rejects an unbalanced journal with the old message', () => {
    const issues = issuesOf([line(100, 0), line(0, 99.99)]);
    expect(issues).toEqual([
      expect.objectContaining({ path: 'lines', fallback: NOT_BALANCED }),
    ]);
  });

  it('reports each line that has neither debit nor credit', () => {
    const issues = issuesOf([line(0, 0), line(10, 0), line(0, 10), line(0, 0)]);
    expect(issues.map((i) => [i.path, i.fallback])).toEqual([
      ['lines.0', LINE_NEEDS_AMOUNT],
      ['lines.3', LINE_NEEDS_AMOUNT],
    ]);
  });

  it('rounds every line to 2 decimals before comparing, as the database stores it', () => {
    // 1.005 + 1.005 would round to 2.01 as a sum, but is stored as 1.01 + 1.01 = 2.02.
    expect(
      issuesOf([line('1.005', 0), line('1.005', 0), line(0, '2.01')]),
    ).toHaveLength(1);
    // Thirds are stored as 33.33 each (99.99), so a credit of 100 does not balance...
    expect(
      issuesOf([
        line('33.333', 0),
        line('33.333', 0),
        line('33.334', 0),
        line(0, 100),
      ]),
    ).toHaveLength(1);
    // ...but lines that add up after rounding do.
    expect(() =>
      normalizeBalancedLines([
        line('33.333', 0),
        line('33.333', 0),
        line('33.336', 0),
        line(0, 100),
      ]),
    ).not.toThrow();
  });

  it('treats an amount that rounds to zero as missing', () => {
    expect(
      issuesOf([line('0.004', 0), line(0, '0.004')]).map((i) => i.path),
    ).toEqual(['lines.0', 'lines.1']);
  });

  it('uses the debit total as the journal amount', () => {
    const lines = normalizeBalancedLines([
      line('10.50', 0),
      line('4.50', 0),
      line(0, 15),
    ]);
    expect(journalAmount(lines).toFixed(2)).toBe('15.00');
  });
});
