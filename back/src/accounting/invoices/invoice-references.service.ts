import { Injectable } from '@nestjs/common';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountLookup } from '../common/account-lookup';
import { Db } from '../common/db';
import { customFailure } from '../common/failures';
import { InvoiceProductDto } from './dto/invoice.dto';

const NOT_YOURS =
  'The selected record does not belong to the authenticated user.';

export interface InvoiceReferenceInput {
  payment_term_id?: string;
  supplier_id: string;
  products?: InvoiceProductDto[] | null;
}

/** Checks the ids of an invoice request: they must exist and the supplier and products must be the business'. */
@Injectable()
export class InvoiceReferences {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountLookup,
  ) {}

  async check(
    userId: string,
    input: InvoiceReferenceInput,
    db: Db | PrismaService = this.prisma,
  ) {
    if (input.payment_term_id) {
      const term = isUuid(input.payment_term_id)
        ? await db.paymentTerm.count({ where: { id: input.payment_term_id } })
        : 0;
      if (!term) throw ruleFailure('payment_term_id', 'exists');
    }
    const supplier = isUuid(input.supplier_id)
      ? await db.supplier.findFirst({
          where: { id: input.supplier_id, deletedAt: null },
        })
      : null;
    if (!supplier) throw ruleFailure('supplier_id', 'exists');
    if (supplier.userId !== userId)
      throw customFailure('supplier_id', NOT_YOURS);

    const products = input.products ?? [];
    const ids = products.map((p) => p.product_id).filter(isUuid);
    const found = await db.product.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: { id: true, userId: true },
    });
    products.forEach((product, index) => {
      const path = `products.${index}.product_id`;
      const row = found.find(
        (candidate) => candidate.id === product.product_id,
      );
      if (!row) throw ruleFailure(path, 'exists');
      if (row.userId !== userId) throw customFailure(path, NOT_YOURS);
    });
    await this.accounts.assertUsable(
      userId,
      products.flatMap((product, index) =>
        product.account_tree_id
          ? [
              {
                id: product.account_tree_id,
                path: `products.${index}.account_tree_id`,
              },
            ]
          : [],
      ),
      db,
    );
    const taxIds = products.flatMap((p) => (p.tax_id ? [p.tax_id] : []));
    if (taxIds.length) {
      const taxes = await db.tax.findMany({
        where: { id: { in: taxIds.filter(isUuid) } },
        select: { id: true },
      });
      products.forEach((product, index) => {
        if (product.tax_id && !taxes.some((tax) => tax.id === product.tax_id)) {
          throw ruleFailure(`products.${index}.tax_id`, 'exists');
        }
      });
    }
    return supplier;
  }
}
