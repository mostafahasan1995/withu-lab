import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import {
  type PageRequest,
  paginateOrAll,
} from '../../common/pagination/paginate';
import {
  toApiRow,
  toLaravelTimestamp,
} from '../../common/serialization/to-api-row';
import { ruleFailure } from '../../common/validation/rule-failure';
import { Prisma } from '../../generated/prisma/client';
import { isId, notFoundData } from '../../infra/http/problems';
import {
  TRANSLATION_FILES,
  type TranslationFiles,
} from '../../infra/translation';
import { TranslationDispatcher } from '../../infra/translation/translation-dispatcher';
import { TranslationSources } from '../../infra/translation/translation-sources';
import { PrismaService } from '../../prisma/prisma.service';
import { translatedData } from '../../cms/support/translated-data';
import { buildRatingDetails, overallRating } from '../rating-details';
import {
  filled,
  isTruthy,
  ownedUnitIds,
  relation,
  tenantSelect,
} from '../social-support';
import { AddUnitReviewDto } from './review.dto';

const KEY = 'UnitReviews';
const HIDDEN = ['updatedAt'];

type ReviewRow = Prisma.UnitReviewGetPayload<object>;

/** The `unit` of a listed review; `property_id` lets the owner open the unit's property. */
const reviewUnitSelect = { id: true, title: true, propertyId: true } as const;

/** The five scores of a unit review, as the requests name them. */
export interface UnitScores {
  cleanliness: number;
  accuracy: number;
  check_in: number;
  communication: number;
  value: number;
}

/** The columns of a review: the five scores, the text and their average (`rating`). */
function reviewData(scores: UnitScores, reason: string | null) {
  const columns = {
    cleanliness: scores.cleanliness,
    accuracy: scores.accuracy,
    checkIn: scores.check_in,
    communication: scores.communication,
    value: scores.value,
  };
  return {
    ...columns,
    reason,
    rating: overallRating(Object.values(columns)),
  };
}

export interface OwnerReviewQuery {
  rating?: string;
  reason?: string;
  asc?: string;
  search?: string;
  unit_id?: string;
}

@Injectable()
export class UnitReviewsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(TRANSLATION_FILES) private readonly files: TranslationFiles,
    private readonly sources: TranslationSources,
    private readonly translation: TranslationDispatcher,
  ) {}

  /**
   * Review texts are translated per row (old `UnitReviewObserver`). The old
   * code listed `value` (a score) as the translated column; the text is `reason`.
   */
  onModuleInit(): void {
    this.sources.register({
      key: KEY,
      attributes: ['reason'],
      loadAll: async () =>
        (await this.prisma.unitReview.findMany()).map((row) => toApiRow(row)),
      loadOne: async (id) => {
        const row = await this.prisma.unitReview.findUnique({ where: { id } });
        return (
          row && {
            id,
            translateFilePath: row.translateFilePath,
            values: { reason: row.reason },
          }
        );
      },
      saveFilePath: async (id, path) => {
        await this.prisma.unitReview.update({
          where: { id },
          data: { translateFilePath: path },
        });
      },
    });
  }

  /** Public reviews of a unit; without a valid `unit_id` there is nothing to show. */
  publicList(page: PageRequest, unitId?: string) {
    const where: Prisma.UnitReviewWhereInput =
      unitId && isId(unitId) ? { deletedAt: null, unitId } : { id: { in: [] } };
    return this.paged(page, where, 'desc', async (rows) =>
      rows.map((row) => ({
        id: row.id,
        rating: row.rating.toJSON(),
        reason: row.reason,
        user_ordinary_id: row.userOrdinaryId,
        created_at: toLaravelTimestamp(row.createdAt),
        translated_data: null,
        user_ordinary: relation(row.userOrdinary),
      })),
    );
  }

  /** Reviews of the units of a lessor, with filters and search. */
  async ownerList(ownerId: string, page: PageRequest, query: OwnerReviewQuery) {
    const unitIds = await ownedUnitIds(this.prisma, ownerId);
    const unitId = filled(query.unit_id);
    const rating = filled(query.rating);
    const reason = filled(query.reason);
    const search = filled(query.search);
    const where: Prisma.UnitReviewWhereInput = {
      deletedAt: null,
      unitId: { in: unitId ? unitIds.filter((id) => id === unitId) : unitIds },
      AND: [
        rating ? { id: { in: await this.idsByRating(rating) } } : {},
        reason ? { reason: { contains: reason, mode: 'insensitive' } } : {},
        search ? { OR: await this.searchConditions(search) } : {},
      ],
    };
    return this.paged(
      page,
      where,
      isTruthy(query.asc) ? 'asc' : 'desc',
      (rows) => this.withUnitAndTenant(rows),
    );
  }

  /** Reviews written by one tenant, optionally searched (rating, readable number, text, unit title). */
  async tenantList(tenantId: string, page: PageRequest, search?: string) {
    const text = filled(search);
    return this.paged(
      page,
      {
        deletedAt: null,
        userOrdinaryId: tenantId,
        ...(text && { OR: await this.searchConditions(text) }),
      },
      'desc',
      (rows) => this.withUnit(rows),
      'createdAt',
    );
  }

  /** Adds the tenant's review of a unit, or replaces the one they already wrote. */
  async add(tenantId: string, dto: AddUnitReviewDto) {
    if (!isId(dto.unit_id)) {
      throw ruleFailure('unit_id', 'exists');
    }
    const data = reviewData(dto, dto.reason ?? null);

    const review = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM units WHERE id = ${dto.unit_id}::uuid FOR UPDATE`;
      if (!locked.length) {
        throw ruleFailure('unit_id', 'exists');
      }
      const existing = await tx.unitReview.findFirst({
        where: {
          unitId: dto.unit_id,
          userOrdinaryId: tenantId,
          deletedAt: null,
        },
      });
      const saved = existing
        ? await tx.unitReview.update({ where: { id: existing.id }, data })
        : await tx.unitReview.create({
            data: { ...data, unitId: dto.unit_id, userOrdinaryId: tenantId },
          });
      await this.refreshUnitRating(tx, dto.unit_id);
      return saved;
    });

    await this.translation.content(KEY, review.id);
    return this.present(review);
  }

  /**
   * The review of one finished booking («قيّم إقامتك»), inside the caller's transaction: a new row
   * linked to the booking (`reservation_id`, unique), rated like `add` (the average of the five
   * scores), then the unit's rating details again. Call `published` after the commit.
   */
  async createForBooking(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      unitId: string;
      reservationId: string;
      scores: UnitScores;
      reason: string | null;
    },
  ): Promise<ReviewRow> {
    await tx.$queryRaw`SELECT id FROM units WHERE id = ${input.unitId}::uuid FOR UPDATE`;
    const review = await tx.unitReview.create({
      data: {
        ...reviewData(input.scores, input.reason),
        unitId: input.unitId,
        userOrdinaryId: input.tenantId,
        reservationId: input.reservationId,
      },
    });
    await this.refreshUnitRating(tx, input.unitId);
    return review;
  }

  /** A saved review as the API answers it, with its text queued for translation (like `add`). */
  async published(review: ReviewRow) {
    await this.translation.content(KEY, review.id);
    return this.present(review);
  }

  /** Soft-deletes one of the tenant's own reviews and returns it. */
  async remove(tenantId: string, id: string) {
    const review = isId(id)
      ? await this.prisma.unitReview.findFirst({
          where: { id, userOrdinaryId: tenantId, deletedAt: null },
        })
      : null;
    if (!review) {
      throw notFoundData();
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.unitReview.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      await this.refreshUnitRating(tx, review.unitId);
    });
    return this.present(review);
  }

  /** Writes the unit's `rating_details` from its current reviews. */
  private async refreshUnitRating(
    tx: Prisma.TransactionClient,
    unitId: string,
  ) {
    const [unit, reviews] = await Promise.all([
      tx.unit.findUniqueOrThrow({ where: { id: unitId } }),
      tx.unitReview.findMany({ where: { unitId, deletedAt: null } }),
    ]);
    const current = unit.ratingDetails as Record<string, unknown> | null;
    await tx.unit.update({
      where: { id: unitId },
      data: {
        ratingDetails: buildRatingDetails(
          current,
          reviews,
        ) as Prisma.InputJsonObject,
      },
    });
  }

  private async paged<T>(
    page: PageRequest,
    where: Prisma.UnitReviewWhereInput,
    direction: 'asc' | 'desc',
    present: (rows: ReviewWithTenant[]) => T[] | Promise<T[]>,
    orderBy: 'updatedAt' | 'createdAt' = 'updatedAt',
  ) {
    return paginateOrAll(
      async (skip, take) =>
        present(
          await this.prisma.unitReview.findMany({
            where,
            orderBy: [{ [orderBy]: direction }, { id: 'desc' }],
            include: {
              userOrdinary: { select: tenantSelect },
              unit: { select: reviewUnitSelect },
            },
            skip,
            take,
          }),
        ),
      () => this.prisma.unitReview.count({ where }),
      page,
    );
  }

  private withUnit(rows: ReviewWithTenant[]) {
    return Promise.all(
      rows.map(async ({ unit, userOrdinary: _tenant, ...review }) => ({
        ...(await this.present(review)),
        unit: relation(unit),
      })),
    );
  }

  private withUnitAndTenant(rows: ReviewWithTenant[]) {
    return Promise.all(
      rows.map(async ({ unit, userOrdinary, ...review }) => ({
        ...(await this.present(review)),
        unit: relation(unit),
        user_ordinary: relation(userOrdinary),
      })),
    );
  }

  private async present(review: ReviewRow) {
    return {
      ...toApiRow(review, HIDDEN),
      translated_data: await translatedData(
        this.files,
        review.translateFilePath,
        review.id,
      ),
    };
  }

  /** Reviews whose rating text contains `text` (the old `rating like %x%`). */
  private async idsByRating(text: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM unit_reviews WHERE rating::text LIKE ${`%${text}%`}`;
    return rows.map((row) => row.id);
  }

  /** Rating, readable number, review text, unit title or the tenant's name. */
  private async searchConditions(
    search: string,
  ): Promise<Prisma.UnitReviewWhereInput[]> {
    const like = { contains: search, mode: 'insensitive' } as const;
    return [
      { id: { in: await this.idsByRating(search) } },
      { uniqueId: like },
      { reason: like },
      { unit: { title: like } },
      { userOrdinary: { username: like } },
      { userOrdinary: { companyName: like } },
    ];
  }
}

type ReviewWithTenant = Prisma.UnitReviewGetPayload<{
  include: {
    userOrdinary: { select: typeof tenantSelect };
    unit: { select: { id: true; title: true } };
  };
}>;
