import { BadRequestException, Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountLookup } from '../common/account-lookup';
import { lockInvoice } from '../common/db';
import { toDateOnly } from '../common/validators';
import { JournalPostingService } from '../posting/journal-posting.service';
import { ReturnedInvoiceDto } from './dto/invoice.dto';
import { InvoiceReferences } from './invoice-references.service';
import { invoiceSearch } from './invoice-search';
import { presentInvoice } from './invoice-presenter';
import {
  PricedLine,
  lineRows,
  priceLines,
  totalsData,
  totalsOf,
} from './invoice-lines';

/** Returned purchase invoices: goods sent back to the supplier against a purchase invoice. */
@Injectable()
export class ReturnedInvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refs: InvoiceReferences,
    private readonly accounts: AccountLookup,
    private readonly posting: JournalPostingService,
  ) {}

  async index(userId: string, page: PageRequest, search?: unknown) {
    const where: Prisma.AccountingInvoiceWhereInput = {
      userId,
      deletedAt: null,
      ...invoiceSearch(search),
      type: 'returned',
    };
    const result = await paginateOrAll(
      (skip, take) =>
        this.prisma.accountingInvoice.findMany({
          where,
          include: { parentInvoice: { select: { uniqueId: true } } },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        }),
      () => this.prisma.accountingInvoice.count({ where }),
      page,
    );
    const present = ({
      parentInvoice,
      ...row
    }: Prisma.AccountingInvoiceGetPayload<{
      include: { parentInvoice: { select: { uniqueId: true } } };
    }>) => presentInvoice(row, parentInvoice?.uniqueId ?? null);
    return Array.isArray(result)
      ? result.map(present)
      : { ...result, data: result.data.map(present) };
  }

  async store(userId: string, dto: ReturnedInvoiceDto) {
    const supplier = await this.refs.check(userId, dto);
    await this.accounts.assertUsable(userId, [
      { id: dto.account_paid_id, path: 'account_paid_id' },
    ]);
    const parent = await this.findParent(userId, dto);
    const lines = priceLines(dto.products);
    const totals = totalsOf(lines);
    if (!parent) throw this.dataWrong();

    return this.prisma.$transaction(async (tx) => {
      await lockInvoice(tx, parent.id);
      const current = await tx.accountingInvoice.findUniqueOrThrow({
        where: { id: parent.id },
      });
      if (current.remainingBalance.lt(totals.totalBalance)) {
        throw this.dataWrong();
      }
      const invoice = await tx.accountingInvoice.create({
        data: {
          userId,
          invoiceNumber: dto.invoice_number,
          paymentTermId: dto.payment_term_id,
          supplierId: supplier.id,
          supplierName: supplier.name,
          releaseDate: dto.release_date
            ? toDateOnly(dto.release_date)
            : undefined,
          dueDate: dto.due_date ? toDateOnly(dto.due_date) : undefined,
          supplyDate: dto.supply_date ? toDateOnly(dto.supply_date) : undefined,
          note: dto.note ?? null,
          type: 'returned',
          status: null,
          accountPaidId: dto.account_paid_id,
          parentInvoiceId: parent.id,
          ...totalsData(totals),
        },
      });
      await tx.creditorNotice.create({
        data: {
          from: supplier.id,
          to: userId,
          date: invoice.releaseDate,
          dueDate: invoice.dueDate,
          parentInvoiceId: parent.uniqueId,
          clientName: supplier.name,
        },
      });
      await tx.productInvoice.createMany({
        data: lineRows(userId, invoice.id, lines),
      });
      await this.removeStock(tx, lines);
      await tx.accountingInvoice.update({
        where: { id: parent.id },
        data: {
          haveReturned: true,
          remainingBalance: current.remainingBalance.minus(totals.totalBalance),
        },
      });
      await this.posting.postReturnedInvoice(
        {
          userId,
          sourceId: invoice.id,
          date: invoice.releaseDate ?? new Date(),
          description: `Returned invoice ${invoice.invoiceNumber}`,
          lines: lines.map(({ input, amounts }) => ({
            accountTreeId: input.account_tree_id,
            amount: amounts.priceAfterDiscount,
          })),
          totalVat: totals.totalVat,
          totalBalance: totals.totalBalance,
        },
        tx,
      );
      return presentInvoice(invoice, parent.uniqueId);
    });
  }

  /** The old message is the literal text of a missing translation key. */
  private dataWrong() {
    return new BadRequestException('accounting.data_wrong');
  }

  /** The purchase invoice (by its readable id) must be the business' own and belong to the same supplier. */
  private async findParent(userId: string, dto: ReturnedInvoiceDto) {
    if (!dto.parent_invoice_id)
      throw ruleFailure('parent_invoice_id', 'exists');
    const parent = await this.prisma.accountingInvoice.findFirst({
      where: { uniqueId: dto.parent_invoice_id, deletedAt: null },
    });
    if (!parent) throw ruleFailure('parent_invoice_id', 'exists');
    return parent.userId === userId &&
      isUuid(dto.supplier_id) &&
      parent.supplierId === dto.supplier_id
      ? parent
      : null;
  }

  /** Returned goods leave the stock; a product that would go below zero is left as it is. */
  private async removeStock(
    tx: Prisma.TransactionClient,
    lines: readonly PricedLine[],
  ) {
    for (const { input } of lines) {
      await tx.product.updateMany({
        where: { id: input.product_id, count: { gte: input.count } },
        data: { count: { decrement: input.count } },
      });
    }
  }
}
