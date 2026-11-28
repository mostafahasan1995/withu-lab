import { Injectable } from '@nestjs/common';
import { isUuid } from '../../common/validation/is-uuid';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountLookup } from '../common/account-lookup';
import { customFailure } from '../common/failures';
import { presentRow } from '../common/present';
import { ruleFailure } from '../../common/validation/rule-failure';
import { PaymentNoticeDto } from './dto/invoice.dto';
import { presentProductLine } from './invoice-presenter';

const NOT_YOURS =
  'The selected record does not belong to the authenticated user.';

/** Product lines of an invoice and the creditor notice request. */
@Injectable()
export class InvoiceSupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountLookup,
  ) {}

  /** Lines of one of the business' purchase invoices, with product name, tax and account. */
  async productLines(userId: string, invoiceId: string) {
    if (!isUuid(invoiceId)) return [];
    const rows = await this.prisma.productInvoice.findMany({
      where: { invoiceId, userId, deletedAt: null },
      include: {
        product: { select: { id: true, name: true } },
        tax: true,
        accountTree: true,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map(({ product, tax, accountTree, ...line }) => ({
      ...presentProductLine(line),
      product_name: product,
      tax: tax && presentRow(tax),
      account_tree:
        accountTree &&
        presentRow(accountTree, {
          hidden: ['createdAt', 'updatedAt', 'deletedAt'],
        }),
    }));
  }

  /**
   * The old service method is empty: the request is validated and acknowledged (201), but
   * nothing is stored.
   */
  async createCreditorNotice(
    userId: string,
    dto: PaymentNoticeDto,
  ): Promise<null> {
    await this.accounts.assertUsable(userId, [
      { id: dto.account_tree_id, path: 'account_tree_id' },
    ]);
    await this.assertOwned(userId, dto.supplier_id, 'supplier', 'supplier_id');
    await this.assertOwned(
      userId,
      dto.accounting_invoice_id,
      'accountingInvoice',
      'accounting_invoice_id',
    );
    return null;
  }

  private async assertOwned(
    userId: string,
    id: string | undefined,
    model: 'supplier' | 'accountingInvoice',
    path: string,
  ) {
    if (!id) return;
    const row = isUuid(id)
      ? await (this.prisma[model] as typeof this.prisma.supplier).findFirst({
          where: { id, deletedAt: null },
        })
      : null;
    if (!row) throw ruleFailure(path, 'exists');
    if (row.userId !== userId) throw customFailure(path, NOT_YOURS);
  }
}
