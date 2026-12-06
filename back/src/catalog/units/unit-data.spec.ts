import Decimal from 'decimal.js';
import { completeFlag, toUnitData } from './unit-data';

describe('unit data of a request body', () => {
  it('maps the fillable columns and drops the rest', () => {
    const data = toUnitData({
      title: 'Flat',
      description: 'Nice',
      num_person_guest: '4',
      deposit: '25.5',
      reservation_type: 'request',
      access_time: '14:00',
      leaving_time: '11:30',
      less_time_reservation: 1,
      more_time_reservation: 9,
      num_step: '3',
      unit_category_id: '9d2e313c-0000-4000-8000-000000000001',
      status: 'active',
      views: 50,
      accept_by_admin: 'accepted',
      rating_details: { x: 1 },
    });
    expect(data).toMatchObject({
      title: 'Flat',
      description: 'Nice',
      numPersonGuest: 4,
      reservationType: 'request',
      lessTimeReservation: 1,
      moreTimeReservation: 9,
      numStep: 3,
      unitCategoryId: '9d2e313c-0000-4000-8000-000000000001',
    });
    expect(new Decimal(data.deposit as Decimal.Value).toFixed(1)).toBe('25.5');
    expect((data.accessTime as Date).toISOString()).toBe(
      '1970-01-01T14:00:00.000Z',
    );
    expect(data).not.toHaveProperty('status');
    expect(data).not.toHaveProperty('views');
    expect(data).not.toHaveProperty('acceptByAdmin');
    expect(data).not.toHaveProperty('ratingDetails');
  });

  it('reads furnished from JSON and form values', () => {
    for (const value of [true, 1, '1', 'true']) {
      expect(toUnitData({ furnished: value })).toEqual({ furnished: true });
    }
    for (const value of [false, 0, '0', 'false']) {
      expect(toUnitData({ furnished: value })).toEqual({ furnished: false });
    }
    expect(toUnitData({ furnished: 'yes' })).toEqual({});
    expect(toUnitData({ furnished: null })).toEqual({});
  });

  it('skips values that are missing or not usable', () => {
    expect(
      toUnitData({
        num_person_guest: 'many',
        deposit: '',
        access_time: '25h',
        reservation_type: 'x',
      }),
    ).toEqual({});
  });

  it('moves is_complete only on is_complete_unit', () => {
    expect(completeFlag({}, true)).toBe(true);
    expect(completeFlag({}, false)).toBe(false);
    expect(completeFlag({ is_complete_unit: 1 }, false)).toBe(true);
    expect(completeFlag({ is_complete_unit: '1' }, false)).toBe(true);
    expect(completeFlag({ is_complete_unit: 0 }, true)).toBe(false);
  });
});
