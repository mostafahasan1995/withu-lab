import { Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { presentBusiness } from '../../users/user.presenter';
import { UnitAdminDecision, UnitStatus } from '../../generated/prisma/client';
import type { Prisma } from '../../generated/prisma/client';
import { NotificationsService } from '../../notifications/notifications.service';
import { PrismaService } from '../../prisma/prisma.service';
import { dayBounds } from '../common/app-days';
import type { Caller } from '../common/caller';
import { CatalogTranslation } from '../common/catalog-translation';
import { problem } from '../common/failures';
import {
  FEATURES,
  MAIN_INFOS,
  PRICES,
  UnitQueries,
} from '../common/unit-queries';
import { UnitPresenter } from '../common/unit.presenter';
import type { UnitRow } from '../common/unit.presenter';
import { UnitExtras } from '../units/unit-extras.service';
import { UnitManagementService } from '../units/unit-management.service';
import { hourPriceValue, UnitParts } from '../units/unit-parts.service';
import type { LongPriceInput } from '../units/unit-parts.service';
import { UpdateWizardDto } from '../units/unit.dto';
import { assertLetters, locationTexts } from '../units/unit-rules';
import { isOne, toText, trimDecimal } from '../common/values';
import { toLocationData } from './location-data';

const NO_PROPERTIES = { id: { in: [] } } satisfies Prisma.PropertyWhereInput;

const isUnitStatus = (value: unknown): value is UnitStatus =>
  typeof value === 'string' && value in UnitStatus;

/** The relations of the property lists: every unit with its prices, rules, features and media. */
const LIST_UNITS = {
  ...PRICES,
  ...FEATURES,
  category: true,
  typeHosting: true,
  unitType: true,
  exceptions: { include: { exception: true }, orderBy: { createdAt: 'asc' } },
  services: { include: { service: true }, orderBy: { createdAt: 'asc' } },
  mainDescriptions: {
    include: { unitMainDescription: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.UnitInclude;

type PropertyRow = Prisma.PropertyGetPayload<{
  include: {
    location: true;
    units: { include: typeof LIST_UNITS };
  };
}>;

/** Properties: owner and admin lists, update and delete, and the unit wizard steps that touch them. */
@Injectable()
export class PropertyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: UnitPresenter,
    private readonly queries: UnitQueries,
    private readonly extras: UnitExtras,
    private readonly units: UnitManagementService,
    private readonly parts: UnitParts,
    private readonly translation: CatalogTranslation,
    private readonly notifications: NotificationsService,
  ) {}

  /** Adds the images of the units and the old `discount_price` to the presented units. */
  private async presentList(
    rows: PropertyRow[],
    format: { longPrices: 'pivot' | 'raw'; names?: boolean },
    withDiscount: boolean,
  ) {
    const allUnits = rows.flatMap((row) => row.units);
    const withImages = await this.queries.withImages(allUnits);
    const imagesOf = new Map(withImages.map((unit) => [unit.id, unit.images]));
    const presented = await Promise.all(
      rows.map(async (row) => {
        const units: UnitRow[] = row.units.map((unit) => ({
          ...unit,
          images: imagesOf.get(unit.id) ?? [],
        }));
        const out = await this.presenter.property(
          { ...row, units },
          {
            longPrices: format.longPrices,
            mainDescriptions: format.names ? 'names' : 'items',
          },
        );
        if (withDiscount) {
          await Promise.all(
            units.map(async (unit, index) => {
              const target = out.units?.[index];
              if (target) {
                target.discount_price = await this.extras.quote({
                  unitId: unit.id,
                  price: unit.price?.price ?? null,
                  rentType: unit.price?.type ?? 'day',
                  from: null,
                  to: null,
                });
              }
            }),
          );
        }
        return out;
      }),
    );
    await this.extras.translateUnitLookups(
      presented.flatMap((property) => property.units ?? []),
    );
    return presented;
  }

  /**
   * Owner list (`business/property`) and public list of a business user (`property/{id}`).
   * The public list (`publicView`) shows only the units an admin accepted.
   */
  list(
    page: PageRequest,
    filters: { search?: string; status?: string; created_at?: string },
    userId: string,
    publicView = false,
  ) {
    const created = filters.created_at ? dayBounds(filters.created_at) : null;
    const where: Prisma.PropertyWhereInput = !isUuid(userId)
      ? NO_PROPERTIES
      : {
          userId,
          isComplete: true,
          deletedAt: null,
          ...(filters.created_at && {
            units: {
              some: {
                deletedAt: null,
                createdAt: created ?? undefined,
                ...(created ? {} : NO_PROPERTIES),
              },
            },
          }),
          ...(filters.search && {
            name: { contains: filters.search, mode: 'insensitive' as const },
          }),
        };
    const unitFilter: Prisma.UnitWhereInput = {
      deletedAt: null,
      isComplete: true,
      ...(publicView && { acceptByAdmin: UnitAdminDecision.accepted }),
      ...(filters.status &&
        (isUnitStatus(filters.status)
          ? { status: filters.status }
          : NO_PROPERTIES)),
    };
    return paginateOrAll(
      async (skip, take) =>
        this.presentList(
          await this.prisma.property.findMany({
            where,
            include: {
              location: true,
              units: {
                where: unitFilter,
                include: LIST_UNITS,
                orderBy: { createdAt: 'asc' },
              },
            },
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          }),
          { longPrices: 'pivot', names: true },
          true,
        ),
      () => this.prisma.property.count({ where }),
      page,
    );
  }

  /** `admin/property`: complete properties with all their units. `name` is an exact match, like before. */
  adminList(
    page: PageRequest,
    filters: { name?: string; status?: string; created_at?: string },
  ) {
    // The last of `status` and `created_at` wins, as in the old repository.
    const unitRule: Prisma.UnitWhereInput | null = filters.created_at
      ? {
          isComplete: true,
          createdAt: dayBounds(filters.created_at) ?? undefined,
          ...(dayBounds(filters.created_at) ? {} : { id: { in: [] } }),
        }
      : filters.status
        ? {
            isComplete: true,
            ...(isUnitStatus(filters.status)
              ? { status: filters.status }
              : { id: { in: [] } }),
          }
        : null;
    const where: Prisma.PropertyWhereInput = {
      deletedAt: null,
      isComplete: true,
      ...(filters.name && {
        name: { equals: filters.name, mode: 'insensitive' as const },
      }),
      ...(unitRule && { units: { some: { deletedAt: null, ...unitRule } } }),
    };
    return paginateOrAll(
      async (skip, take) => {
        const rows = await this.prisma.property.findMany({
          where,
          include: {
            location: true,
            user: true,
            units: {
              where: { deletedAt: null },
              include: LIST_UNITS,
              orderBy: { createdAt: 'asc' },
            },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        });
        const presented = await this.presentList(
          rows.map(({ user: _user, ...row }) => row),
          { longPrices: 'raw', names: true },
          false,
        );
        return presented.map((property, index) => ({
          ...property,
          user: presentBusiness(rows[index].user),
        }));
      },
      () => this.prisma.property.count({ where }),
      page,
    );
  }

  /** `getAllPropertyDataUnits`: complete properties of the owner with their complete units. */
  async allWithUnits(ownerId: string) {
    const rows = await this.prisma.property.findMany({
      where: { userId: ownerId, isComplete: true, deletedAt: null },
      include: {
        units: {
          where: { deletedAt: null, isComplete: true },
          include: {
            ...PRICES,
            services: {
              include: { service: true },
              orderBy: { createdAt: 'asc' },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return Promise.all(
      rows.map((row) => this.presenter.property(row, { longPrices: 'pivot' })),
    );
  }

  /** Who the admin route targets: the given business user when it exists. */
  async businessUserExists(id: string): Promise<boolean> {
    return (
      isUuid(id) &&
      (await this.prisma.user.count({ where: { id, deletedAt: null } })) > 0
    );
  }

  /** `property/show/{id}` of the owner (the old code let any business user read any property). */
  async show(propertyId: string, ownerId: string) {
    const row = isUuid(propertyId)
      ? await this.prisma.property.findFirst({
          where: { id: propertyId, userId: ownerId, deletedAt: null },
          include: {
            location: true,
            units: {
              where: { deletedAt: null },
              include: { category: true, typeHosting: true, ...FEATURES },
              orderBy: { createdAt: 'asc' },
            },
          },
        })
      : null;
    if (!row) {
      return null;
    }
    const property = await this.presenter.property(row);
    await this.extras.translateUnitLookups(property.units ?? []);
    return property;
  }

  /** Properties of the owner that still have units to finish in the wizard. */
  withIncompleteUnits(page: PageRequest, ownerId: string) {
    const where: Prisma.PropertyWhereInput = {
      userId: ownerId,
      deletedAt: null,
      units: { some: { deletedAt: null, isComplete: false } },
    };
    return paginateOrAll(
      async (skip, take) => {
        const rows = await this.prisma.property.findMany({
          where,
          include: {
            units: {
              where: { deletedAt: null, isComplete: false },
              select: {
                id: true,
                title: true,
                propertyId: true,
                isComplete: true,
              },
              orderBy: { createdAt: 'asc' },
            },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        });
        return Promise.all(
          rows.map(async ({ units, ...property }) => ({
            ...(await this.presenter.property(property)),
            units: units.map((unit) => ({
              id: unit.id,
              title: unit.title,
              property_id: unit.propertyId,
              is_complete: 0,
              translated_data: null,
            })),
          })),
        );
      },
      () => this.prisma.property.count({ where }),
      page,
    );
  }

  /** The draft to continue in the wizard: the property with its location and the one unit. */
  async toComplete(propertyId: string, unitId: string, ownerId: string) {
    const row = await this.prisma.property.findFirst({
      where: { id: propertyId, userId: ownerId, deletedAt: null },
      include: {
        location: true,
        units: {
          where: { id: unitId, deletedAt: null },
          include: {
            ...PRICES,
            ...FEATURES,
            ...MAIN_INFOS,
            exceptions: {
              include: { exception: true },
              orderBy: { createdAt: 'asc' },
            },
            services: {
              include: { service: true },
              orderBy: { createdAt: 'asc' },
            },
            mainDescriptions: {
              include: { unitMainDescription: true },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });
    if (!row) {
      return null;
    }
    const { units, ...property } = row;
    const [unit] = await this.queries.withImages(units);
    return {
      ...(await this.presenter.property(property)),
      unit: unit
        ? await this.presenter.unit(unit, { longPrices: 'raw' })
        : null,
    };
  }

  /**
   * Updates a property and its location. Owners change their own, admins any (the owner is notified).
   * `null` when the property is not the caller's (404).
   */
  async update(propertyId: string, body: PropertyChanges, caller: Caller) {
    const current = isUuid(propertyId)
      ? await this.prisma.property.findFirst({
          where: { id: propertyId, deletedAt: null },
        })
      : null;
    if (caller.kind === 'business' && current?.userId !== caller.userId) {
      return null;
    }
    if (!current) {
      throw problem();
    }
    assertLetters([
      ['nameProperty', body.nameProperty],
      ...locationTexts(body.location),
    ]);
    const result = await this.prisma.$transaction(async (db) => {
      const property = await db.property.update({
        where: { id: current.id },
        data: {
          name: body.nameProperty ?? current.name,
          description: body.descriptionProperty ?? current.description,
          isComplete:
            body.is_complete_property === undefined
              ? current.isComplete
              : isOne(body.is_complete_property),
        },
      });
      let location:
        Awaited<ReturnType<typeof db.propertyLocation.upsert>> | undefined;
      if (body.location !== undefined) {
        const data = toLocationData(body.location);
        location = await db.propertyLocation.upsert({
          where: { propertyId: current.id },
          create: { ...data, propertyId: current.id },
          update: data,
        });
      }
      return { property, location };
    });
    await this.translation.propertyChanged(current.id);
    if (result.location) {
      await this.translation.locationChanged(result.location.id);
    }
    if (caller.kind === 'admin') {
      await this.notifications.notify({
        actor: 'business',
        userId: current.userId,
        title: 'تعديل عقار',
        body: `تم تعديل عقارك  ${result.property.uniqueId ?? ''}`,
        targetId: current.id,
        type: 'Property',
      });
    }
    return {
      property: await this.presenter.property(result.property),
      ...(result.location && {
        location: await this.presenter.location(result.location),
      }),
    };
  }

  /**
   * Deletes a property and, like the old observer, everything under its units:
   * deals, favorite lists, reviews, reservations, complaints, then the units with their images.
   */
  async remove(propertyId: string, caller: Caller) {
    const property = isUuid(propertyId)
      ? await this.prisma.property.findFirst({
          where: { id: propertyId, deletedAt: null },
        })
      : null;
    if (!property) {
      return null;
    }
    if (caller.kind === 'business' && property.userId !== caller.userId) {
      return null;
    }
    const now = new Date();
    const units = await this.prisma.unit.findMany({
      where: { propertyId, deletedAt: null },
      select: { id: true, mainImage: true },
    });
    const unitIds = units.map((unit) => unit.id);
    const reserved = await this.prisma.reservedUnit.findMany({
      where: { unitId: { in: unitIds } },
      select: { reservationId: true },
    });
    const reservationIds = reserved.flatMap((row) =>
      row.reservationId ? [row.reservationId] : [],
    );
    const deleted = await this.prisma.$transaction(async (db) => {
      await db.deal.updateMany({
        where: { unitId: { in: unitIds }, deletedAt: null },
        data: { deletedAt: now },
      });
      await db.favorite.deleteMany({
        where: { units: { some: { unitId: { in: unitIds } } } },
      });
      await db.unitReview.updateMany({
        where: { unitId: { in: unitIds }, deletedAt: null },
        data: { deletedAt: now },
      });
      await db.reservation.updateMany({
        where: { id: { in: reservationIds }, deletedAt: null },
        data: { deletedAt: now },
      });
      await db.unitComplaint.updateMany({
        where: { unitId: { in: unitIds }, deletedAt: null },
        data: { deletedAt: now },
      });
      await this.units.softDelete(db, unitIds);
      return db.property.update({
        where: { id: propertyId },
        data: { deletedAt: now },
      });
    });
    return this.presenter.property(deleted);
  }

  /** `updatePropertyUnit`: the wizard's later steps, each part applied when it is sent. */
  async updateWithUnit(dto: UpdateWizardDto, caller: Caller) {
    const has = (value: unknown) => value !== undefined;
    const isSet = (value: unknown) => value !== undefined && value !== null;
    const result: Record<string, unknown> = {};
    const unitId = dto.unit_id;
    const requireUnit = () => {
      if (!unitId) {
        throw problem();
      }
      return unitId;
    };

    if (
      has(dto.nameProperty) ||
      has(dto.descriptionProperty) ||
      has(dto.location) ||
      has(dto.is_complete_property)
    ) {
      if (!dto.property_id) {
        throw problem();
      }
      Object.assign(
        result,
        await this.update(dto.property_id, propertyChanges(dto), caller),
      );
    }
    if (unitId !== undefined) {
      result.unit = await this.units.updateData(unitId, dto, caller);
    }
    if (isSet(dto.features)) {
      result.features = await this.units.updateFeatures(
        requireUnit(),
        dto.features,
      );
    }
    if (isSet(dto.mainInfo)) {
      result.mainInfo = await this.units.updateTypeWithMainInfo(requireUnit(), {
        unit_type_id: dto.unit_type_id,
        mainInfo: dto.mainInfo,
        num_person_guest: dto.num_person_guest,
      });
    }
    if (isSet(dto.mainItems)) {
      result.mainItems = await this.units.updateMainItems(
        requireUnit(),
        dto.mainItems,
      );
    }
    if (has(dto.price) && has(dto.type)) {
      const id = requireUnit();
      result.price = await this.parts.upsertPrice(
        this.prisma,
        id,
        dto.price,
        dto.type ?? 'day',
        dto.hour_price,
      );
    } else if (has(dto.hour_price)) {
      // Only the hour price: it goes on the saved price row.
      await this.prisma.price.updateMany({
        where: { unitId: requireUnit() },
        data: { hourPrice: hourPriceValue(dto.hour_price) },
      });
      result.hour_price = trimDecimal(hourPriceValue(dto.hour_price));
    }
    if (has(dto.last_week_price)) {
      result.last_week_price = await this.parts.upsertLastWeekPrices(
        this.prisma,
        requireUnit(),
        asList(dto.last_week_price),
      );
    }
    if (has(dto.services)) {
      result.services = await this.units.updateServices(
        requireUnit(),
        dto.services,
      );
    }
    if (has(dto.long_time_prices)) {
      result.long_time_prices = await this.parts.upsertLongPrices(
        this.prisma,
        requireUnit(),
        asList<LongPriceInput>(dto.long_time_prices),
      );
    }
    // The old `$result = []` counts as empty, so the route answers 404.
    return Object.keys(result).length === 0 ? [] : result;
  }
}

/** Property fields a wizard step may change. */
export interface PropertyChanges {
  nameProperty?: string;
  descriptionProperty?: string;
  is_complete_property?: unknown;
  location?: unknown;
}

function propertyChanges(dto: UpdateWizardDto): PropertyChanges {
  return {
    nameProperty:
      dto.nameProperty === undefined ? undefined : toText(dto.nameProperty),
    descriptionProperty:
      dto.descriptionProperty === undefined
        ? undefined
        : toText(dto.descriptionProperty),
    is_complete_property: dto.is_complete_property,
    location: dto.location,
  };
}

function asList<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}
