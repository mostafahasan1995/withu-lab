import { canCancel, daysUntil } from './cancel-terms';

const terms = { numberCancellationDays: true, numberCancellationDaysValue: 3 };

describe('canCancel', () => {
  it('allows a future reservation when the lessor sets no limit', () => {
    expect(canCancel('accept', '2030-03-10', '2030-03-01', null)).toBe(true);
    expect(
      canCancel('accept', '2030-03-02', '2030-03-01', {
        numberCancellationDays: false,
        numberCancellationDaysValue: 3,
      }),
    ).toBe(true);
  });

  it('blocks cancellation inside the limit window', () => {
    expect(canCancel('accept', '2030-03-03', '2030-03-01', terms)).toBe(false);
    expect(canCancel('accept', '2030-03-04', '2030-03-01', terms)).toBe(true);
  });

  it('blocks a started or cancelled reservation', () => {
    expect(canCancel('accept', '2030-03-01', '2030-03-01', null)).toBe(false);
    expect(canCancel('cancel', '2030-03-10', '2030-03-01', null)).toBe(false);
  });
});

describe('daysUntil', () => {
  it('counts whole days', () => {
    expect(daysUntil('2030-03-10', '2030-03-01')).toBe(9);
  });
});
