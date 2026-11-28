import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { decimalCast } from '../../cms/support/decimal-cast';
import { toApiRow } from '../../common/serialization/to-api-row';
import { ruleFailure } from '../../common/validation/rule-failure';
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
    const review = await this.prisma.businessReview.upsert({
      where: {
        userId_userOrdinaryId: { userId: lessor.id, userOrdinaryId: tenantId },
      },
      update: { rating: dto.rating, reason: dto.reason },
      create: {
        userId: lessor.id,
        userOrdinaryId: tenantId,
        rating: dto.rating,
        reason: dto.reason,
      },
    });
    return toApiRow(review);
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
        reason: review.reason,
        rating: decimalCast(review.rating),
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
