import { Injectable } from '@nestjs/common';
import { ELECTRONIC_INVOICE_MORPH_TYPE } from '../../common/morph-types';
import { normalizePhone } from '../../common/phone/normalize-phone';
import { PageRequest, paginate } from '../../common/pagination/paginate';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { Prisma } from '../../generated/prisma/client';
import { apiRow, idOrNull, missing } from '../../hr/hr-support';
import { presentEInvoice } from '../../e-invoices/e-invoice-presenter';
import { PrismaService } from '../../prisma/prisma.service';
import { WarehouseDto, WarehouseUpdateDto } from '../lookups/lookup.dto';
import { assertOwned } from '../warehouse-support';

const uniquePerUser = (path: string) =>
  new ValidationFailedException([
    {
      path,
      rule: 'unique_per_user',
      args: {},
      fallback: `The ${path} must be unique for this user.`,
    },
  ]);

type WarehouseRow = Prisma.WareHouseGetPayload<{
  include: { city: true; products: true };
}> & { _count: { products: number } };

@Injectable()
export class WarehousesService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string, page: PageRequest, search?: string) {
    const where: Prisma.WareHouseWhereInput = {
      userId,
      deletedAt: null,
      ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
    };
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.wareHouse.findMany({
            where,
            include: {
              city: true,
              products: { where: { deletedAt: null } },
              _count: { select: { products: { where: { deletedAt: null } } } },
            },
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map((row) => this.toJson(row as WarehouseRow)),
      () => this.prisma.wareHouse.count({ where }),
      page,
    );
  }

  /** The warehouse with its products and their brand, category and units; null when it is not found. */
  async show(userId: string, id: string) {
    const row = idOrNull(id)
      ? await this.prisma.wareHouse.findFirst({
          where: { id, userId, deletedAt: null },
          include: {
            city: true,
            products: {
              where: { deletedAt: null },
              include: {
                productBrand: true,
                productCategory: true,
                purchaseUnit: true,
                productUnit: true,
              },
            },
            _count: { select: { products: { where: { deletedAt: null } } } },
          },
        })
      : null;
    if (!row) {
      return null;
    }
    const { products, ...rest } = row;
    return {
      ...this.toJson({ ...rest, products: [] } as unknown as WarehouseRow),
      products: products.map(
        ({
          productBrand,
          productCategory,
          purchaseUnit,
          productUnit,
          ...product
        }) => ({
          ...apiRow(product),
          product_brand: productBrand && apiRow(productBrand),
          product_category: productCategory && apiRow(productCategory),
          purchase_unit: purchaseUnit && apiRow(purchaseUnit),
          product_unit: productUnit && apiRow(productUnit),
        }),
      ),
    };
  }

  /**
   * Sales e-invoices of the owner with at least one line whose product is stored in this
   * warehouse (newest first). Each invoice carries only those lines as `products`. 400 for a
   * missing or deleted warehouse, or one of another user.
   */
  async invoices(userId: string, id: string, page: PageRequest) {
    assertOwned(
      idOrNull(id)
        ? await this.prisma.wareHouse.findUnique({ where: { id } })
        : null,
      userId,
    );
    const lineWhere: Prisma.ElectronicInvoiceProductWhereInput = {
      invoiceableType: ELECTRONIC_INVOICE_MORPH_TYPE,
      electronicInvoiceId: null,
      item: { wareHouseId: id },
    };
    const invoiceIds = (
      await this.prisma.electronicInvoiceProduct.findMany({
        where: lineWhere,
        select: { invoiceableId: true },
        distinct: ['invoiceableId'],
      })
    ).flatMap((line) => (line.invoiceableId ? [line.invoiceableId] : []));
    const where: Prisma.ElectronicInvoiceWhereInput = {
      id: { in: invoiceIds },
      from: userId,
    };
    return paginate(
      async (skip, take) => {
        const rows = await this.prisma.electronicInvoice.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        });
        const lines = await this.prisma.electronicInvoiceProduct.findMany({
          where: {
            ...lineWhere,
            invoiceableId: { in: rows.map((row) => row.id) },
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
        return rows.map((row) =>
          presentEInvoice(
            row,
            lines.filter((line) => line.invoiceableId === row.id),
          ),
        );
      },
      () => this.prisma.electronicInvoice.count({ where }),
      page,
    );
  }

  async create(userId: string, dto: WarehouseDto) {
    const phone = normalizePhone(dto.phone);
    if (!phone) {
      throw new ValidationFailedException([
        {
          path: 'phone',
          rule: 'required',
          args: {},
          fallback: 'The phone field is required.',
        },
      ]);
    }
    await this.assertUnique(userId, { phone, email: dto.email });
    await this.assertCity(dto.city_id);
    return apiRow(
      await this.prisma.wareHouse.create({
        data: {
          userId,
          name: dto.name,
          phone,
          country: dto.country,
          cityId: dto.city_id,
          street: dto.street,
          email: dto.email,
        },
      }),
    );
  }

  async update(userId: string, id: string, dto: WarehouseUpdateDto) {
    assertOwned(
      idOrNull(id)
        ? await this.prisma.wareHouse.findUnique({ where: { id } })
        : null,
      userId,
    );
    const phone = dto.phone
      ? (normalizePhone(dto.phone) ?? undefined)
      : undefined;
    await this.assertUnique(userId, { phone, email: dto.email }, id);
    if (dto.city_id) {
      await this.assertCity(dto.city_id);
    }
    return apiRow(
      await this.prisma.wareHouse.update({
        where: { id },
        data: {
          name: dto.name,
          phone,
          country: dto.country,
          cityId: dto.city_id,
          street: dto.street,
          email: dto.email,
        },
      }),
    );
  }

  async remove(userId: string, id: string) {
    if (idOrNull(id)) {
      await this.prisma.wareHouse.updateMany({
        where: { id, userId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
    return null;
  }

  private async assertCity(id: string) {
    if (!(await this.prisma.city.findUnique({ where: { id } }))) {
      throw missing('city_id');
    }
  }

  /** `UniquePerUser`: phone and email are unique among the user's warehouses. */
  private async assertUnique(
    userId: string,
    fields: { phone?: string; email?: string },
    ignoreId?: string,
  ) {
    for (const [path, value] of Object.entries(fields)) {
      if (value === undefined) {
        continue;
      }
      const taken = await this.prisma.wareHouse.findFirst({
        where: {
          userId,
          [path]: value,
          id: { not: ignoreId },
        } as Prisma.WareHouseWhereInput,
      });
      if (taken) {
        throw uniquePerUser(path);
      }
    }
  }

  private toJson(row: WarehouseRow) {
    const { city, products, _count, ...warehouse } = row;
    return {
      ...apiRow(warehouse),
      city: city && apiRow(city),
      products: products.map((product) => apiRow(product)),
      products_count: _count.products,
    };
  }
}
