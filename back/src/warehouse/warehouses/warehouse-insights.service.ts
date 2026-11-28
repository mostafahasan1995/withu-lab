import { Injectable } from '@nestjs/common';
import { apiRow } from '../../hr/hr-support';
import { PrismaService } from '../../prisma/prisma.service';

/** Read-only lookups for the product form and the warehouse dashboard. */
@Injectable()
export class WarehouseInsightsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lookups of the product form. The old code listed brands, units, categories and
   * suppliers of every user here; they are limited to the current user now.
   */
  async configProducts(userId: string) {
    const own = { userId, deletedAt: null };
    const newest = { createdAt: 'desc' } as const;
    const [
      productBrands,
      productUnits,
      productCategories,
      suppliers,
      paymentTerms,
      taxes,
      products,
    ] = await Promise.all([
      this.prisma.productBrand.findMany({ where: own, orderBy: newest }),
      this.prisma.productUnit.findMany({ where: own, orderBy: newest }),
      this.prisma.productCategory.findMany({ where: own, orderBy: newest }),
      this.prisma.supplier.findMany({ where: own, orderBy: newest }),
      this.prisma.paymentTerm.findMany({ orderBy: newest }),
      this.prisma.tax.findMany({ orderBy: newest }),
      this.prisma.product.findMany({ where: own, orderBy: newest }),
    ]);
    const rows = (list: object[]) => list.map((row) => apiRow(row));
    return {
      productBrands: rows(productBrands),
      productUnits: rows(productUnits),
      productCategories: rows(productCategories),
      suppliers: rows(suppliers),
      payment_terms: rows(paymentTerms),
      taxes: rows(taxes),
      products: rows(products),
    };
  }

  /** Sales per warehouse (sum of the distinct invoice totals) and the stock of every product. */
  async statistics(userId: string) {
    const [warehouses, products] = await Promise.all([
      this.prisma.$queryRaw<object[]>`
        SELECT w.name AS warehouse_name,
               COALESCE(SUM(DISTINCT ei."total_including_VAT"), 0)::numeric(20,2)::text AS total_invoice_sales,
               COUNT(DISTINCT p.id)::int AS total_products_count
        FROM ware_houses w
        LEFT JOIN products p ON w.id = p.ware_house_id
        LEFT JOIN electronic_invoice_products eip ON p.id = eip.item_id
        LEFT JOIN electronic_invoices ei ON ei.id = eip.invoiceable_id
        WHERE w.user_id = ${userId}::uuid
        GROUP BY w.id, w.name`,
      this.prisma.$queryRaw<object[]>`
        SELECT p.name AS product_name, p.ware_house_id, p.purchase_price::text AS purchase_price,
               p.count, p.unique_id, w.name AS warehouse_name
        FROM products p
        JOIN ware_houses w ON w.id = p.ware_house_id
        WHERE p.user_id = ${userId}::uuid
        GROUP BY p.name, p.ware_house_id, p.purchase_price, p.count, p.unique_id, w.name`,
    ]);
    return {
      wareHouse_statistics: warehouses,
      products_statistics: products,
    };
  }
}
