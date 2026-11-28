import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ReservationActions } from './reservation-actions.service';

/** Reservations waiting for their payment are cancelled after this many hours. */
export const UNPAID_HOURS = 24;

/** Thin cron entry point of the reservation jobs; the logic is in `ReservationActions`. */
@Injectable()
export class ReservationScheduler {
  private readonly logger = new Logger(ReservationScheduler.name);

  constructor(private readonly actions: ReservationActions) {}

  /** Twice a day (01:00 and 13:00), like the old `twiceDaily()`. */
  @Cron('0 1,13 * * *', {
    name: 'cancel-unpaid-reservations',
    timeZone: 'Asia/Riyadh',
  })
  async cancelUnpaid(): Promise<void> {
    try {
      const count = await this.actions.cancelUnpaid(UNPAID_HOURS);
      this.logger.log(`Cancelled ${count} unpaid reservation(s)`);
    } catch (error) {
      this.logger.error('Cancelling unpaid reservations failed', error);
    }
  }
}
