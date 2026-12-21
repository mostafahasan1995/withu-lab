import {
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { toApiRow } from '../../common/serialization/to-api-row';
import { Prisma } from '../../generated/prisma/client';
import { isId, notFoundData } from '../../infra/http/problems';
import { PrismaService } from '../../prisma/prisma.service';
import { hasStayEnded } from '../../reservations/common/stay-review';
import { BusinessReviewsService } from './business-reviews.service';
import { StayReviewDto } from './review.dto';
import { UnitReviewsService } from './unit-reviews.service';

/** 409: the booking already has its review (one per booking, never edited). */
const reviewedAlready = () =>
  new ConflictException('reservations.review_exists');

/**
 * «قيّم إقامتك»: the guest rates a finished booking once, the unit (five scores and an optional
 * comment) and the host (a rating and its reason), saved together in one transaction.
 */
@Injectable()
export class StayReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly unitReviews: UnitReviewsService,
    private readonly businessReviews: BusinessReviewsService,
  ) {}

  /**
   * Errors: 404 for a booking that is not the caller's (or unknown), 422 while it is not finished
   * (or has no unit or host left), 409 when it was already reviewed. The unit review is linked to
   * the booking; the host review replaces the guest's earlier review of the same host.
   */
  async review(tenantId: string, reservationId: string, dto: StayReviewDto) {
    const booking = isId(reservationId)
      ? await this.prisma.reservation.findFirst({
          where: {
            id: reservationId,
            userOrdinaryId: tenantId,
            deletedAt: null,
          },
          include: {
            unitReview: { select: { id: true } },
            reservedUnits: {
              where: { unit: { isNot: null } },
              orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
              take: 1,
              select: { unitId: true },
            },
          },
        })
      : null;
    if (!booking) {
      throw notFoundData();
    }
    if (!hasStayEnded(booking)) {
      throw new UnprocessableEntityException('reservations.review_not_ended');
    }
    if (booking.unitReview) {
      throw reviewedAlready();
    }
    const unitId = booking.reservedUnits[0]?.unitId;
    const hostId = booking.userId;
    if (!unitId || !hostId) {
      throw new UnprocessableEntityException('reservations.review_unavailable');
    }

    const saved = await this.prisma
      .$transaction(async (tx) => {
        // Two sends of the same booking at once: the second waits here, then sees the first.
        await tx.$queryRaw`SELECT id FROM reservations WHERE id = ${booking.id}::uuid FOR UPDATE`;
        if (
          await tx.unitReview.count({ where: { reservationId: booking.id } })
        ) {
          throw reviewedAlready();
        }
        const unit = await this.unitReviews.createForBooking(tx, {
          tenantId,
          unitId,
          reservationId: booking.id,
          scores: dto,
          reason: dto.reason || null,
        });
        const host = await this.businessReviews.save(
          tx,
          tenantId,
          hostId,
          dto.host_rating,
          dto.host_reason,
        );
        return { unit, host };
      })
      .catch((error: unknown) => {
        // The unique `reservation_id` is the last guard against a double review.
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          throw reviewedAlready();
        }
        throw error;
      });

    return {
      unit_review: await this.unitReviews.published(saved.unit),
      business_review: toApiRow(saved.host),
    };
  }
}
