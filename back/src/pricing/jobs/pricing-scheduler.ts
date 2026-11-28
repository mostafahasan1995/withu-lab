import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PriceSnapshotService } from '../snapshot/price-snapshot.service';
import { PromotionExpiryService } from './promotion-expiry.service';

/** Thin cron entry points; the logic lives in the services. */
@Injectable()
export class PricingScheduler {
  constructor(
    private readonly expiry: PromotionExpiryService,
    private readonly snapshots: PriceSnapshotService,
  ) {}

  /** Every 6 hours, like the old `everySixHours`. */
  @Cron('0 */6 * * *', {
    name: 'promotion-expiry',
    timeZone: 'Asia/Riyadh',
  })
  async deactivateExpiredPromotions(): Promise<void> {
    await this.expiry.deactivateExpired();
  }

  /** Replaces the old purge that ran on every snapshot insert. */
  @Cron('*/15 * * * *', { name: 'price-snapshot-cleanup' })
  async purgeExpiredSnapshots(): Promise<void> {
    await this.snapshots.purgeExpired();
  }
}
