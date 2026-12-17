import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { toLaravelTimestamp } from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import {
  ReservationMode,
  RentType,
  UnitStatus,
} from '../../generated/prisma/client';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { presentBusiness } from '../../users/user.presenter';
import {
  countDays,
  dateColumn,
  dayBounds,
  localToday,
  parseLocal,
} from '../common/app-days';
import { TRANSLATION_KEYS } from '../common/catalog-translation';
import { LISTED_UNIT } from '../common/listed-unit';
import { problem, ruleKeyFailure } from '../common/failures';
import { presentOffer } from '../common/row-presenters';
import { withTranslatedNames } from '../common/translated-names';
import {
  MAIN_INFOS,
  PRICES,
  PROPERTY_WITH_LOCATION,
  UnitQueries,
} from '../common/unit-queries';
import { UnitPresenter } from '../common/unit.presenter';
import type { UnitRow } from '../common/unit.presenter';
import { UnitExtras } from '../units/unit-extras.service';
import { SearchQuery } from '../units/unit.dto';
import { asList, filled, type Filters, isFilled } from './filters';
import { GeoCondition, propertyIdsInArea, toCoordinate } from './geo-filter';
import { HOST_UNIT_KEYS, hostUnitFilters } from './host-unit-filters';
import { EXTRA_UNIT_KEYS, unitExtraFilters } from './unit-extra-filters';

const NO_UNITS = { id: { in: [] } } satisfies Prisma.UnitWhereInput;

const SEARCH_KEYS = [
  'type',
  'num_person_guest',
  'reservation_type',
  'lng_max',
  'lat_max',
  'lat_min',
  'lng_min',
  'min_price',
  'max_price',
  'category_id',
  'startDate',
  'endDate',
  'unit_type_id',
  'city',
  'feature_ids',
  'get_count',
  'main_info_id',
  'main_info_count',
  'get_offer',
  'get_deal',
  'asc',
  ...HOST_UNIT_KEYS,
];

const OWNER_KEYS = [
  ...EXTRA_UNIT_KEYS,
  'num_person_guest',
  'reservation_type',
  'lng_max',
  'lat_max',
  'lat_min',
  'lng_min',
  'min_price',
  'max_price',
  'asc',
];

const isRentType = (value: unknown): value is RentType =>
  value === 'day' || value === 'hour';

const isReservationMode = (value: unknown): value is ReservationMode =>
  value === 'auto' || value === 'request';

/** What a stay card loads; `getDeal`: the latest deal, else only today's active one. */
const cardInclude = (getDeal: boolean) =>
  ({
    ...PRICES,
    category: true,
    unitType: true,
    ...MAIN_INFOS,
    offers: true,
    property: PROPERTY_WITH_LOCATION,
    deals: {
      where: {
        deletedAt: null,
        ...(getDeal
          ? {}
          : {
              status: 'active' as const,
              createdAt: dayBounds(localToday()) ?? undefined,
            }),
      },
      orderBy: { createdAt: 'desc' },
      take: 1,
    },
  }) satisfies Prisma.UnitInclude;

/** Public unit search, the owner's unit list and the admin queue of units waiting for approval. */
@Injectable()
export class UnitSearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: UnitPresenter,
    private readonly queries: UnitQueries,
    private readonly extras: UnitExtras,
  ) {}

  /** `GET displayActiveUnits`: every filter and the sort of the old repository. */
  async search(
    query: SearchQuery,
    page: PageRequest,
    ordinaryId: string | null,
  ) {
    this.assertDates(query);
    const f = filled(query, SEARCH_KEYS);
    const { where, startDate, endDate } = await this.searchWhere(f);

    if (Number(f.get_count) > 0) {
      return { count: await this.prisma.unit.count({ where }) };
    }

    const getOffer = Number(f.get_offer) === 1;
    const include = cardInclude(Number(f.get_deal) === 1);

    return paginateOrAll(
      async (skip, take) => {
        const units = await this.prisma.unit.findMany({
          where,
          include,
          orderBy: { updatedAt: isFilled(f.asc) ? 'asc' : 'desc' },
          skip,
          take,
        });
        return this.present(
          units,
          { getOffer, startDate, endDate },
          ordinaryId,
        );
      },
      () => this.prisma.unit.count({ where }),
      page,
    );
  }

  /**
   * The stay cards (rows of `displayActiveUnits`, without dates) of these units, in the order of
   * the ids. Units the public search does not list (inactive, not accepted, deleted, ...) are
   * left out; `favorite_status` is the tenant's when `ordinaryId` is given.
   */
  async cards(unitIds: string[], ordinaryId: string | null) {
    const ids = [...new Set(unitIds.filter(isUuid))];
    if (ids.length === 0) {
      return [];
    }
    const units = await this.prisma.unit.findMany({
      where: { ...LISTED_UNIT, id: { in: ids } },
      include: cardInclude(false),
    });
    const rows = await this.present(
      units,
      { getOffer: false, startDate: null, endDate: null },
      ordinaryId,
    );
    // `present` keeps the order of `units`.
    const byId = new Map(
      units.map((unit, index) => [unit.id, { ...rows[index], id: unit.id }]),
    );
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  private async present(
    units: (UnitRow & { deals: NonNullable<UnitRow['latestDeal']>[] })[],
    options: {
      getOffer: boolean;
      startDate: string | null;
      endDate: string | null;
    },
    ordinaryId: string | null,
  ) {
    const withImages = await this.queries.withImages(units);
    const favorites = await this.extras.favoriteIds(
      ordinaryId,
      units.map((unit) => unit.id),
    );
    // Category names in the page's language, like the unit details.
    const categories = await this.extras.translatedRows(
      TRANSLATION_KEYS.categories,
    );
    const today = localToday();
    return Promise.all(
      withImages.map(async ({ deals, ...unit }) => {
        const row: UnitRow = { ...unit, latestDeal: deals[0] ?? null };
        const out = await this.presenter.unit(row, { longPrices: 'search' });
        if (out.category) {
          out.category = withTranslatedNames(
            out.category as Record<string, unknown>,
            categories,
          );
        }
        return {
          ...out,
          ...(options.getOffer && {
            active_offers: (row.offers ?? [])
              .filter(
                (offer) =>
                  offer.status === 'active' &&
                  offer.from <= dateColumn(today) &&
                  offer.to >= dateColumn(today),
              )
              .map(presentOffer),
          }),
          discount_price: await this.extras.quote({
            unitId: unit.id,
            price: row.price?.price ?? null,
            rentType: row.price?.type ?? 'day',
            from: options.startDate,
            to: options.endDate,
          }),
          favorite_status: favorites.has(unit.id),
        };
      }),
    );
  }

  /** Old `DisplayActiveUnitsRequest`: `endDate` must be after `startDate`. */
  private assertDates(query: SearchQuery): void {
    const start = query.startDate ? parseLocal(query.startDate) : null;
    const end = query.endDate ? parseLocal(query.endDate) : null;
    if (query.startDate && query.endDate && (!start || !end)) {
      throw problem();
    }
    if (start && end && end.getTime() <= start.getTime()) {
      throw ruleKeyFailure(
        'endDate',
        'after',
        'The end date must be a date after start date.',
        { date: 'start date' },
      );
    }
  }

  private async searchWhere(f: Filters) {
    const and: Prisma.UnitWhereInput[] = [];
    const startDate = typeof f.startDate === 'string' ? f.startDate : null;
    const endDate = typeof f.endDate === 'string' ? f.endDate : null;
    let rentType: unknown = f.type ?? null;

    if (f.num_person_guest !== undefined) {
      and.push({
        numPersonGuest: Math.trunc(toCoordinate(f.num_person_guest)),
      });
    }
    if (f.reservation_type !== undefined) {
      and.push(
        isReservationMode(f.reservation_type)
          ? { reservationType: f.reservation_type }
          : NO_UNITS,
      );
    }
    and.push(...unitExtraFilters(f));
    and.push(...hostUnitFilters(f));

    if (startDate && endDate) {
      const start = parseLocal(startDate);
      const end = parseLocal(endDate);
      if (!start || !end) {
        throw problem();
      }
      const allowed = countDays(start, end) - 1;
      if (startDate.includes(':') && endDate.includes(':')) {
        rentType = 'hour';
      }
      and.push({
        OR: [
          { moreTimeReservation: 0 },
          {
            moreTimeReservation: { gt: 0, gte: allowed },
            lessTimeReservation: { lte: allowed },
          },
        ],
      });
      // Bookings that start or end inside the period take the unit out.
      and.push({
        reservedUnits: {
          none: {
            reservation: { is: { deletedAt: null } },
            OR: [
              { from: { gte: start, lte: end } },
              { to: { gte: start, lte: end } },
            ],
          },
        },
      });
    }

    if (rentType !== null) {
      and.push(
        isRentType(rentType) ? { price: { is: { type: rentType } } } : NO_UNITS,
      );
    }
    if (f.feature_ids !== undefined) {
      and.push({
        features: {
          some: { allFeatureId: { in: asList(f.feature_ids).filter(isUuid) } },
        },
      });
    }
    if (Number(f.get_offer) === 1) {
      and.push({ offers: { some: this.activeOffer() } });
    }
    if (f.min_price !== undefined && f.max_price !== undefined) {
      and.push(this.priceBetween(f.min_price, f.max_price));
    }

    const geo: GeoCondition[] = [];
    if (f.lat_max !== undefined && f.lat_min !== undefined) {
      geo.push(
        { column: 'lat', op: '<=', value: toCoordinate(f.lat_max) },
        { column: 'lat', op: '>=', value: toCoordinate(f.lat_min) },
      );
    }
    if (f.lng_max !== undefined && f.lng_min !== undefined) {
      geo.push(
        { column: 'lng', op: '<=', value: toCoordinate(f.lng_max) },
        { column: 'lng', op: '>=', value: toCoordinate(f.lng_min) },
      );
    }
    if (geo.length > 0) {
      and.push({
        propertyId: { in: await propertyIdsInArea(this.prisma, geo) },
      });
    }

    const infoIds = asList(f.main_info_id);
    const infoCounts = asList(f.main_info_count);
    if (infoIds.length > 0 && infoCounts.length > 0) {
      infoIds.forEach((unitMainInfoId, index) => {
        if (infoCounts[index] === undefined) {
          throw problem();
        }
        and.push(
          isUuid(unitMainInfoId)
            ? {
                mainInfos: {
                  some: {
                    unitMainInfoId,
                    count: { gte: Math.trunc(toCoordinate(infoCounts[index])) },
                  },
                },
              }
            : NO_UNITS,
        );
      });
    }
    if (Number(f.get_deal) === 1) {
      const today = dayBounds(localToday());
      and.push({
        deals: {
          some: {
            deletedAt: null,
            status: 'active',
            createdAt: today ?? undefined,
          },
        },
      });
    }

    const where: Prisma.UnitWhereInput = { ...LISTED_UNIT, AND: and };
    return { where, startDate, endDate };
  }

  private activeOffer(): Prisma.OfferWhereInput {
    const today = dateColumn(localToday());
    return { status: 'active', from: { lte: today }, to: { gte: today } };
  }

  private priceBetween(min: unknown, max: unknown): Prisma.UnitWhereInput {
    return {
      price: {
        is: {
          price: {
            gte: new Decimal(toCoordinate(min)),
            lte: new Decimal(toCoordinate(max)),
          },
        },
      },
    };
  }

  /** `GET business/unit`: the owner's complete, active units. */
  async ownerList(query: object, page: PageRequest, ownerId: string) {
    const f = filled(query, OWNER_KEYS);
    const and: Prisma.UnitWhereInput[] = [];
    if (f.num_person_guest !== undefined) {
      and.push({
        numPersonGuest: Math.trunc(toCoordinate(f.num_person_guest)),
      });
    }
    if (f.reservation_type !== undefined) {
      and.push(
        isReservationMode(f.reservation_type)
          ? { reservationType: f.reservation_type }
          : NO_UNITS,
      );
    }
    // Area filters keep the old comparisons: both pairs compare against the south-west corner.
    const geo: GeoCondition[] = [];
    if (f.lat_max !== undefined && f.lng_max !== undefined) {
      geo.push(
        { column: 'lat', op: '<=', value: toCoordinate(f.lat_max) },
        { column: 'lng', op: '>=', value: toCoordinate(f.lng_max) },
      );
    }
    if (f.lat_min !== undefined && f.lng_min !== undefined) {
      geo.push(
        { column: 'lat', op: '<=', value: toCoordinate(f.lat_min) },
        { column: 'lng', op: '<=', value: toCoordinate(f.lng_min) },
      );
    }
    if (geo.length > 0) {
      and.push({
        propertyId: { in: await propertyIdsInArea(this.prisma, geo) },
      });
    }
    if (f.min_price !== undefined && f.max_price !== undefined) {
      and.push(this.priceBetween(f.min_price, f.max_price));
    }
    and.push(...unitExtraFilters(f));
    const where: Prisma.UnitWhereInput = {
      deletedAt: null,
      isComplete: true,
      status: UnitStatus.active,
      property: { is: { userId: ownerId, isComplete: true, deletedAt: null } },
      AND: and,
    };
    return paginateOrAll(
      async (skip, take) => {
        const units = await this.prisma.unit.findMany({
          where,
          include: { ...PRICES, property: PROPERTY_WITH_LOCATION },
          orderBy: { updatedAt: isFilled(f.asc) ? 'asc' : 'desc' },
          skip,
          take,
        });
        return Promise.all(units.map((unit) => this.presenter.unit(unit)));
      },
      () => this.prisma.unit.count({ where }),
      page,
    );
  }

  /**
   * `GET admin/unit/notAccepted`: units waiting for a decision, newest first. New (additive):
   * `created_at`, the day the owner added the unit (the unit model hides it elsewhere).
   */
  async notAccepted(query: object, page: PageRequest) {
    const where: Prisma.UnitWhereInput = {
      deletedAt: null,
      status: UnitStatus.wait,
      property: { is: { deletedAt: null, user: { is: { deletedAt: null } } } },
      AND: unitExtraFilters(filled(query, EXTRA_UNIT_KEYS)),
    };
    const include = {
      ...PRICES,
      category: true,
      unitType: true,
      ...MAIN_INFOS,
      offers: true,
      property: {
        select: { ...PROPERTY_WITH_LOCATION.select, user: true },
      },
    } satisfies Prisma.UnitInclude;
    return paginateOrAll(
      async (skip, take) => {
        const units = await this.queries.withImages(
          await this.prisma.unit.findMany({
            where,
            include,
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          }),
        );
        return Promise.all(
          units.map(async (unit) => ({
            ...(await this.presenter.unit(
              {
                ...unit,
                property: unit.property && {
                  ...unit.property,
                  user: presentBusiness(unit.property.user),
                },
              },
              { longPrices: 'search' },
            )),
            created_at: toLaravelTimestamp(unit.createdAt),
          })),
        );
      },
      () => this.prisma.unit.count({ where }),
      page,
    );
  }

  /** `GET public/common/getUnitsDistributionWithFilters`: how many units fall in each price range. */
  async distribution(numPointsInput: unknown) {
    const numPoints = Number(numPointsInput ?? 10);
    if (!Number.isInteger(numPoints) || numPoints < 1) {
      throw problem();
    }
    const [stats] = await this.prisma.$queryRaw<
      { max_price: string | null; min_price: string | null }[]
    >`SELECT MAX(price)::text AS max_price, MIN(price)::text AS min_price FROM prices`;
    const min = new Decimal(stats?.min_price ?? 0);
    const max = new Decimal(stats?.max_price ?? 0);
    const interval = max.minus(min).div(numPoints);

    const counts = new Map<number, number>();
    if (!interval.isZero()) {
      const rows = await this.prisma.$queryRaw<
        { price_range: string; units_count: bigint }[]
      >`SELECT FLOOR((p.price - ${min.toString()}::numeric) / ${interval.toString()}::numeric)::text AS price_range,
               COUNT(u.id) AS units_count
        FROM units u JOIN prices p ON u.id = p.unit_id
        GROUP BY price_range`;
      for (const row of rows) {
        counts.set(Number(row.price_range), Number(row.units_count));
      }
    }

    const ranges = Array.from({ length: numPoints }, (_, index) => {
      const start = min.plus(interval.times(index));
      return {
        start: start.floor().toNumber(),
        end: start.plus(interval).floor().toNumber(),
        units_count: counts.get(index) ?? 0,
      };
    });
    return {
      num_points: numPointsInput ?? 10,
      ranges,
      min: min.toNumber(),
      max: max.toNumber(),
    };
  }
}
