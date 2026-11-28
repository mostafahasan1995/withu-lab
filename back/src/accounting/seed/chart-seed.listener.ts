import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { BUSINESS_USER_CREATED } from '../../users/user-events';
import type { BusinessUserCreated } from '../../users/user-events';
import { ChartSeeder } from './chart-seeder.service';

/** The old `User::created` hook: a new business gets the default chart of accounts. */
@Injectable()
export class ChartSeedListener {
  private readonly logger = new Logger(ChartSeedListener.name);

  constructor(private readonly seeder: ChartSeeder) {}

  @OnEvent(BUSINESS_USER_CREATED)
  async onBusinessUserCreated(event: BusinessUserCreated): Promise<void> {
    try {
      await this.seeder.seedBusiness(event.userId);
    } catch (error) {
      // The chart is also created on first use (account tree index), so a failure here is not fatal.
      this.logger.error(`Chart seeding failed for ${event.userId}`, error);
    }
  }
}
