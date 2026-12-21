import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { decimalCast } from '../../cms/support/decimal-cast';
import { toApiRow } from '../../common/serialization/to-api-row';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { Prisma } from '../../generated/prisma/client';
import { isId } from '../../infra/http/problems';
import { PrismaService } from '../../prisma/prisma.service';
import { BusinessReviewDto } from './review.dto';

@Injectable()
export class BusinessReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  /** A tenant reviews a lessor; a second review replaces the first. */
  async upsert(tenantId: string, dto: BusinessReviewDto) {
    const lessor = isId(dto.user_id)
      ? await this.prisma.user.findUnique({ where: { id: dto.user_id } })
      : null;
    if (!lessor) {
      throw ruleFailure('user_id', 'exists');
    }
    return toApiRow(
      await this.save(this.prisma, tenantId, lessor.id, dto.rating, dto.reason),
    );
  }

  /** The tenant's review of the lessor: created, or the one they already wrote replaced. */
  save(
    db: Prisma.TransactionClient,
    tenantId: string,
    lessorId: string,
    rating: number,
    reason: string,
  ) {
    return db.businessReview.upsert({
      where: {
        userId_userOrdinaryId: { userId: lessorId, userOrdinaryId: tenantId },
      },
      update: { rating, reason },
      create: { userId: lessorId, userOrdinaryId: tenantId, rating, reason },
    });
  }

  /** Reviews about the lessor, with their average and count. */
  async forLessor(lessorId: string) {
    const reviews = await this.prisma.businessReview.findMany({
      where: { userId: lessorId },
      include: { userOrdinary: true },
      orderBy: { createdAt: 'asc' },
    });
    return {
      reviews: reviews.map((review) => ({
        id: review.id,
        unique_id: review.uniqueId,
        reason: review.reason,
        rating: decimalCast(review.rating),
        created_at: review.createdAt,
        UserOrdinary: {
          id: review.userOrdinary?.id ?? null,
          user_name: review.userOrdinary?.username ?? null,
          company_name: review.userOrdinary?.companyName ?? null,
          image: review.userOrdinary?.image ?? null,
        },
      })),
      average_rating: reviews.length
        ? Decimal.sum(...reviews.map((review) => review.rating))
            .div(reviews.length)
            .toNumber()
        : 0,
      review_count: reviews.length,
    };
  }
}
