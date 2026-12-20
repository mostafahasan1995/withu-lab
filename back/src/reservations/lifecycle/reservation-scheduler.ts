import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ReservationActions } from './reservation-actions.service';

/** How often the unpaid job looks for overdue bookings (cron, every 15 minutes). */
export const UNPAID_JOB_CRON = '*/15 * * * *';

/** Thin cron entry point of the reservation jobs; the logic is in `ReservationActions`. */
@Injectable()
export class ReservationScheduler {
  private readonly logger = new Logger(ReservationScheduler.name);

  constructor(private readonly actions: ReservationActions) {}

  /**
   * Every 15 minutes: cancels the bookings whose payment deadline passed
   * (../common/payment-deadline.ts), so none waits much longer than its 24 hours.
   */
  @Cron(UNPAID_JOB_CRON, {
    name: 'cancel-unpaid-reservations',
    timeZone: 'Asia/Riyadh',
  })
  async cancelUnpaid(): Promise<void> {
    try {
      const count = await this.actions.cancelUnpaid();
      if (count) this.logger.log(`Cancelled ${count} unpaid reservation(s)`);
    } catch (error) {
      this.logger.error('Cancelling unpaid reservations failed', error);
    }
  }
}
