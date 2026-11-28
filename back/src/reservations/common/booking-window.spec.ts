import { bookingWindow } from './booking-window';

describe('bookingWindow', () => {
  it('books days from the first to the last night and checks out the next day', () => {
    const window = bookingWindow('day', '2030-03-01', '2030-03-03');
    expect(window?.from.toISOString()).toBe('2030-02-28T21:00:00.000Z');
    expect(window?.lastSlot.toISOString()).toBe('2030-03-02T21:00:00.000Z');
    expect(window?.checkOut.toISOString()).toBe('2030-03-03T21:00:00.000Z');
    expect(window?.dayHour).toEqual([
      { day: '2030-03-01', hours: [] },
      { day: '2030-03-02', hours: [] },
      { day: '2030-03-03', hours: [] },
    ]);
  });

  it('books hours, grouped by day, and checks out one hour after the last hour', () => {
    const window = bookingWindow(
      'hour',
      '2030-03-01 22:00:00',
      '2030-03-02 01:00:00',
    );
    expect(window?.dayHour).toEqual([
      { day: '2030-03-01', hours: ['22:00', '23:00'] },
      { day: '2030-03-02', hours: ['00:00', '01:00'] },
    ]);
    expect(window?.checkOut.getTime()).toBe(
      (window?.lastSlot.getTime() ?? 0) + 3_600_000,
    );
  });

  it('keeps a single slot when from equals to', () => {
    expect(
      bookingWindow('day', '2030-03-01', '2030-03-01')?.dayHour,
    ).toHaveLength(1);
  });

  it('rejects bad or reversed dates', () => {
    expect(bookingWindow('day', 'nope', '2030-03-01')).toBeNull();
    expect(bookingWindow('day', '2030-03-02', '2030-03-01')).toBeNull();
  });
});
