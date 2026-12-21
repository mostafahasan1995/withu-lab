import {
  bookingsByDay,
  isDay,
  monthDays,
  priceOn,
  rangeDays,
  type UnitRates,
  weekdayOf,
} from './calendar-days';

const rates = (over: Partial<UnitRates> = {}): UnitRates => ({
  base: 120,
  weekend: {},
  days: {},
  hourly: false,
  ...over,
});

describe('calendar days', () => {
  it('lists the days of a month (leap years too) and refuses what is not a month', () => {
    expect(monthDays('2026-11')).toHaveLength(30);
    expect(monthDays('2026-11')?.[0]).toBe('2026-11-01');
    expect(monthDays('2026-11')?.[29]).toBe('2026-11-30');
    expect(monthDays('2028-02')).toHaveLength(29);
    expect(monthDays('2026-02')).toHaveLength(28);
    for (const bad of ['2026-13', '2026-1', '26-11', '2026-11-01', '']) {
      expect(monthDays(bad)).toBeNull();
    }
  });

  it('lists a range with both ends, across months', () => {
    expect(rangeDays('2026-11-29', '2026-12-02')).toEqual([
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
    expect(rangeDays('2026-11-29', '2026-11-29')).toEqual(['2026-11-29']);
    expect(rangeDays('2026-11-29', '2026-11-28')).toEqual([]);
  });

  it('knows a real day and its weekday', () => {
    expect(isDay('2026-11-30')).toBe(true);
    expect(isDay('2026-02-30')).toBe(false);
    expect(isDay('2026-11-30 10:00:00')).toBe(false);
    expect(isDay(20261130)).toBe(false);
    expect(weekdayOf('2026-11-01')).toBe('sunday');
    expect(weekdayOf('2026-11-05')).toBe('thursday');
  });
});

describe('price of a date', () => {
  // 2026-11-05 is a Thursday, 2026-11-04 a Wednesday.
  it('takes the date price first, then the weekend price, then the base price', () => {
    const unit = rates({
      weekend: { thursday: 150 },
      days: { '2026-11-05': 100 },
    });
    expect(priceOn('2026-11-05', unit)).toMatchObject({ source: 'day' });
    expect(priceOn('2026-11-05', unit).price?.toNumber()).toBe(100);
    const noDay = rates({ weekend: { thursday: 150 } });
    expect(priceOn('2026-11-05', noDay).source).toBe('weekend');
    expect(priceOn('2026-11-05', noDay).price?.toNumber()).toBe(150);
    expect(priceOn('2026-11-04', noDay).source).toBe('base');
    expect(priceOn('2026-11-04', noDay).price?.toNumber()).toBe(120);
  });

  it('ignores weekend prices for an hour unit (as the price engine does)', () => {
    const unit = rates({ weekend: { thursday: 150 }, hourly: true });
    expect(priceOn('2026-11-05', unit)).toMatchObject({ source: 'base' });
    expect(priceOn('2026-11-05', unit).price?.toNumber()).toBe(120);
  });

  it('has no price without a base price and a date price', () => {
    expect(priceOn('2026-11-04', rates({ base: null })).price).toBeNull();
  });
});

describe('booked days', () => {
  it('maps each held day to the first booking that holds it', () => {
    const first = {
      id: 'r1',
      uniqueId: 'BN000001',
      guest: 'Salem',
      dayHour: [
        { day: '2026-11-10', hours: [] },
        { day: '2026-11-11', hours: [] },
      ],
    };
    const second = {
      id: 'r2',
      uniqueId: 'BN000002',
      guest: null,
      dayHour: [
        { day: '2026-11-11', hours: ['10:00'] },
        { day: 'bad', hours: [] },
      ],
    };
    const byDay = bookingsByDay([first, second, { ...second, dayHour: null }]);
    expect([...byDay.keys()]).toEqual(['2026-11-10', '2026-11-11']);
    expect(byDay.get('2026-11-11')?.id).toBe('r1');
  });
});
