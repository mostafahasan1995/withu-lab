import {
  countDays,
  dateColumn,
  dayBounds,
  localToday,
  parseLocal,
} from './app-days';

describe('app days (UTC+3)', () => {
  it('reads dates and date-times as wall-clock time of the app', () => {
    expect(parseLocal('2031-05-02')?.toISOString()).toBe(
      '2031-05-01T21:00:00.000Z',
    );
    expect(parseLocal('2031-05-02 10:30:00')?.toISOString()).toBe(
      '2031-05-02T07:30:00.000Z',
    );
    expect(parseLocal('02/05/2031')).toBeNull();
    expect(parseLocal('2031-13-40')).toBeNull();
  });

  it('knows today in the app time zone', () => {
    expect(localToday(new Date('2031-05-01T22:00:00Z'))).toBe('2031-05-02');
    expect(localToday(new Date('2031-05-01T20:59:00Z'))).toBe('2031-05-01');
  });

  it('bounds a local day', () => {
    const bounds = dayBounds('2031-05-02');
    expect(bounds?.gte.toISOString()).toBe('2031-05-01T21:00:00.000Z');
    expect(bounds?.lt.toISOString()).toBe('2031-05-02T21:00:00.000Z');
    expect(dayBounds('bad')).toBeNull();
  });

  it('counts days from start to end, both included', () => {
    const start = parseLocal('2031-05-01') as Date;
    expect(countDays(start, parseLocal('2031-05-01') as Date)).toBe(1);
    expect(countDays(start, parseLocal('2031-05-04') as Date)).toBe(4);
    expect(countDays(start, parseLocal('2031-04-30') as Date)).toBe(0);
    // Hour searches step by whole days from the start time.
    expect(
      countDays(
        parseLocal('2031-05-01 10:00:00') as Date,
        parseLocal('2031-05-02 09:00:00') as Date,
      ),
    ).toBe(1);
  });

  it('keeps date columns at midnight UTC', () => {
    expect(dateColumn('2031-05-02').toISOString()).toBe(
      '2031-05-02T00:00:00.000Z',
    );
  });
});
