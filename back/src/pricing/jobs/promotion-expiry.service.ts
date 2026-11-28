import { Injectable } from '@nestjs/common';
import { localToday } from '../../catalog/common/app-days';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Turns offers and coupons off when their period is over or every use is taken
 * (old `RowCondition::offer|coupon` + `RowOperation`). Safe to run any number of times.
 */
@Injectable()
export class PromotionExpiryService {
  constructor(private readonly prisma: PrismaService) {}

  /** Returns how many offers and coupons were switched off. */
  async deactivateExpired(now = new Date()): Promise<number> {
    // `to` is the last valid day, so a promotion stays on during that day.
    const today = localToday(now);
    const [offers, coupons] = await Promise.all([
      this.prisma.$executeRaw`
        UPDATE offers SET status = 'inactive', updated_at = now()
        WHERE status = 'active' AND ("to" < ${today}::date OR remaining_usage >= num_usage)`,
      this.prisma.$executeRaw`
        UPDATE coupons SET status = 'inactive', updated_at = now()
        WHERE status = 'active' AND ("to" < ${today}::date OR remaining_usage >= num_usage)`,
    ]);
    return offers + coupons;
  }
}
