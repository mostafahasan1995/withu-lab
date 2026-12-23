import { ReservationActions } from './reservation-actions.service';
import { ReservationScheduler, UNPAID_JOB_CRON } from './reservation-scheduler';

describe('ReservationScheduler', () => {
  const cancelUnpaid = jest.fn();
  const scheduler = new ReservationScheduler({
    cancelUnpaid,
  } as unknown as ReservationActions);

  beforeEach(() => cancelUnpaid.mockReset());

  it('cancels the bookings whose payment deadline passed', async () => {
    cancelUnpaid.mockResolvedValue(2);
    await scheduler.cancelUnpaid();
    expect(cancelUnpaid).toHaveBeenCalledWith();
  });

  it('survives a failing run so the next one still happens', async () => {
    cancelUnpaid.mockRejectedValue(new Error('db down'));
    await expect(scheduler.cancelUnpaid()).resolves.toBeUndefined();
  });

  it('runs every 15 minutes', () => {
    const options = Reflect.getMetadata(
      'SCHEDULE_CRON_OPTIONS',
      Object.getOwnPropertyDescriptor(
        ReservationScheduler.prototype,
        'cancelUnpaid',
      )?.value as object,
    ) as { cronTime: string };
    expect(options.cronTime).toBe('*/15 * * * *');
    expect(UNPAID_JOB_CRON).toBe('*/15 * * * *');
  });
});
