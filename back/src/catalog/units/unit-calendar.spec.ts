import { buildCalendar } from './unit-calendar';

describe('unit calendar', () => {
  it('lists blocked days in date order and ignores hours for day rentals', () => {
    expect(
      buildCalendar(
        [
          { day: '2030-01-05', hours: ['10:00'] },
          { day: '2030-01-02', hours: null },
        ],
        [],
        false,
      ),
    ).toEqual([
      { day: '2030-01-02', hours: [], is_blocked: true, reservation_ids: [] },
      { day: '2030-01-05', hours: [], is_blocked: true, reservation_ids: [] },
    ]);
  });

  it('keeps blocked hours of hourly units', () => {
    expect(
      buildCalendar(
        [{ day: '2030-01-05', hours: ['10:00', '11:00'] }],
        [],
        true,
      ),
    ).toEqual([
      {
        day: '2030-01-05',
        hours: [
          { hour: '10:00', reservation_ids: [] },
          { hour: '11:00', reservation_ids: [] },
        ],
        is_blocked: true,
        reservation_ids: [],
      },
    ]);
  });

  it('adds full-day and hourly bookings and merges the ids per hour', () => {
    const result = buildCalendar(
      [],
      [
        { reservationId: 'r1', dayHour: [{ day: '2030-02-01', hours: [] }] },
        {
          reservationId: 'r2',
          dayHour: [{ day: '2030-02-03', hours: ['09:00', '10:00'] }],
        },
        {
          reservationId: 'r3',
          dayHour: [{ day: '2030-02-03', hours: ['10:00'] }],
        },
      ],
      true,
    );
    expect(result).toEqual([
      {
        day: '2030-02-01',
        hours: [],
        is_blocked: false,
        reservation_ids: ['r1'],
      },
      {
        day: '2030-02-03',
        hours: [
          { hour: '09:00', reservation_ids: ['r2'] },
          { hour: '10:00', reservation_ids: ['r2', 'r3'] },
        ],
        is_blocked: false,
        reservation_ids: ['r2', 'r3'],
      },
    ]);
  });

  it('puts the hours of a booking on a blocked day under that day', () => {
    expect(
      buildCalendar(
        [{ day: '2030-02-03', hours: null }],
        [
          {
            reservationId: 'r1',
            dayHour: [{ day: '2030-02-03', hours: ['09:00'] }],
          },
        ],
        true,
      ),
    ).toEqual([
      {
        day: '2030-02-03',
        hours: [{ hour: '09:00', reservation_ids: ['r1'] }],
        is_blocked: true,
        reservation_ids: [],
      },
    ]);
  });
});
