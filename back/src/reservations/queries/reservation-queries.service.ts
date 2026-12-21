import { Injectable } from '@nestjs/common';
import { fromAppDateTime } from '../../common/serialization/app-time';
import { localToday } from '../../catalog/common/app-days';
import { UnitPresenter } from '../../catalog/common/unit.presenter';
import { FEATURES, MAIN_INFOS } from '../../catalog/common/unit-queries';
import {
  paginateOrAll,
  type PageRequest,
} from '../../common/pagination/paginate';
import {
  toApiRow,
  toLaravelTimestamp,
} from '../../common/serialization/to-api-row';
import { trimDecimal } from '../../catalog/common/values';
import { isUuid } from '../../common/validation/is-uuid';
import type { Prisma } from '../../generated/prisma/client';
import { dbDateTime } from '../../infra/http/resource-format';
import { PrismaService } from '../../prisma/prisma.service';
import { presentBusiness, presentOrdinary } from '../../users/user.presenter';
import { canCancel, type CancelTerms } from '../common/cancel-terms';
import { presentReservation } from '../common/reservation-presenter';
import { reviewFlags } from '../common/stay-review';
import { presentTerms } from '../terms/terms.service';
import {
  paymentLinesOf,
  searchWhere,
  withBankNames,
  type PaymentLine,
} from './reservation-search';

/** Who is asking: a lessor and a tenant see their own reservations, the admin sees all. */
export type ReservationScope =
  | { kind: 'business'; id: string }
  | { kind: 'ordinary'; id: string }
  | { kind: 'admin' };

export interface ReservationFilters {
  id?: string;
  status?: string;
  from_date?: string;
  to_date?: string;
  /** Reservations that booked this unit. */
  unit_id?: string;
  /** Reservations with a payment in this state. */
  payment_status?: string;
  /** Part of the booking number (`BN000123`, a leading `#` is ignored) or of the guest's name. */
  search?: string;
  /** `oldest`: oldest first; anything else: newest first. */
  sort?: string;
}

const STATUSES = ['cancel', 'accept', 'pending', 'payment_pending'];
const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'cancelled'];
const NO_MATCH: Prisma.ReservationWhereInput = { id: { in: [] } };

const TENANT_BRIEF = {
  select: {
    id: true,
    username: true,
    companyName: true,
    type: true,
    phone: true,
    country: true,
    city: true,
  },
} as const;

/** A guest of one lessor: `lessorId:tenantId`. */
const guestKey = (row: {
  userId: string | null;
  userOrdinaryId: string | null;
}) => `${row.userId ?? ''}:${row.userOrdinaryId ?? ''}`;

const pivot = (item: {
  id: string;
  reservationId: string | null;
  unitId: string | null;
  from: Date | null;
  to: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  reservation_details: {
    reservation_id: item.reservationId,
    unit_id: item.unitId,
    id: item.id,
    from: dbDateTime(item.from),
    to: dbDateTime(item.to),
    created_at: toLaravelTimestamp(item.createdAt),
    updated_at: toLaravelTimestamp(item.updatedAt),
  },
});

/** Reads reservations (lists and details) for lessors, tenants and the admin. */
@Injectable()
export class ReservationQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: UnitPresenter,
  ) {}

  /** `reservation` list: filtered by status and by start / end date, with `can_cancel`. */
  async list(
    scope: ReservationScope,
    filters: ReservationFilters,
    page: PageRequest,
  ) {
    const where = this.listWhere(scope, filters);
    const terms = new Map<string, CancelTerms | null>();
    return paginateOrAll(
      async (skip, take) => {
        const rows = await this.prisma.reservation.findMany({
          where,
          include: {
            userOrdinary: TENANT_BRIEF,
            property: { select: { id: true, name: true, location: true } },
            reservedUnits: { include: { unit: true } },
            unitReview: { select: { id: true } },
          },
          orderBy: [
            { createdAt: filters.sort === 'oldest' ? 'asc' : 'desc' },
            { id: 'asc' },
          ],
          skip,
          take,
        });
        const today = localToday();
        const saved =
          scope.kind === 'admin' ? await this.savedGuests(rows) : null;
        const now = new Date();
        return Promise.all(
          rows.map(async ({ unitReview, ...row }) => {
            const key = row.userId ?? '';
            if (!terms.has(key)) terms.set(key, await this.termsOf(row.userId));
            return {
              ...presentReservation(row),
              ...this.guestReview(scope, row, unitReview, now),
              user_ordinary: row.userOrdinary && {
                id: row.userOrdinary.id,
                username: row.userOrdinary.username,
                company_name: row.userOrdinary.companyName,
                type: row.userOrdinary.type,
                phone: row.userOrdinary.phone,
                country: row.userOrdinary.country,
                city: row.userOrdinary.city,
              },
              property: row.property && {
                id: row.property.id,
                name: row.property.name,
                location:
                  row.property.location &&
                  (await this.presenter.location(row.property.location)),
              },
              units: await this.units(row.reservedUnits),
              // Admin: the guest as their lessor saved them (reception guests are named there).
              ...(saved && { customer: saved.get(guestKey(row)) ?? null }),
              can_cancel: canCancel(
                row.status,
                row.from ? (dbDateTime(row.from)?.slice(0, 10) ?? null) : null,
                today,
                terms.get(key) ?? null,
              ),
            };
          }),
        );
      },
      () => this.prisma.reservation.count({ where }),
      page,
    );
  }

  /** The lessor's list with filters; `per_page` 0 returns a plain array. Dates filter `created_at`. */
  listOwn(
    scope: ReservationScope,
    filters: ReservationFilters,
    page: PageRequest,
  ) {
    const created = this.createdBetween(filters);
    const where: Prisma.ReservationWhereInput = {
      ...this.owner(scope),
      deletedAt: null,
      ...(filters.id && (isUuid(filters.id) ? { id: filters.id } : NO_MATCH)),
      ...(filters.status &&
        (STATUSES.includes(filters.status)
          ? { status: filters.status as never }
          : NO_MATCH)),
      ...(created ? { createdAt: created } : NO_MATCH),
      ...this.unitAndPayment(filters),
    };
    return paginateOrAll(
      async (skip, take) => {
        const rows = await this.prisma.reservation.findMany({
          where,
          include: {
            userOrdinary: true,
            property: { select: { id: true, name: true, location: true } },
            reservedUnits: { include: { unit: true } },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        });
        return Promise.all(
          rows.map(async (row) => ({
            ...presentReservation(row),
            user_ordinary:
              row.userOrdinary && presentOrdinary(row.userOrdinary),
            property: row.property && {
              id: row.property.id,
              name: row.property.name,
              location:
                row.property.location &&
                (await this.presenter.location(row.property.location)),
            },
            units: await this.units(row.reservedUnits),
          })),
        );
      },
      () => this.prisma.reservation.count({ where }),
      page,
    );
  }

  /** One reservation with its property, lessor, tenant and units; null when the caller may not see it. */
  async show(scope: ReservationScope, id: string) {
    if (!isUuid(id)) {
      return null;
    }
    const row = await this.prisma.reservation.findFirst({
      where: { id, deletedAt: null, ...this.owner(scope) },
      include: {
        userOrdinary: true,
        property: { include: { location: true, user: true } },
        reservedUnits: {
          include: { unit: { include: { ...MAIN_INFOS, ...FEATURES } } },
        },
        invoice: { select: { paymentMethods: true } },
        notes: { orderBy: { createdAt: 'asc' } },
        payments: {
          where: { status: 'paid' },
          select: { provider: true, amount: true },
          orderBy: { createdAt: 'asc' },
        },
        unitReview: { select: { id: true } },
      },
    });
    if (!row) {
      return null;
    }
    const lessor = row.property?.user;
    const terms = lessor
      ? await this.prisma.termsConditionsUser.findUnique({
          where: { userId: lessor.id },
        })
      : null;
    // The lessor's own record of the guest: the caller's for a lessor, the booking's for the admin.
    const lessorId =
      scope.kind === 'business'
        ? scope.id
        : scope.kind === 'admin'
          ? row.userId
          : null;
    const customer =
      lessorId && row.userOrdinaryId
        ? await this.prisma.businessTenant.findFirst({
            where: {
              userId: lessorId,
              userOrdinaryId: row.userOrdinaryId,
              deletedAt: null,
            },
            orderBy: { createdAt: 'asc' },
          })
        : null;
    // The invoice and the payments only give `payment_lines`, not keys of their own.
    const { invoice, payments, notes, unitReview, ...reservation } = row;
    const lines = paymentLinesOf(invoice?.paymentMethods, payments);
    return {
      ...presentReservation(reservation),
      ...this.guestReview(scope, reservation, unitReview, new Date()),
      payment_lines: withBankNames(
        lines,
        await this.lessorBanks(row.userId, lines),
      ),
      notes: notes.map((note) => ({ id: note.id, note: note.note })),
      // The guest as the lessor saved them in the customer list (reception guests).
      ...(scope.kind !== 'ordinary' && {
        customer: customer && toApiRow(customer, ['updatedAt']),
      }),
      property:
        row.property &&
        (await this.presenter.property({
          ...row.property,
          user: lessor && {
            ...presentBusiness(lessor),
            terms_conditions_user: terms && presentTerms(terms),
          },
        })),
      user_ordinary: row.userOrdinary && presentOrdinary(row.userOrdinary),
      units: await this.units(row.reservedUnits),
    };
  }

  /** The lessor's own bank accounts named by the payment lines (deleted ones too). */
  private async lessorBanks(lessorId: string | null, lines: PaymentLine[]) {
    const ids = [
      ...new Set(
        lines.flatMap((line) =>
          line.bank_id && isUuid(line.bank_id) ? [line.bank_id] : [],
        ),
      ),
    ];
    if (!lessorId || !ids.length) {
      return [];
    }
    return this.prisma.bankAccount.findMany({
      where: { id: { in: ids }, userId: lessorId },
      select: { id: true, bankName: true, accountName: true },
    });
  }

  /** Active, complete, available units of the lessor's complete properties (for the booking form). */
  async unitsForBooking(lessorId: string) {
    const rows = await this.prisma.unit.findMany({
      where: {
        status: 'active',
        isComplete: true,
        reservationStatus: 'available',
        deletedAt: null,
        property: {
          is: { userId: lessorId, isComplete: true, deletedAt: null },
        },
      },
      select: {
        id: true,
        title: true,
        propertyId: true,
        status: true,
        reservationStatus: true,
        numPersonGuest: true,
        property: { select: { id: true, name: true } },
        price: { select: { type: true, price: true } },
        services: {
          select: {
            service: {
              select: { id: true, name: true, price: true, required: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      property_id: row.propertyId,
      status: row.status,
      reservation_status: row.reservationStatus,
      property: row.property,
      // What the booking form needs to pick units of one rent type and the extra services.
      rent_type: row.price?.type ?? null,
      price: row.price?.price == null ? null : trimDecimal(row.price.price),
      num_person_guest: row.numPersonGuest,
      services: row.services.flatMap(({ service }) =>
        service
          ? [
              {
                id: service.id,
                name: service.name,
                price: trimDecimal(service.price),
                required: service.required,
              },
            ]
          : [],
      ),
    }));
  }

  private async units(
    items: (Parameters<typeof pivot>[0] & {
      unit: Parameters<UnitPresenter['unit']>[0] | null;
    })[],
  ) {
    return Promise.all(
      items.flatMap((item) =>
        item.unit
          ? [
              this.presenter
                .unit(item.unit)
                .then((unit) => ({ ...unit, ...pivot(item) })),
            ]
          : [],
      ),
    );
  }

  /**
   * The lessors' own records of the guests of these reservations (`business_tenants`, oldest
   * first), by `guestKey`: id and names only.
   */
  private async savedGuests(
    rows: { userId: string | null; userOrdinaryId: string | null }[],
  ) {
    const pairs = rows.flatMap((row) =>
      row.userId && row.userOrdinaryId
        ? [{ userId: row.userId, userOrdinaryId: row.userOrdinaryId }]
        : [],
    );
    const found = pairs.length
      ? await this.prisma.businessTenant.findMany({
          where: { deletedAt: null, OR: pairs },
          select: {
            id: true,
            userId: true,
            userOrdinaryId: true,
            username: true,
            companyName: true,
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        })
      : [];
    const byGuest = new Map<
      string,
      { id: string; username: string | null; company_name: string | null }
    >();
    for (const row of found) {
      const key = guestKey(row);
      if (!byGuest.has(key)) {
        byGuest.set(key, {
          id: row.id,
          username: row.username,
          company_name: row.companyName,
        });
      }
    }
    return byGuest;
  }

  /**
   * The guest's own answers say whether the booking was reviewed and whether «قيّم إقامتك» is
   * open (src/reservations/common/stay-review.ts); the lessor's and the admin's are unchanged.
   */
  private guestReview(
    scope: ReservationScope,
    row: Parameters<typeof reviewFlags>[0] & {
      reservedUnits: { unit: object | null }[];
    },
    review: { id: string } | null,
    now: Date,
  ) {
    if (scope.kind !== 'ordinary') return {};
    return reviewFlags(
      row,
      review !== null,
      row.reservedUnits.some((item) => item.unit !== null),
      now,
    );
  }

  private termsOf(userId: string | null) {
    return userId
      ? this.prisma.termsConditionsUser.findUnique({ where: { userId } })
      : Promise.resolve(null);
  }

  private owner(scope: ReservationScope): Prisma.ReservationWhereInput {
    if (scope.kind === 'business') return { userId: scope.id };
    if (scope.kind === 'ordinary') return { userOrdinaryId: scope.id };
    return {};
  }

  private listWhere(
    scope: ReservationScope,
    filters: ReservationFilters,
  ): Prisma.ReservationWhereInput {
    const from = filters.from_date
      ? fromAppDateTime(filters.from_date)
      : undefined;
    const to = filters.to_date ? fromAppDateTime(filters.to_date) : undefined;
    const invalid =
      (filters.status && !STATUSES.includes(filters.status)) ||
      (filters.from_date && !from) ||
      (filters.to_date && !to);
    if (invalid) {
      return NO_MATCH;
    }
    const search = searchWhere(scope, filters.search);
    return {
      ...this.owner(scope),
      deletedAt: null,
      ...(filters.status && { status: filters.status as never }),
      ...(from && { from: { gte: from } }),
      ...(to && { to: { lte: to } }),
      ...this.unitAndPayment(filters),
      ...(search && { OR: search }),
    };
  }

  /** The `unit_id` and `payment_status` filters; a value that cannot match gives no rows. */
  private unitAndPayment(
    filters: ReservationFilters,
  ): Prisma.ReservationWhereInput {
    const { unit_id: unitId, payment_status: paymentStatus } = filters;
    const and: Prisma.ReservationWhereInput[] = [];
    if (unitId) {
      and.push(
        isUuid(unitId) ? { reservedUnits: { some: { unitId } } } : NO_MATCH,
      );
    }
    if (paymentStatus) {
      and.push(
        PAYMENT_STATUSES.includes(paymentStatus)
          ? { payments: { some: { status: paymentStatus as never } } }
          : NO_MATCH,
      );
    }
    return and.length ? { AND: and } : {};
  }

  private createdBetween(
    filters: ReservationFilters,
  ): Prisma.DateTimeFilter | null {
    const from = filters.from_date
      ? fromAppDateTime(filters.from_date)
      : undefined;
    const to = filters.to_date ? fromAppDateTime(filters.to_date) : undefined;
    if ((filters.from_date && !from) || (filters.to_date && !to)) {
      return null;
    }
    return { ...(from && { gte: from }), ...(to && { lte: to }) };
  }
}
