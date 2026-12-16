import { Injectable } from '@nestjs/common';
import { money, round2 } from '../common/money';
import { isUuid } from '../common/validation/is-uuid';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { PricedItem } from './invoice-pricing';

export interface LineInput {
  price: string | number;
  quantity: string | number;
  unit: string;
  item_name: string;
  /** Missing on a sales line of an invoice without VAT (0%). */
  tax_id?: string | null;
  category_name: string;
  product_id?: string | null;
}

/** The stock product of a line, or null (a sales line may be a service without one). */
const productIdOf = (item: LineInput): string | null =>
  item.product_id && isUuid(item.product_id) ? item.product_id : null;

/** Prices and stores the lines of an invoice or credit note. */
@Injectable()
export class InvoiceLinesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Unit price of each line: the selling price of the business' own product, or the price sent with the
   * line (a sales line may have no stock product: a service). The old code answered 500 without a product.
   */
  async price(
    userId: string,
    items: readonly LineInput[],
  ): Promise<PricedItem[]> {
    const taxes = await this.taxPercents(items);
    return Promise.all(
      items.map(async (item) => {
        const productId = productIdOf(item);
        const product = productId
          ? await this.prisma.product.findFirst({
              where: { id: productId, userId, forSale: true },
              select: { sellingPrice: true },
            })
          : null;
        const own = product?.sellingPrice;
        return {
          price: own && !own.isZero() ? own : item.price,
          quantity: item.quantity,
          taxPercent: taxes.get(item.tax_id ?? '') ?? 0,
        };
      }),
    );
  }

  /** Rows of `electronic_invoice_products`; the price is the one sent with the line. */
  async rows(
    items: readonly LineInput[],
    target: {
      type: string;
      id: string;
      /** Credit notes only: the invoice they return. */
      returnOf?: string;
    },
  ): Promise<Prisma.ElectronicInvoiceProductCreateManyInput[]> {
    const taxes = await this.taxPercents(items);
    return items.map((item) => {
      const taxPercent = money(taxes.get(item.tax_id ?? '') ?? 0);
      const total = round2(money(item.price).times(money(item.quantity)));
      const tax = round2(total.times(taxPercent).div(100));
      return {
        itemId: productIdOf(item),
        itemName: item.item_name,
        categoryName: item.category_name,
        quantity: item.quantity,
        unit: item.unit,
        price: item.price,
        totalPrice: total,
        finalWithVat: total.plus(tax),
        taxPercent,
        taxAmount: tax,
        taxId: item.tax_id && isUuid(item.tax_id) ? item.tax_id : null,
        invoiceableType: target.type,
        invoiceableId: target.id,
        ...(target.returnOf
          ? { type: 'returned' as const, electronicInvoiceId: target.returnOf }
          : {}),
      };
    });
  }

  /**
   * Old `UpdateProductCountListener`: the sold quantity leaves the stock, unless the stock
   * would go below zero (then it is left as it is). Only the business' own products move.
   */
  async decrementStock(
    tx: Prisma.TransactionClient,
    userId: string,
    items: readonly LineInput[],
  ): Promise<void> {
    for (const item of items) {
      const productId = productIdOf(item);
      if (!productId) continue;
      const quantity = Math.trunc(Number(item.quantity));
      await tx.product.updateMany({
        where: { id: productId, userId, count: { gte: quantity } },
        data: { count: { decrement: quantity } },
      });
    }
  }

  private async taxPercents(items: readonly LineInput[]) {
    const ids = [...new Set(items.map((item) => item.tax_id ?? ''))].filter(
      isUuid,
    );
    const taxes = await this.prisma.tax.findMany({
      where: { id: { in: ids } },
      select: { id: true, value: true },
    });
    return new Map(taxes.map((tax) => [tax.id, tax.value ?? 0]));
  }
}
