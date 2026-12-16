import { Inject, Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { assertImageUpload } from '../../common/validation/uploaded-image';
import { Prisma } from '../../generated/prisma/client';
import { apiRow, idOrNull } from '../../hr/hr-support';
import {
  FILE_STORAGE,
  type StorageAdapter,
  type UploadedFile,
} from '../../infra/storage/storage.types';
import { normalizePhone } from '../../common/phone/normalize-phone';
import { PrismaService } from '../../prisma/prisma.service';
import { assertOwned } from '../warehouse-support';
import {
  AddCategoryDto,
  BrandDto,
  BrandUpdateDto,
  SupplierDto,
  SupplierUpdateDto,
  UnitDto,
  UpdateCategoryDto,
} from './lookup.dto';

const BRAND_FOLDER = 'images/ERP/Warehouse/ProductBrand';

const uniquePerUser = (path: string) =>
  new ValidationFailedException([
    {
      path,
      rule: 'unique_per_user',
      args: {},
      fallback: `The ${path} must be unique for this user.`,
    },
  ]);

/** Longest search text that is used (the rest is ignored). */
const SEARCH_MAX = 100;

/**
 * List search of the inventory lookups: one of the text `fields` contains it (case-insensitive),
 * or the readable id is it (`#12` or `12`). Only the first 100 characters are used.
 */
export function lookupSearch<F extends string>(
  search: unknown,
  fields: readonly F[],
) {
  const text =
    typeof search === 'string' ? search.trim().slice(0, SEARCH_MAX) : '';
  if (!text) return {};
  const contains = { contains: text, mode: 'insensitive' as const };
  return {
    OR: [
      ...fields.map(
        (field) => ({ [field]: contains }) as Record<F, typeof contains>,
      ),
      { uniqueId: text.replace(/^#/, '') },
    ],
  };
}

/** Supplier list search: any text field contains it, or the readable id is it (`#12` or `12`). */
export function supplierSearch(search: unknown): Prisma.SupplierWhereInput {
  return lookupSearch(search, [
    'name',
    'companyName',
    'phone',
    'email',
    'address',
  ]);
}

/** Truthy values of a multipart / JSON flag (`IsBooleanLike`). */
const isOn = (value: unknown) =>
  [true, 1, '1', 'true'].includes(value as never);

/** Product categories, brands, units and suppliers of a business user: small soft-deleted lists. */
@Injectable()
export class LookupsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: StorageAdapter,
  ) {}

  // Categories

  /** `search`: the name or the readable id. */
  listCategories(userId: string, page: PageRequest, search?: unknown) {
    const where: Prisma.ProductCategoryWhereInput = {
      userId,
      deletedAt: null,
      ...lookupSearch(search, ['name']),
    };
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.productCategory.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map((row) => apiRow(row)),
      () => this.prisma.productCategory.count({ where }),
      page,
    );
  }

  async createCategory(userId: string, dto: AddCategoryDto) {
    return apiRow(
      await this.prisma.productCategory.create({
        data: { userId, name: dto.name },
      }),
    );
  }

  async updateCategory(userId: string, id: string, dto: UpdateCategoryDto) {
    assertOwned(await this.findCategory(id), userId);
    return apiRow(
      await this.prisma.productCategory.update({
        where: { id },
        data: { name: dto.name },
      }),
    );
  }

  async removeCategory(userId: string, id: string) {
    if (idOrNull(id)) {
      await this.prisma.productCategory.updateMany({
        where: { id, userId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
    return null;
  }

  // Brands

  /** `search`: the name, the description or the readable id. */
  listBrands(userId: string, page: PageRequest, search?: unknown) {
    const where: Prisma.ProductBrandWhereInput = {
      userId,
      deletedAt: null,
      ...lookupSearch(search, ['name', 'description']),
    };
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.productBrand.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map((row) => apiRow(row)),
      () => this.prisma.productBrand.count({ where }),
      page,
    );
  }

  async createBrand(userId: string, dto: BrandDto, image?: UploadedFile) {
    const path = await this.saveBrandImage(image);
    return apiRow(
      await this.prisma.productBrand.create({
        data: {
          userId,
          name: dto.name,
          description: dto.description,
          image: path ?? null,
        },
      }),
    );
  }

  async updateBrand(
    userId: string,
    id: string,
    dto: BrandUpdateDto,
    image?: UploadedFile,
  ) {
    const brand = assertOwned(
      idOrNull(id)
        ? await this.prisma.productBrand.findUnique({ where: { id } })
        : null,
      userId,
    );
    const path = await this.saveBrandImage(image);
    // `remove_image` drops the saved image; a new image replaces it anyway.
    const removed = !path && isOn(dto.remove_image);
    const row = await this.prisma.productBrand.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        image: removed ? null : path,
      },
    });
    if ((path || removed) && brand.image) {
      await this.storage.delete(brand.image);
    }
    return apiRow(row);
  }

  async removeBrand(userId: string, id: string) {
    const brand = idOrNull(id)
      ? await this.prisma.productBrand.findFirst({
          where: { id, userId, deletedAt: null },
        })
      : null;
    if (brand) {
      await this.prisma.productBrand.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      if (brand.image) {
        await this.storage.delete(brand.image);
      }
    }
    return null;
  }

  // Units

  /** `search`: the name, the symbol (short name) or the readable id. */
  listUnits(userId: string, page: PageRequest, search?: unknown) {
    const where: Prisma.ProductUnitWhereInput = {
      userId,
      deletedAt: null,
      ...lookupSearch(search, ['name', 'symbol']),
    };
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.productUnit.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map((row) => apiRow(row)),
      () => this.prisma.productUnit.count({ where }),
      page,
    );
  }

  async createUnit(userId: string, dto: UnitDto) {
    return apiRow(
      await this.prisma.productUnit.create({
        data: { userId, name: dto.name, symbol: dto.symbol },
      }),
    );
  }

  async updateUnit(userId: string, id: string, dto: UnitDto) {
    assertOwned(
      idOrNull(id)
        ? await this.prisma.productUnit.findUnique({ where: { id } })
        : null,
      userId,
    );
    return apiRow(
      await this.prisma.productUnit.update({
        where: { id },
        data: { name: dto.name, symbol: dto.symbol },
      }),
    );
  }

  async removeUnit(userId: string, id: string) {
    if (idOrNull(id)) {
      await this.prisma.productUnit.updateMany({
        where: { id, userId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
    return null;
  }

  // Suppliers

  listSuppliers(userId: string, page: PageRequest, search?: unknown) {
    const where: Prisma.SupplierWhereInput = {
      userId,
      deletedAt: null,
      ...supplierSearch(search),
    };
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.supplier.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map((row) => apiRow(row)),
      () => this.prisma.supplier.count({ where }),
      page,
    );
  }

  async createSupplier(userId: string, dto: SupplierDto) {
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
    await this.assertSupplierUnique(userId, { phone, email: dto.email });
    return apiRow(
      await this.prisma.supplier.create({
        data: {
          userId,
          name: dto.name,
          companyName: dto.company_name,
          phone,
          email: dto.email,
          address: dto.address,
          paymentMethod: dto.payment_method,
        },
      }),
    );
  }

  async updateSupplier(userId: string, id: string, dto: SupplierUpdateDto) {
    assertOwned(
      idOrNull(id)
        ? await this.prisma.supplier.findUnique({ where: { id } })
        : null,
      userId,
    );
    const phone = dto.phone
      ? (normalizePhone(dto.phone) ?? undefined)
      : undefined;
    await this.assertSupplierUnique(userId, { phone, email: dto.email }, id);
    return apiRow(
      await this.prisma.supplier.update({
        where: { id },
        data: {
          name: dto.name,
          companyName: dto.company_name,
          phone,
          email: dto.email,
          address: dto.address,
          paymentMethod: dto.payment_method,
        },
      }),
    );
  }

  async removeSupplier(userId: string, id: string) {
    if (idOrNull(id)) {
      await this.prisma.supplier.updateMany({
        where: { id, userId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
    return null;
  }

  /** `UniquePerUser`: phone and email are unique among the user's suppliers (deleted ones free them). */
  private async assertSupplierUnique(
    userId: string,
    fields: { phone?: string; email?: string },
    ignoreId?: string,
  ) {
    for (const [path, value] of Object.entries(fields)) {
      if (value === undefined) {
        continue;
      }
      const taken = await this.prisma.supplier.findFirst({
        where: {
          userId,
          deletedAt: null,
          [path]: value,
          id: { not: ignoreId },
        } as Prisma.SupplierWhereInput,
      });
      if (taken) {
        throw uniquePerUser(path);
      }
    }
  }

  private async findCategory(id: string) {
    return idOrNull(id)
      ? this.prisma.productCategory.findUnique({ where: { id } })
      : null;
  }

  private async saveBrandImage(image?: UploadedFile) {
    if (!image) {
      return undefined;
    }
    assertImageUpload(image, 'image');
    return this.storage.save(image, BRAND_FOLDER);
  }
}
