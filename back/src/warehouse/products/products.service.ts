import { Inject, Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { assertImageUpload } from '../../common/validation/uploaded-image';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { Prisma } from '../../generated/prisma/client';
import { apiRow, idOrNull } from '../../hr/hr-support';
import {
  FILE_STORAGE,
  type StorageAdapter,
  type UploadedFile,
} from '../../infra/storage/storage.types';
import { PrismaService } from '../../prisma/prisma.service';
import { lookupSearch } from '../lookups/lookups.service';
import { assertOwned } from '../warehouse-support';
import {
  CombinedItemDto,
  ProductDto,
  ProductUpdateDto,
  UnitPriceDto,
} from './product.dto';

const IMAGE_FOLDER = 'images/ERP/Warehouse/Products';
const IMAGE_MAX_KB = 255;

const toBool = (value: unknown): boolean =>
  [true, 'true', 1, '1'].includes(value as never);
const decimal = (value?: number | string) =>
  value === undefined ? undefined : String(value);

/** Names of the lookups a list row refers to (new, additive: the web products list shows them). */
const NAMED = {
  productUnit: { select: { id: true, name: true, symbol: true } },
  purchaseUnit: { select: { id: true, name: true, symbol: true } },
  productCategory: { select: { id: true, name: true } },
  productBrand: { select: { id: true, name: true } },
  wareHouse: { select: { id: true, name: true } },
} as const;

/** Tables a product refers to, for the `exists` rules. */
type Reference =
  | 'accountTree'
  | 'tax'
  | 'productUnit'
  | 'product'
  | 'productBrand'
  | 'productCategory'
  | 'wareHouse';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: StorageAdapter,
  ) {}

  /**
   * `type` (any value) lists only products that can be sold now, with their unit prices.
   * `search` (new): part of the name or the code, or the readable id (`#12` or `12`). Each row
   * also carries its units, category, brand and warehouse as `{ id, name }` (new, additive).
   */
  list(userId: string, page: PageRequest, type?: string, search?: unknown) {
    const where: Prisma.ProductWhereInput = {
      userId,
      deletedAt: null,
      ...(type
        ? { count: { gt: 0 }, forSale: true, productType: 'product' }
        : {}),
      ...lookupSearch(search, ['name', 'code']),
    };
    return paginateOrAll(
      async (skip, take) =>
        this.withUnitPrices(
          await this.prisma.product.findMany({
            where,
            include: { ...NAMED, ...(type ? { unitPrices: true } : {}) },
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          }),
          Boolean(type),
        ),
      () => this.prisma.product.count({ where }),
      page,
    );
  }

  /**
   * The product with its account and category; null when it is not found. A combined product also
   * carries its components (`product_combined`): each the sub product's id, name and the count
   * (new, additive — the details modal lists them).
   */
  async show(userId: string, id: string) {
    const product = idOrNull(id)
      ? await this.prisma.product.findFirst({
          where: { id, userId, deletedAt: null },
          include: {
            accountTree: true,
            productCategory: true,
            productBrand: true,
            productUnit: true,
            purchaseUnit: true,
            wareHouse: true,
            tax: true,
            combinedAsMain: {
              where: { deletedAt: null },
              include: { subProduct: { select: { id: true, name: true } } },
              orderBy: { createdAt: 'asc' },
            },
          },
        })
      : null;
    if (!product) {
      return null;
    }
    const {
      accountTree,
      productCategory,
      productBrand,
      productUnit,
      purchaseUnit,
      wareHouse,
      tax,
      combinedAsMain,
      ...row
    } = product;
    return {
      ...apiRow(row),
      account_tree: accountTree && apiRow(accountTree),
      product_category: productCategory && apiRow(productCategory),
      // Names for the details modal's info / prices sections (new, additive).
      product_brand: productBrand && apiRow(productBrand),
      product_unit: productUnit && apiRow(productUnit),
      purchase_unit: purchaseUnit && apiRow(purchaseUnit),
      ware_house: wareHouse && apiRow(wareHouse),
      tax: tax && apiRow(tax),
      product_combined: combinedAsMain.map(({ subProduct, ...item }) => ({
        ...apiRow(item),
        sub_product: subProduct,
      })),
    };
  }

  async create(userId: string, dto: ProductDto, image?: UploadedFile) {
    await this.checkReferences([
      ['account_tree_id', 'accountTree', dto.account_tree_id],
      ['tax_id', 'tax', dto.tax_id],
      ['purchase_unit_id', 'productUnit', dto.purchase_unit_id],
      ['similar_product_id', 'product', dto.similar_product_id],
      ['product_unit_id', 'productUnit', dto.product_unit_id],
      ['product_brand_id', 'productBrand', dto.product_brand_id],
      ['product_category_id', 'productCategory', dto.product_category_id],
      ['ware_house_id', 'wareHouse', dto.ware_house_id],
      ...(dto.units ?? []).flatMap(
        (unit, index): [string, Reference, string][] => [
          [`units.${index}.main_unit_id`, 'productUnit', unit.main_unit_id],
          [
            `units.${index}.product_unit_id`,
            'productUnit',
            unit.product_unit_id,
          ],
        ],
      ),
      ...(dto.product_combined ?? []).map(
        (item, index): [string, Reference, string] => [
          `product_combined.${index}.sub_product_id`,
          'product',
          item.sub_product_id,
        ],
      ),
    ]);
    const path = await this.saveImage(image);

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          userId,
          accountTreeId: dto.account_tree_id,
          name: dto.name,
          details: dto.details,
          code: dto.code,
          purchasePrice: decimal(dto.purchase_price),
          forSale:
            dto.for_sale === undefined ? undefined : toBool(dto.for_sale),
          sellingPrice: decimal(dto.selling_price),
          purchaseUnitId: dto.purchase_unit_id,
          productUnitId: dto.product_unit_id,
          alertQuantity: dto.alert_quantity,
          isGeneralDiscount:
            dto.is_general_discount === undefined
              ? undefined
              : toBool(dto.is_general_discount),
          generalDiscount: decimal(dto.general_discount),
          image: path,
          taxId: dto.tax_id,
          isExternal:
            dto.is_external === undefined ? undefined : toBool(dto.is_external),
          taxType: dto.tax_type,
          productType: dto.product_type,
          productBrandId: dto.product_brand_id,
          productCategoryId: dto.product_category_id,
          wareHouseId: dto.ware_house_id,
          isSimilar:
            dto.is_similar === undefined ? undefined : toBool(dto.is_similar),
          similarProductId: dto.similar_product_id,
        },
      });
      const response: Record<string, unknown> = { product: apiRow(product) };
      if (dto.units) {
        response.units = await this.storeUnitPrices(tx, product.id, dto.units);
      }
      if (dto.product_type === 'combined' && dto.product_combined) {
        response.product_combined = await this.storeCombined(
          tx,
          product.id,
          dto.product_combined,
        );
      }
      return response;
    });
  }

  async update(
    userId: string,
    id: string,
    dto: ProductUpdateDto,
    image?: UploadedFile,
  ) {
    const current = assertOwned(
      idOrNull(id)
        ? await this.prisma.product.findUnique({ where: { id } })
        : null,
      userId,
    );
    await this.checkReferences([
      ['account_tree_id', 'accountTree', dto.account_tree_id],
      ['tax_id', 'tax', dto.tax_id],
      ['purchase_unit_id', 'productUnit', dto.purchase_unit_id],
      ['product_unit_id', 'productUnit', dto.product_unit_id],
      ['product_brand_id', 'productBrand', dto.product_brand_id],
      ['product_category_id', 'productCategory', dto.product_category_id],
      ['ware_house_id', 'wareHouse', dto.ware_house_id],
      ...(dto.product_combined ?? []).map(
        (item, index): [string, Reference, string] => [
          `product_combined.${index}.sub_product_id`,
          'product',
          item.sub_product_id,
        ],
      ),
    ]);
    const path = await this.saveImage(image);

    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id },
        data: {
          name: dto.name,
          details: dto.details,
          code: dto.code,
          purchasePrice: decimal(dto.purchase_price),
          forSale:
            dto.for_sale === undefined ? undefined : toBool(dto.for_sale),
          sellingPrice: decimal(dto.selling_price),
          taxId: dto.tax_id,
          accountTreeId: dto.account_tree_id,
          purchaseUnitId: dto.purchase_unit_id,
          productUnitId: dto.product_unit_id,
          alertQuantity: dto.alert_quantity,
          image: path,
          taxType: dto.tax_type,
          productBrandId: dto.product_brand_id,
          productCategoryId: dto.product_category_id,
          wareHouseId: dto.ware_house_id,
          productType: dto.product_type,
        },
      });
      // Additive: only when `product_combined` is sent do the components change. A non-combined
      // product that sends `[]` (or combined with new rows) replaces its old links.
      if (dto.product_combined !== undefined) {
        await tx.productsCombined.deleteMany({ where: { mainProductId: id } });
        if (dto.product_type === 'combined') {
          await this.storeCombined(tx, id, dto.product_combined);
        }
      }
      return updated;
    });
    if (path && current.image) {
      await this.storage.delete(current.image);
    }
    return apiRow(row);
  }

  /** Soft delete (the old code never deleted anything: it looked in the brands table). */
  async remove(userId: string, id: string) {
    const product = idOrNull(id)
      ? await this.prisma.product.findFirst({
          where: { id, userId, deletedAt: null },
        })
      : null;
    if (product) {
      await this.prisma.product.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      if (product.image) {
        await this.storage.delete(product.image);
      }
    }
    return null;
  }

  private async saveImage(image?: UploadedFile): Promise<string | undefined> {
    if (!image) {
      return undefined;
    }
    assertImageUpload(image, 'image', IMAGE_MAX_KB);
    return this.storage.save(image, IMAGE_FOLDER);
  }

  /** Laravel `exists:<table>,id` for every given id; reports all failures at once. */
  private async checkReferences(
    checks: [path: string, table: Reference, id: string | undefined][],
  ) {
    const failed: string[] = [];
    for (const [path, table, id] of checks) {
      if (id === undefined) {
        continue;
      }
      const delegate = this.prisma[table] as unknown as {
        count(args: { where: { id: string } }): Promise<number>;
      };
      if (!idOrNull(id) || (await delegate.count({ where: { id } })) === 0) {
        failed.push(path);
      }
    }
    if (failed.length > 0) {
      throw new ValidationFailedException(
        failed.map((path) => ({
          path,
          rule: 'exists',
          args: {},
          fallback: `The selected ${path} is invalid.`,
        })),
      );
    }
  }

  private async storeUnitPrices(
    tx: Prisma.TransactionClient,
    productId: string,
    units: UnitPriceDto[],
  ) {
    const rows = [];
    for (const unit of units) {
      rows.push(
        apiRow(
          await tx.productUnitPivot.create({
            data: {
              productId,
              purchasePrice: decimal(unit.purchase_price),
              purchasePriceTax: toBool(unit.purchase_price_tax),
              sellingPrice: decimal(unit.selling_price),
              sellingPriceTax: toBool(unit.selling_price_tax),
              priceType: unit.price_type,
              mainUnitId: unit.main_unit_id,
              productUnitId: unit.product_unit_id,
            },
          }),
        ),
      );
    }
    return rows;
  }

  private async storeCombined(
    tx: Prisma.TransactionClient,
    productId: string,
    items: CombinedItemDto[],
  ) {
    const rows = [];
    for (const item of items) {
      rows.push(
        apiRow(
          await tx.productsCombined.create({
            data: {
              mainProductId: productId,
              subProductId: item.sub_product_id,
              count: item.count,
            },
          }),
        ),
      );
    }
    return rows;
  }

  private withUnitPrices(
    products: (Prisma.ProductGetPayload<{ include: typeof NAMED }> & {
      unitPrices?: object[];
    })[],
    withPrices: boolean,
  ) {
    return products.map(
      ({
        unitPrices,
        productUnit,
        purchaseUnit,
        productCategory,
        productBrand,
        wareHouse,
        ...row
      }) => ({
        ...apiRow(row),
        product_unit: productUnit,
        purchase_unit: purchaseUnit,
        product_category: productCategory,
        product_brand: productBrand,
        ware_house: wareHouse,
        ...(withPrices
          ? {
              product_units_pivot: (unitPrices ?? []).map((price) =>
                apiRow(price),
              ),
            }
          : {}),
      }),
    );
  }
}
