import { ReservationActions } from './reservation-actions.service';
import { ReservationScheduler, UNPAID_HOURS } from './reservation-scheduler';

describe('ReservationScheduler', () => {
  const cancelUnpaid = jest.fn();
  const scheduler = new ReservationScheduler({
    cancelUnpaid,
  } as unknown as ReservationActions);

  beforeEach(() => cancelUnpaid.mockReset());

  it('cancels bookings unpaid for 24 hours', async () => {
    cancelUnpaid.mockResolvedValue(2);
    await scheduler.cancelUnpaid();
    expect(cancelUnpaid).toHaveBeenCalledWith(UNPAID_HOURS);
    expect(UNPAID_HOURS).toBe(24);
  });

  it('survives a failing run so the next one still happens', async () => {
    cancelUnpaid.mockRejectedValue(new Error('db down'));
    await expect(scheduler.cancelUnpaid()).resolves.toBeUndefined();
  });

  it('runs twice a day, at 01:00 and 13:00 like the old twiceDaily()', () => {
    const options = Reflect.getMetadata(
      'SCHEDULE_CRON_OPTIONS',
      Object.getOwnPropertyDescriptor(
        ReservationScheduler.prototype,
        'cancelUnpaid',
      )?.value as object,
    ) as { cronTime: string };
    expect(options.cronTime).toBe('0 1,13 * * *');
  });
});
