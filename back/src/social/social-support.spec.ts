import { filled, isTruthy, today } from './social-support';

describe('filled and isTruthy', () => {
  it('treat empty text and "0" as absent, like array_filter', () => {
    expect(filled('')).toBeUndefined();
    expect(filled('0')).toBeUndefined();
    expect(filled(undefined)).toBeUndefined();
    expect(filled('abc')).toBe('abc');
    expect(isTruthy('false')).toBe(true);
    expect(isTruthy('0')).toBe(false);
  });
});

describe('today', () => {
  it('is the date in the app time zone (UTC+3)', () => {
    expect(today(new Date('2024-05-01T22:30:00Z')).toISOString()).toBe(
      '2024-05-02T00:00:00.000Z',
    );
    expect(today(new Date('2024-05-01T20:59:00Z')).toISOString()).toBe(
      '2024-05-01T00:00:00.000Z',
    );
  });
});
