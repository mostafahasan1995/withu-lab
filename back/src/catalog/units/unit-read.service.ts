import { Inject, Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { toApiRow } from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { Prisma } from '../../generated/prisma/client';
import { UnitAdminDecision, UnitStatus } from '../../generated/prisma/client';
import {
  TRANSLATION_SERVICE,
  type TranslationService,
} from '../../infra/translation';
import { PrismaService } from '../../prisma/prisma.service';
import { HostResponseService } from '../../chat/host-response.service';
import { NO_RESPONSE } from '../../chat/host-response';
import {
  presentBusiness,
  presentPublicBusiness,
  presentPublicOrdinary,
} from '../../users/user.presenter';
import { dateColumn, localToday } from '../common/app-days';
import type { Caller } from '../common/caller';
import { customFailure, problem } from '../common/failures';
import {
  presentDeal,
  presentFeature,
  presentLongPrice,
  presentOffer,
  presentPrice,
} from '../common/row-presenters';
import {
  DETAILS,
  MAIN_INFOS,
  PRICES,
  PROPERTY_WITH_LOCATION,
  UnitQueries,
} from '../common/unit-queries';
import { withMissingRows } from '../common/translated-names';
import { UnitPresenter } from '../common/unit.presenter';
import { dateToString, trimDecimal } from '../common/values';
import { UnitExtras } from './unit-extras.service';
import { buildCalendar } from './unit-calendar';

type Row = Record<string, unknown>;

const str = (value: unknown): string | null =>
  typeof value === 'string' && value ? value : null;

/** The public routes show a unit only once an admin accepted it. */
const ACCEPTED = UnitAdminDecision.accepted;

/** Detail and owner/lookup reads of units. */
@Injectable()
export class UnitReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: UnitPresenter,
    private readonly queries: UnitQueries,
    private readonly extras: UnitExtras,
    @Inject(TRANSLATION_SERVICE)
    private readonly translator: TranslationService,
    private readonly hostResponse: HostResponseService,
  ) {}

  /**
   * Old `ShowUnitRequest`: the unit must exist, be complete (with a complete property and an active owner),
   * and, on the business and admin routes, belong to the caller (admins pass).
   * The public route (`caller` null) also needs the admin's acceptance.
   */
  async assertShowable(unitId: string, caller: Caller | null): Promise<void> {
    const unit = isUuid(unitId)
      ? await this.prisma.unit.findUnique({
          where: { id: unitId },
          select: {
            id: true,
            deletedAt: true,
            isComplete: true,
            acceptByAdmin: true,
            property: {
              select: {
                userId: true,
                isComplete: true,
                deletedAt: true,
                user: { select: { deletedAt: true } },
              },
            },
          },
        })
      : null;
    if (!unit) {
      throw ruleFailure('id', 'exists');
    }
    const property = unit.property;
    if (
      unit.deletedAt ||
      !unit.isComplete ||
      !property ||
      property.deletedAt ||
      !property.isComplete ||
      property.user.deletedAt ||
      (!caller && unit.acceptByAdmin !== ACCEPTED)
    ) {
      throw customFailure('id', 'The unit is not found.');
    }
    if (caller?.kind === 'business' && property.userId !== caller.userId) {
      throw customFailure(
        'id',
        'The attribute does not belong to the authenticated user',
      );
    }
  }

  /**
   * Old `getOneUnitWithRelations`: the unit with everything its page shows.
   * `publicView` (no login needed): the owner's private fields are null.
   */
  async show(unitId: string, ordinaryId: string | null, publicView: boolean) {
    const now = new Date();
    const today = dateColumn(localToday(now));
    const unit = await this.prisma.unit.findFirst({
      where: { id: unitId, deletedAt: null },
      include: {
        ...DETAILS,
        ...MAIN_INFOS,
        entryMethod: true,
        // The offer and the deal the price engine applies today (PriceDataLoader.load).
        offers: {
          where: { status: 'active', from: { lte: today }, to: { gte: today } },
          orderBy: { createdAt: 'asc' },
        },
        deals: {
          where: { status: 'active', deletedAt: null, expireAt: { gt: now } },
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
        property: {
          select: {
            ...PROPERTY_WITH_LOCATION.select,
            user: {
              include: {
                businessReviews: {
                  include: { userOrdinary: true },
                  orderBy: { createdAt: 'asc' },
                },
                termsConditions: true,
              },
            },
          },
        },
        reviews: {
          where: { deletedAt: null },
          include: {
            userOrdinary: {
              select: {
                id: true,
                username: true,
                companyName: true,
                city: true,
                country: true,
                image: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!unit) {
      return null;
    }
    const [withImages] = await this.queries.withImages([unit]);
    const { reviews, property, entryMethod, offers, deals, ...rest } =
      withImages;
    const user = property?.user;
    const ratings = user?.businessReviews.map((r) => Number(r.rating)) ?? [];
    const response = user ? await this.hostResponse.of(user.id, now) : null;

    const out = await this.presenter.unit(
      {
        ...rest,
        property: property && {
          id: property.id,
          name: property.name,
          userId: property.userId,
          isComplete: property.isComplete,
          translateFilePath: property.translateFilePath,
          location: property.location,
          user: user && {
            ...(publicView
              ? presentPublicBusiness(user)
              : presentBusiness(user)),
            reviews: user.businessReviews.map((review) => ({
              ...toApiRow(review, ['userOrdinary']),
              rating: trimDecimal(review.rating),
              user_ordinary:
                review.userOrdinary &&
                presentPublicOrdinary(review.userOrdinary),
            })),
            // How fast the host answers guests in chat (null with fewer than 3 chats).
            ...(response ?? NO_RESPONSE),
            terms_conditions_user: user.termsConditions && {
              ...toApiRow(user.termsConditions, ['createdAt', 'updatedAt']),
              insurance: Number(user.termsConditions.insurance),
              insurance_value: Number(user.termsConditions.insuranceValue),
              number_cancellation_days: Number(
                user.termsConditions.numberCancellationDays,
              ),
            },
          },
        },
      },
      { mainInfo: 'simple' },
    );

    const [mainInfos, categories, types, allFeatures, entryMethods] =
      await Promise.all([
        this.extras.translatedRows('UnitMainInfos'),
        this.extras.translatedRows('UnitCategories'),
        this.extras.translatedRows('UnitTypes'),
        this.extras.translatedRows('AllFeatures'),
        entryMethod ? this.extras.translatedRows('EntryMethods') : null,
      ]);
    const byId = (rows: Row[] | null, id: string | null) =>
      rows?.find((row) => row.id === id);
    const featureRows = withMissingRows(
      allFeatures,
      withImages.features?.flatMap((l) =>
        l.allFeature ? [presentFeature(l.allFeature)] : [],
      ) ?? [],
    );
    const featuresOfType = (type: string) =>
      featureRows.filter(
        (row) =>
          unit.features.some((l) => l.allFeatureId === row.id) &&
          (type === '' || row.type === type),
      );

    out.get_main_infofor_unit = unit.mainInfos.map((link) => ({
      id: link.unitMainInfo.id,
      name:
        byId(mainInfos, link.unitMainInfo.id)?.name ?? link.unitMainInfo.name,
      image: link.unitMainInfo.image,
      count: link.count,
    }));
    if (unit.category && out.category) {
      const t = byId(categories, unit.unitCategoryId);
      Object.assign(out.category, {
        name: t?.name ?? unit.category.name,
        description: t?.description ?? unit.category.description,
      });
    }
    if (unit.unitType && out.unit_type) {
      const t = byId(types, unit.unitTypeId);
      Object.assign(out.unit_type, {
        name: t?.name ?? unit.unitType.name,
        description: t?.description ?? unit.unitType.description,
      });
    }
    out.entry_method = entryMethod && {
      id: entryMethod.id,
      name: str(byId(entryMethods, entryMethod.id)?.name) ?? entryMethod.name,
    };
    const offer = offers.find((row) => row.remainingUsage < row.numUsage);
    out.current_offer = offer ? presentOffer(offer) : null;
    out.current_deal = deals[0] ? presentDeal(deals[0]) : null;
    out.safetyElements = featuresOfType('safety_element');
    out.exceptional_feature = featuresOfType('exceptional_feature');
    out.feature = featuresOfType('feature');
    out.features = featuresOfType('');

    out.reviews = await Promise.all(
      reviews.map(async (review) => ({
        ...toApiRow(review, ['updatedAt', 'userOrdinary']),
        rating: trimDecimal(review.rating),
        cleanliness: trimDecimal(review.cleanliness),
        accuracy: trimDecimal(review.accuracy),
        check_in: trimDecimal(review.checkIn),
        communication: trimDecimal(review.communication),
        value: trimDecimal(review.value),
        translated_data: await this.presenter.translated(
          review.translateFilePath,
          review.id,
        ),
        user_ordinary: review.userOrdinary && toApiRow(review.userOrdinary),
      })),
    );
    out.user_reviews = (user?.businessReviews ?? []).map((review) => ({
      review: {
        ...toApiRow(review, ['userOrdinary']),
        rating: trimDecimal(review.rating),
      },
      userOrdinary:
        review.userOrdinary && presentPublicOrdinary(review.userOrdinary),
    }));
    out.review_count = ratings.length;
    out.average_rating = ratings.length
      ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
      : 0;
    out.discount_price = await this.extras.quote({
      unitId: unit.id,
      price: unit.price?.price ?? null,
      rentType: unit.price?.type ?? 'day',
      from: null,
      to: null,
    });
    out.favorite_status = (
      await this.extras.favoriteIds(ordinaryId, [unit.id])
    ).has(unit.id);

    if (ordinaryId) {
      await this.extras.recordView(ordinaryId, unit.id);
      const views = await this.extras.markViewed(ordinaryId, unit.id);
      if (views !== null) {
        out.views = views;
      }
      out.favorite_status = (
        await this.extras.favoriteIds(ordinaryId, [unit.id])
      ).has(unit.id);
      await this.extras.dropStaleViews();
    }
    return out;
  }

  /** `getUnitCustom`: the description of a complete, accepted unit, translated by the server on request. */
  async custom(unitId: string, serverTranslation: boolean) {
    const unit = isUuid(unitId)
      ? await this.prisma.unit.findFirst({
          where: {
            id: unitId,
            isComplete: true,
            deletedAt: null,
            acceptByAdmin: ACCEPTED,
          },
          select: { description: true },
        })
      : null;
    let description = unit?.description ?? null;
    if (serverTranslation && description) {
      description = await this.translator.translate(
        description,
        this.extras.locale,
      );
    }
    return { description };
  }

  /** `getOneUnitWithRelationsTrans`: the features of an accepted unit by type, translated. */
  async translatedFeatures(unitId: string) {
    const unit = isUuid(unitId)
      ? await this.prisma.unit.findFirst({
          where: { id: unitId, deletedAt: null, acceptByAdmin: ACCEPTED },
          include: { features: { include: { allFeature: true } } },
        })
      : null;
    if (!unit) {
      throw problem();
    }
    const translated = await this.extras.translatedRows('AllFeatures');
    const own = unit.features.flatMap((link) =>
      link.allFeature ? [link.allFeature] : [],
    );
    const rows = withMissingRows(translated, own.map(presentFeature));
    const ofType = (type: string) =>
      rows.filter(
        (row) =>
          row.type === type && own.some((feature) => feature.id === row.id),
      );
    return {
      safetyElements: ofType('safety_element'),
      exceptional_feature: ofType('exceptional_feature'),
      feature: ofType('feature'),
    };
  }

  /** `business/unit/Names` (unused by the apps): units without an active offer or a running booking. */
  async names(page: PageRequest, ownerId: string) {
    const now = new Date();
    const today = dateColumn(localToday());
    const where: Prisma.UnitWhereInput = {
      deletedAt: null,
      status: UnitStatus.active,
      isComplete: true,
      property: { is: { userId: ownerId, deletedAt: null } },
      offers: {
        none: { status: 'active', from: { lte: today }, to: { gte: today } },
      },
      reservedUnits: {
        none: {
          reservation: { is: { deletedAt: null } },
          from: { lte: now },
          to: { gte: now },
        },
      },
    };
    // `paginate(0)` fell back to the model default of 15.
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.unit.findMany({
            where,
            select: {
              id: true,
              title: true,
              isComplete: true,
              price: true,
              deals: {
                where: { deletedAt: null, expireAt: { gte: now } },
                orderBy: { createdAt: 'desc' },
                take: 1,
              },
            },
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map((unit) => ({
          id: unit.id,
          title: unit.title,
          is_complete: unit.isComplete ? 1 : 0,
          price: unit.price && presentPrice(unit.price),
          latest_deal: unit.deals[0] ? presentDeal(unit.deals[0]) : null,
        })),
      () => this.prisma.unit.count({ where }),
      { ...page, perPage: page.perPage || 15 },
    );
  }

  /** `business/unit/configUnitsForOwner`: id, title and main image of the owner's complete units. */
  async configForOwner(page: PageRequest, ownerId: string) {
    const where: Prisma.UnitWhereInput = {
      deletedAt: null,
      isComplete: true,
      property: { is: { userId: ownerId, isComplete: true, deletedAt: null } },
    };
    // `paginate(0)` fell back to the model default of 15.
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.unit.findMany({
            where,
            select: { id: true, title: true, mainImage: true },
            orderBy: { title: 'asc' },
            skip,
            take,
          })
        ).map((unit) => ({
          id: unit.id,
          title: unit.title,
          'main-image': unit.mainImage,
        })),
      () => this.prisma.unit.count({ where }),
      { ...page, perPage: page.perPage || 15 },
    );
  }

  /** `business/unit/showUnitByIdWithExtraDetails/{id}`: own complete unit with prices and its calendar. */
  async withExtraDetails(unitId: string, ownerId: string) {
    const unit = isUuid(unitId)
      ? await this.prisma.unit.findFirst({
          where: {
            id: unitId,
            deletedAt: null,
            isComplete: true,
            property: {
              is: { userId: ownerId, isComplete: true, deletedAt: null },
            },
          },
          include: {
            services: {
              include: { service: true },
              orderBy: { createdAt: 'asc' },
            },
            ...PRICES,
            deals: {
              where: { deletedAt: null },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        })
      : null;
    if (!unit) {
      return null;
    }
    const { deals, ...rest } = unit;
    const out = await this.presenter.unit(
      { ...rest, latestDeal: deals[0] ?? null },
      { longPrices: 'raw' },
    );
    return {
      ...out,
      calender: await this.calendar(unit.id, unit.price?.type === 'hour'),
    };
  }

  private async calendar(unitId: string, hourly: boolean) {
    const [blocked, reserved] = await Promise.all([
      this.prisma.blockedDate.findMany({ where: { unitId } }),
      this.prisma.reservedUnit.findMany({
        where: { unitId, reservation: { is: { deletedAt: null } } },
      }),
    ]);
    return buildCalendar(
      blocked.map((row) => ({
        day: dateToString(row.blockedDate),
        hours: Array.isArray(row.hours) ? (row.hours as string[]) : null,
      })),
      reserved.flatMap((row) =>
        row.reservationId && Array.isArray(row.dayHour)
          ? [
              {
                reservationId: row.reservationId,
                dayHour: row.dayHour as { day: string; hours: string[] }[],
              },
            ]
          : [],
      ),
      hourly,
    );
  }

  /** `business/unit/allLongPrices`: the long-stay price types (a plain list unless paged). */
  allLongPrices(page: PageRequest) {
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.longPrice.findMany({
            orderBy: { createdAt: 'asc' },
            skip,
            take,
          })
        ).map(presentLongPrice),
      () => this.prisma.longPrice.count(),
      page,
    );
  }
}
