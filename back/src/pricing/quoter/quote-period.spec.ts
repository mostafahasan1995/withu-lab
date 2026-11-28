import { dealExpiry } from '../promotions/deal.service';
import { quotePeriod } from './engine-price-quoter';

// 09:00 UTC is 12:00 in the app time zone (UTC+3).
const NOON_LOCAL = new Date('2030-01-07T09:00:00Z');

describe('quotePeriod', () => {
  it('quotes one night from today when no dates are searched', () => {
    expect(quotePeriod('day', null, null, NOON_LOCAL)).toEqual({
      from: '2030-01-07',
      to: '2030-01-08',
    });
  });

  it('quotes one hour from now for hourly units', () => {
    expect(quotePeriod('hour', null, null, NOON_LOCAL)).toEqual({
      from: '2030-01-07 12:00:00',
      to: '2030-01-07 13:00:00',
    });
  });

  it('quotes one hour from now when a day range is searched for an hourly unit', () => {
    expect(quotePeriod('hour', '2030-02-01', '2030-02-03', NOON_LOCAL)).toEqual(
      { from: '2030-01-07 12:00:00', to: '2030-01-07 13:00:00' },
    );
  });

  it('keeps the searched days, and cuts times off for day units', () => {
    expect(quotePeriod('day', '2030-02-01', '2030-02-05', NOON_LOCAL)).toEqual({
      from: '2030-02-01',
      to: '2030-02-05',
    });
    expect(
      quotePeriod('day', '2030-02-01 10:00:00', '2030-02-05 10:00:00'),
    ).toEqual({ from: '2030-02-01', to: '2030-02-05' });
  });

  it('keeps the searched times for hourly units', () => {
    expect(
      quotePeriod('hour', '2030-02-01 10:00:00', '2030-02-01 14:00:00'),
    ).toEqual({ from: '2030-02-01 10:00:00', to: '2030-02-01 14:00:00' });
  });
});

describe('dealExpiry', () => {
  it('ends today at noon before noon, tomorrow at noon after it (app time)', () => {
    // Noon app time is 09:00 UTC.
    expect(dealExpiry(new Date('2030-01-07T05:00:00Z')).toISOString()).toBe(
      '2030-01-07T09:00:00.000Z',
    );
    expect(dealExpiry(new Date('2030-01-07T09:00:00Z')).toISOString()).toBe(
      '2030-01-08T09:00:00.000Z',
    );
  });
});
