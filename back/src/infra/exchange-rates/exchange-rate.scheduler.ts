import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ExchangeRateUpdater } from './exchange-rate-updater';

@Injectable()
export class ExchangeRateScheduler {
  constructor(private readonly updater: ExchangeRateUpdater) {}

  /** Daily at 01:00, like the old `dailyAt('01:00')` (app timezone UTC+3). */
  @Cron('0 1 * * *', {
    name: 'exchange-rate-refresh',
    timeZone: 'Asia/Riyadh',
  })
  async refresh(): Promise<void> {
    await this.updater.refresh('SAR');
  }
}
