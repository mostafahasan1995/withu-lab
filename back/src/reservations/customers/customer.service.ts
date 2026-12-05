import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { dateColumn } from '../../catalog/common/app-days';
import { ruleKeyFailure } from '../../catalog/common/failures';
import { UnitPresenter } from '../../catalog/common/unit.presenter';
import { dateToString, trimDecimal } from '../../catalog/common/values';
import { sum } from '../../common/money';
import {
  paginateOrAll,
  type PageRequest,
} from '../../common/pagination/paginate';
import {
  toApiRow,
  toLaravelTimestamp,
} from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { BusinessTenant, Prisma } from '../../generated/prisma/client';
import { dbDateTime } from '../../infra/http/resource-format';
import { PrismaService } from '../../prisma/prisma.service';
import { presentBusiness, presentOrdinary } from '../../users/user.presenter';
import type { AddCustomerDto, UpdateCustomerDto } from './customer.dto';

const present = (row: BusinessTenant) => ({
  ...toApiRow(row, ['dateOfBirth']),
  date_of_birth: row.dateOfBirth ? dateToString(row.dateOfBirth) : null,
});

const isType = (value: string): value is 'individual' | 'company' =>
  value === 'individual' || value === 'company';

/** Nothing matches: a filter value the old column could never hold. */
const NO_MATCH = { id: { in: [] as string[] } };

export interface CustomerSearch {
  phone?: string;
  type?: string;
  tax_number?: string;
  type_account?: string;
  /** Part of the name, company or phone (the lessor's own customers, `type=1`, only). */
  q?: string;
}

/** Longest `q` looked at. */
const QUERY_MAX = 100;

/**
 * The list's free text search: part of the name, company, phone, identity number or the
 * readable number (a leading `#` is ignored). Nothing to look for gives no condition.
 */
export function customerTextWhere(
  q: string | undefined,
): Prisma.BusinessTenantWhereInput {
  const text = (q ?? '').trim().slice(0, QUERY_MAX).replace(/^#/, '').trim();
  if (!text) return {};
  const like = { contains: text, mode: 'insensitive' as const };
  return {
    OR: [
      { username: like },
      { companyName: like },
      { phone: like },
      { identityResidence: like },
      { uniqueId: like },
    ],
  };
}

/** The customer list of a lessor (`business_tenants`). */
@Injectable()
export class CustomerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: UnitPresenter,
  ) {}

  /** Adds a tenant to the list; a phone that is not an account yet gets a bare tenant account. */
  async add(lessorId: string, dto: AddCustomerDto) {
    const existing = await this.prisma.businessTenant.count({
      where: { userId: lessorId, phone: dto.phone, deletedAt: null },
    });
    if (existing > 0) {
      throw new UnprocessableEntityException(
        'reservations.customer_phone_exists',
      );
    }
    const row = await this.prisma.$transaction(async (tx) => {
      const account =
        (await tx.userOrdinary.findUnique({ where: { phone: dto.phone } })) ??
        (await tx.userOrdinary.create({
          data: { phone: dto.phone, status: 'active' },
        }));
      return tx.businessTenant.create({
        data: {
          ...this.columns(dto),
          userId: lessorId,
          userOrdinaryId: account.id,
        },
      });
    });
    return present(row);
  }

  /** The lessor's customers, newest first; `type` and the text search `q` narrow them. */
  filtered(
    lessorId: string,
    type: string | undefined,
    page: PageRequest,
    q?: string,
  ) {
    const where: Prisma.BusinessTenantWhereInput = {
      userId: lessorId,
      deletedAt: null,
      ...(type && (isType(type) ? { type } : NO_MATCH)),
      ...customerTextWhere(q),
    };
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.businessTenant.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            skip,
            take,
          })
        ).map(present),
      () => this.prisma.businessTenant.count({ where }),
      page,
    );
  }

  /**
   * Looks a tenant up by phone, tax number or type among the lessor's customers (`type=1`, also
   * by part of the name or phone with `q`) or among all active tenant accounts.
   */
  search(lessorId: string, search: CustomerSearch, page: PageRequest) {
    const kind = search.type_account;
    const typeFilter = kind && (isType(kind) ? { type: kind } : NO_MATCH);
    const common = {
      ...(search.phone && { phone: search.phone }),
      ...typeFilter,
    };
    if (search.type === '1') {
      const text = (search.q ?? '').trim().slice(0, QUERY_MAX);
      const like = { contains: text, mode: 'insensitive' as const };
      const where: Prisma.BusinessTenantWhereInput = {
        ...common,
        userId: lessorId,
        deletedAt: null,
        ...(text && {
          OR: [{ username: like }, { companyName: like }, { phone: like }],
        }),
      };
      return paginateOrAll(
        async (skip, take) =>
          (
            await this.prisma.businessTenant.findMany({
              where,
              orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
              skip,
              take,
            })
          ).map((row) => ({
            id: row.id,
            user_ordinary_id: row.userOrdinaryId,
            username: row.username,
            company_name: row.companyName,
            phone: row.phone,
            type: row.type,
          })),
        () => this.prisma.businessTenant.count({ where }),
        page,
      );
    }
    const where: Prisma.UserOrdinaryWhereInput = {
      ...common,
      status: 'active',
      deletedAt: null,
      ...(search.tax_number && { taxNumber: search.tax_number }),
    };
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.userOrdinary.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            skip,
            take,
          })
        ).map(presentOrdinary),
      () => this.prisma.userOrdinary.count({ where }),
      page,
    );
  }

  /** The tenant accounts of the lessor's customers (the old route listed every tenant account). */
  async all(lessorId: string) {
    const rows = await this.prisma.userOrdinary.findMany({
      where: {
        deletedAt: null,
        lessorCustomers: { some: { userId: lessorId, deletedAt: null } },
      },
      select: { id: true, username: true, companyName: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map(({ id, username, companyName }) => ({
      id,
      username,
      company_name: companyName,
    }));
  }

  /** A customer's reservations with this lessor; null when the tenant is not the lessor's customer. */
  async reservations(lessorId: string, ordinaryId: string) {
    if (!isUuid(ordinaryId)) {
      return null;
    }
    const customer = await this.prisma.businessTenant.findFirst({
      where: { userId: lessorId, userOrdinaryId: ordinaryId, deletedAt: null },
      include: { userOrdinary: true },
    });
    if (!customer?.userOrdinary) {
      return null;
    }
    const { userOrdinary, ...record } = customer;
    const rows = await this.prisma.reservation.findMany({
      where: { userId: lessorId, userOrdinaryId: ordinaryId, deletedAt: null },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      include: {
        reservedUnits: {
          include: { unit: { select: { id: true, title: true } } },
        },
        property: { include: { location: true, user: true } },
      },
    });
    return {
      customer: presentOrdinary(userOrdinary),
      /** The lessor's own record of the customer (what the list shows and the edit changes). */
      business_customer: present(record),
      The_total_amount: sum(rows.map((row) => row.totalPrice)).toFixed(2),
      num_reservations: rows.length,
      last_reservation: rows[0] ? toLaravelTimestamp(rows[0].createdAt) : null,
      reservations: await Promise.all(
        rows.map(async (row) => ({
          id: row.id,
          unique_id: row.uniqueId,
          total_price: trimDecimal(row.totalPrice),
          created_at: toLaravelTimestamp(row.createdAt),
          property_id: row.propertyId,
          property:
            row.property &&
            (await this.presenter.property({
              ...row.property,
              user: presentBusiness(row.property.user),
            })),
          units: row.reservedUnits.flatMap((item) =>
            item.unit
              ? [
                  {
                    ...item.unit,
                    reservation_details: {
                      reservation_id: item.reservationId,
                      unit_id: item.unitId,
                      id: item.id,
                      from: dbDateTime(item.from),
                      to: dbDateTime(item.to),
                      created_at: toLaravelTimestamp(item.createdAt),
                      updated_at: toLaravelTimestamp(item.updatedAt),
                    },
                  },
                ]
              : [],
          ),
        })),
      ),
    };
  }

  /** Updates the lessor's own customer record; returns how many rows changed. */
  async update(lessorId: string, ordinaryId: string, dto: UpdateCustomerDto) {
    await this.requireOwn(lessorId, ordinaryId);
    const { count } = await this.prisma.businessTenant.updateMany({
      where: { userId: lessorId, userOrdinaryId: ordinaryId, deletedAt: null },
      data: this.columns(dto),
    });
    return count;
  }

  async remove(lessorId: string, ordinaryId: string) {
    await this.requireOwn(lessorId, ordinaryId);
    const { count } = await this.prisma.businessTenant.updateMany({
      where: { userId: lessorId, userOrdinaryId: ordinaryId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return count;
  }

  /** Old `exists` + `CustomerBelongsToBusiness` rules. */
  private async requireOwn(lessorId: string, ordinaryId: string) {
    const rows = isUuid(ordinaryId)
      ? await this.prisma.businessTenant.findMany({
          where: { userOrdinaryId: ordinaryId, deletedAt: null },
          select: { userId: true },
        })
      : [];
    if (rows.length === 0) {
      throw ruleFailure('user_ordinary_id', 'exists');
    }
    if (!rows.some((row) => row.userId === lessorId)) {
      throw ruleKeyFailure(
        'user_ordinary_id',
        'customer_not_belongs_to_business',
        'you cannot make this action about customer not in your customers',
      );
    }
  }

  private columns(
    dto: UpdateCustomerDto,
  ): Partial<Prisma.BusinessTenantUncheckedCreateInput> {
    return {
      username: dto.username,
      companyName: dto.company_name,
      identityResidence: dto.identity_residence,
      identityType: dto.identity_type,
      nationality: dto.nationality,
      phone: dto.phone,
      city: dto.city,
      country: dto.country,
      type: dto.type,
      taxNumber: dto.tax_number,
      commercialRegister: dto.commercial_register,
      fullAddress: dto.full_address,
      nationalAddressCountry: dto.national_address_country,
      nationalAddressStreet: dto.national_address_street,
      nationalAddressPostalCode: dto.national_address_postal_code,
      nationalAddressSubNumber: dto.national_address_sub_number,
      nationalAddressBuildingNum: dto.national_address_building_num,
      nationalAddressNeighborhood: dto.national_address_neighborhood,
      dateOfBirth: dto.date_of_birth
        ? dateColumn(dto.date_of_birth.slice(0, 10))
        : undefined,
    };
  }
}
