import {
  codeLevel,
  compareCodes,
  invalidCodeMessage,
  isValidNewCode,
  nextChildCode,
  nextFreeNumber,
  nextRootCode,
  sortByCode,
} from './account-codes';

describe('account codes', () => {
  it('sorts level by level, numerically', () => {
    const codes = ['01.10', '01.02', '02', '01', '01.02.01'];
    expect(
      sortByCode(codes.map((code) => ({ code }))).map((c) => c.code),
    ).toEqual(['01', '01.02', '01.02.01', '01.10', '02']);
    expect(compareCodes('01.02', '01.02')).toBe(0);
  });

  it('gives the next root code, filling gaps first', () => {
    expect(nextRootCode([])).toBe('01');
    expect(nextRootCode(['01', '02', '03'])).toBe('04');
    expect(nextRootCode(['01', '03'])).toBe('02');
  });

  it('gives the next child code, filling gaps first', () => {
    expect(nextChildCode('01.02', [])).toBe('01.02.01');
    expect(nextChildCode('01.02', ['01.02.01', '01.02.02'])).toBe('01.02.03');
    expect(nextChildCode('01.02', ['01.02.01', '01.02.03'])).toBe('01.02.02');
  });

  it('finds a free two-digit number for imports', () => {
    expect(nextFreeNumber([1, 2, 4])).toBe('03');
    expect(
      nextFreeNumber(Array.from({ length: 99 }, (_, i) => i + 1)),
    ).toBeNull();
  });

  it('validates a code against its parent and the codes in use', () => {
    expect(isValidNewCode('05', null, ['01', '02'])).toBe(true);
    expect(isValidNewCode('1', null, [])).toBe(false);
    expect(isValidNewCode('00', null, [])).toBe(false);
    expect(isValidNewCode('01', null, ['01'])).toBe(false);
    expect(isValidNewCode('01.02.05', '01.02', [])).toBe(true);
    expect(isValidNewCode('01.02.00', '01.02', [])).toBe(false);
    expect(isValidNewCode('01.03.05', '01.02', [])).toBe(false);
    expect(isValidNewCode('01.02.05', '01.02', ['01.02.05'])).toBe(false);
  });

  it('explains a refused code like the old message', () => {
    expect(invalidCodeMessage(null, ['01', '02'])).toBe(
      'The code is invalid. It must be between 01 and 99. The following codes are already in use: [01, 02].',
    );
    expect(invalidCodeMessage('01.02', [])).toBe(
      'The code is invalid. It must be between 01.02.01 and 01.02.99. No codes are currently in use.',
    );
  });

  it('counts the two-digit levels', () => {
    expect(codeLevel('01.02.03')).toBe(3);
    expect(codeLevel('05')).toBe(1);
  });
});
