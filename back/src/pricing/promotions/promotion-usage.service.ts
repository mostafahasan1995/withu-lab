import { Injectable } from '@nestjs/common';
import { localToday } from '../../catalog/common/app-days';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

type Db = Prisma.TransactionClient;

/** What a booking uses up: ids come from the price snapshot (`offer.id`, `deal_id`, coupon code). */
export interface PromotionUse {
  offerIds?: string[];
  couponId?: string | null;
  dealIds?: string[];
}

/** An offer or coupon had no use left when the booking tried to take it. */
export class PromotionUnavailableError extends Error {
  constructor(
    readonly kind: 'offer' | 'coupon',
    readonly id: string,
  ) {
    super(`The ${kind} is no longer available.`);
  }
}

/**
 * Changes the `remaining_usage` counters (the number of uses taken) of offers and coupons.
 * Every change is one conditional SQL update, so two bookings at the same time can never
 * take more uses than `num_usage`. Pass the booking's transaction as `tx` so a failed
 * booking gives the uses back.
 */
@Injectable()
export class PromotionUsageService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Takes one use of each offer and of the coupon and switches the deals off.
   * An offer or coupon that is inactive or used up throws `PromotionUnavailableError`.
   */
  async reserve(use: PromotionUse, tx?: Db): Promise<void> {
    const db = tx ?? this.prisma;
    for (const id of use.offerIds ?? []) {
      await this.take(db, 'offers', 'offer', id);
    }
    if (use.couponId) {
      await this.take(db, 'coupons', 'coupon', use.couponId);
    }
    if (use.dealIds?.length) {
      await db.deal.updateMany({
        where: { id: { in: use.dealIds } },
        data: { status: 'inactive' },
      });
    }
  }

  /**
   * Gives the uses back when a booking is cancelled (old `UsedOffersRetriever`):
   * only offers and coupons whose period includes today, which are switched on again.
   */
  async release(use: PromotionUse, tx?: Db, now = new Date()): Promise<void> {
    const db = tx ?? this.prisma;
    const today = localToday(now);
    for (const id of use.offerIds ?? []) {
      await db.$executeRaw`
        UPDATE offers SET remaining_usage = GREATEST(remaining_usage - 1, 0), status = 'active', updated_at = now()
        WHERE id = ${id}::uuid AND "from" <= ${today}::date AND "to" >= ${today}::date`;
    }
    if (use.couponId) {
      await db.$executeRaw`
        UPDATE coupons SET remaining_usage = GREATEST(remaining_usage - 1, 0), status = 'active', updated_at = now()
        WHERE id = ${use.couponId}::uuid AND "from" <= ${today}::date AND "to" >= ${today}::date`;
    }
  }

  private async take(
    db: Db,
    table: 'offers' | 'coupons',
    kind: 'offer' | 'coupon',
    id: string,
  ): Promise<void> {
    // The table name is a fixed literal of this class, never user input.
    const sql = Prisma.sql`UPDATE ${Prisma.raw(table)}
      SET remaining_usage = remaining_usage + 1,
        status = CASE WHEN remaining_usage + 1 >= num_usage THEN 'inactive'::"ActiveStatus" ELSE status END,
        updated_at = now()
      WHERE id = ${id}::uuid AND status = 'active' AND remaining_usage < num_usage`;
    const updated = await db.$executeRaw(sql);
    if (updated === 0) {
      throw new PromotionUnavailableError(kind, id);
    }
  }
}
