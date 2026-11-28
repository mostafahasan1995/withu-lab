import { Injectable } from '@nestjs/common';
import { money } from '../../common/money';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { exportRows, readRows } from '../../infra/excel';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/** The 14 columns of the product sheet, in the order the old template had them. */
export const PRODUCT_COLUMNS = [
  { header: 'اسم المنتج', key: 'name' },
  { header: 'كود المنتج', key: 'code' },
  { header: 'التصنيفات', key: 'category' },
  { header: 'الماركة', key: 'brand' },
  { header: 'سعر الشراء', key: 'purchase_price' },
  { header: 'هل المنتج يباع؟', key: 'for_sale' },
  { header: 'سعر البيع', key: 'selling_price' },
  { header: 'وحدة الشراء', key: 'purchase_unit' },
  { header: 'وحدة المنتج', key: 'product_unit' },
  { header: 'الضريبة', key: 'tax' },
  { header: 'طريقة الضريبة', key: 'tax_type' },
  { header: 'المنتج خارجي', key: 'is_external' },
  { header: 'الخصم العام', key: 'general_discount' },
  { header: 'المستودع', key: 'warehouse' },
] as const;

const YES = 'نعم';
const BATCH_SIZE = 500;
export const IMPORT_DONE_MESSAGE = 'تم استيراد المنتجات بنجاح';

type Row = Record<(typeof PRODUCT_COLUMNS)[number]['key'], unknown>;

const text = (value: unknown): string | null =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value).trim() || null
    : null;

/** A cell as a money amount; anything that is not a number counts as 0. */
const amount = (value: unknown): string => {
  try {
    return money(text(value)).toFixed(2);
  } catch {
    return '0.00';
  }
};

@Injectable()
export class ProductExcelService {
  constructor(private readonly prisma: PrismaService) {}

  /** The empty product sheet: only the heading row (the old dropdowns are not part of exceljs output). */
  template(): Promise<Buffer> {
    return exportRows({
      sheetName: 'Sheet1',
      columns: PRODUCT_COLUMNS.map((column) => ({ ...column })),
      rows: [],
    });
  }

  /**
   * Imports products from a sheet in the template format. Category, brand, unit and
   * warehouse names are looked up among the user's own rows, tax names among all taxes;
   * an unknown name leaves the product without it, like the old import.
   */
  async import(userId: string, file?: Buffer): Promise<void> {
    if (!file) {
      throw new ValidationFailedException([
        {
          path: 'file',
          rule: 'required',
          args: {},
          fallback: 'The file field is required.',
        },
      ]);
    }
    const sheet = await readRows(file);
    const [categories, brands, units, warehouses, taxes] = await Promise.all([
      this.idsByName(
        this.prisma.productCategory.findMany({
          where: { userId, deletedAt: null },
        }),
      ),
      this.idsByName(
        this.prisma.productBrand.findMany({
          where: { userId, deletedAt: null },
        }),
      ),
      this.idsByName(
        this.prisma.productUnit.findMany({
          where: { userId, deletedAt: null },
        }),
      ),
      this.idsByName(
        this.prisma.wareHouse.findMany({ where: { userId, deletedAt: null } }),
      ),
      this.idsByName(this.prisma.tax.findMany()),
    ]);

    const products = sheet.map((cells, index) => {
      // The old import read the columns by position, whatever the heading text.
      const row = Object.fromEntries(
        PRODUCT_COLUMNS.map(({ key }, position) => [
          key,
          Object.values(cells)[position],
        ]),
      ) as Row;
      const name = text(row.name);
      const code = text(row.code);
      if (!name || !code) {
        throw new ValidationFailedException([
          {
            path: 'file',
            rule: 'import_row',
            args: {},
            fallback: `Row ${index + 2}: name and code are required.`,
          },
        ]);
      }
      const discount = amount(row.general_discount);
      return {
        userId,
        name,
        code,
        productCategoryId: categories.get(text(row.category) ?? ''),
        productBrandId: brands.get(text(row.brand) ?? ''),
        purchasePrice: amount(row.purchase_price),
        forSale: text(row.for_sale) === YES,
        sellingPrice: amount(row.selling_price),
        purchaseUnitId: units.get(text(row.purchase_unit) ?? ''),
        productUnitId: units.get(text(row.product_unit) ?? ''),
        taxId: taxes.get(text(row.tax) ?? ''),
        taxType: text(row.tax_type) === 'included' ? 'included' : 'excluded',
        isExternal: text(row.is_external) === YES,
        generalDiscount: discount,
        isGeneralDiscount: Number(discount) !== 0,
        wareHouseId: warehouses.get(text(row.warehouse) ?? ''),
        productType: 'product',
      } satisfies Prisma.ProductUncheckedCreateInput;
    });

    await this.prisma.$transaction(async (tx) => {
      for (let start = 0; start < products.length; start += BATCH_SIZE) {
        await tx.product.createMany({
          data: products.slice(start, start + BATCH_SIZE),
        });
      }
    });
  }

  private async idsByName(
    rows: Promise<{ id: string; name: string | null }[]>,
  ): Promise<Map<string, string>> {
    return new Map(
      (await rows).flatMap(({ id, name }) =>
        name ? [[name, id] as const] : [],
      ),
    );
  }
}
