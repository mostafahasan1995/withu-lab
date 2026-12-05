import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { FILE_STORAGE } from '../../common/storage/file-storage';
import type {
  FileStorage,
  UploadedFile,
} from '../../common/storage/file-storage';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { Db } from '../common/db';
import { customFailure } from '../common/failures';
import { toDateOnly } from '../common/validators';
import { JournalPostingService } from '../posting/journal-posting.service';
import { JOURNAL_SOURCE } from '../posting/source-types';
import { StoreInvoiceDto, UpdateInvoiceDto } from './dto/invoice.dto';
import { InvoiceReferences } from './invoice-references.service';
import { invoiceSearch } from './invoice-search';
import {
  INVOICE_SUPPLIER_SELECT,
  INVOICE_USER_SELECT,
  presentInvoice,
  presentProductLine,
} from './invoice-presenter';
import {
  PricedLine,
  lineRows,
  priceLines,
  totalsData,
  totalsOf,
  totalsResponse,
} from './invoice-lines';

const FILE_FOLDER = 'files/ERP/AccountingInvoice';
const NOT_YOURS =
  'The selected record does not belong to the authenticated user.';

const LIST_INCLUDE = {
  user: { select: INVOICE_USER_SELECT },
  supplier: { select: INVOICE_SUPPLIER_SELECT },
  products: true,
} satisfies Prisma.AccountingInvoiceInclude;

type InvoiceWithRelations = Prisma.AccountingInvoiceGetPayload<{
  include: typeof LIST_INCLUDE;
}>;

/** Purchase invoices (old `AccountingInvoiceService`). */
@Injectable()
export class PurchaseInvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refs: InvoiceReferences,
    private readonly posting: JournalPostingService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  async index(userId: string, page: PageRequest, search?: unknown) {
    const where: Prisma.AccountingInvoiceWhereInput = {
      userId,
      deletedAt: null,
      ...invoiceSearch(search),
      type: 'purchase',
    };
    const result = await paginateOrAll(
      (skip, take) =>
        this.prisma.accountingInvoice.findMany({
          where,
          include: LIST_INCLUDE,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        }),
      () => this.prisma.accountingInvoice.count({ where }),
      page,
    );
    return Array.isArray(result)
      ? result.map((row) => this.withRelations(row))
      : { ...result, data: result.data.map((row) => this.withRelations(row)) };
  }

  /** An unknown id gives an empty `data`, as before. */
  async show(userId: string, id: string) {
    const invoice = isUuid(id)
      ? await this.prisma.accountingInvoice.findFirst({
          where: { id, userId, deletedAt: null },
          include: { paymentTerm: true, ...LIST_INCLUDE },
        })
      : null;
    if (!invoice) return null;
    const { paymentTerm, ...rest } = invoice;
    return {
      ...this.withRelations(rest),
      payment_term: paymentTerm && presentProductLine(paymentTerm),
    };
  }

  async store(userId: string, dto: StoreInvoiceDto, file?: UploadedFile) {
    const supplier = await this.refs.check(userId, dto);
    await this.assertNumberFree(userId, dto.invoice_number);
    const lines = priceLines(dto.products);
    const path = file && (await this.storage.save(file, FILE_FOLDER));
    try {
      return await this.prisma.$transaction(async (tx) => {
        const totals = totalsOf(lines);
        const invoice = await tx.accountingInvoice.create({
          data: {
            userId,
            invoiceNumber: dto.invoice_number,
            paymentTermId: dto.payment_term_id,
            supplierId: supplier.id,
            supplierName: supplier.name,
            ...this.dates(dto),
            note: dto.note ?? null,
            file: path ?? null,
            type: 'purchase',
            ...totalsData(totals),
          },
        });
        await tx.productInvoice.createMany({
          data: lineRows(userId, invoice.id, lines),
        });
        await this.addStock(tx, lines);
        await this.postInvoice(tx, invoice);
        return {
          invoice: presentInvoice(invoice),
          productInvoice: totalsResponse(totals),
        };
      });
    } catch (error) {
      if (path) await this.storage.delete(path);
      throw error;
    }
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateInvoiceDto,
    file?: UploadedFile,
  ) {
    const invoice = await this.owned(userId, id);
    const supplier = await this.refs.check(userId, dto);
    if (dto.invoice_number) {
      await this.assertNumberFree(userId, dto.invoice_number, id);
    }
    this.assertEditable(invoice.status);
    const lines = dto.products?.length ? priceLines(dto.products) : null;
    const path = file && (await this.storage.save(file, FILE_FOLDER));
    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        if (lines) {
          // The old lines' quantities leave the stock before the new ones are added.
          await this.removeStock(
            tx,
            await tx.productInvoice.findMany({
              where: { invoiceId: id, deletedAt: null },
            }),
          );
          await tx.productInvoice.deleteMany({ where: { invoiceId: id } });
          await tx.productInvoice.createMany({
            data: lineRows(userId, id, lines),
          });
          await this.addStock(tx, lines);
        }
        const row = await tx.accountingInvoice.update({
          where: { id },
          data: {
            ...(dto.invoice_number && { invoiceNumber: dto.invoice_number }),
            ...(dto.payment_term_id && { paymentTermId: dto.payment_term_id }),
            supplierId: supplier.id,
            supplierName: supplier.name,
            ...this.dates(dto),
            ...(dto.note !== undefined && { note: dto.note }),
            ...(path && { file: path }),
            ...(lines && totalsData(totalsOf(lines))),
          },
        });
        await this.postInvoice(tx, row);
        return row;
      });
      if (path && invoice.file) await this.storage.delete(invoice.file);
      return presentInvoice(updated);
    } catch (error) {
      if (path) await this.storage.delete(path);
      throw error;
    }
  }

  async delete(userId: string, id: string): Promise<void> {
    const invoice = await this.owned(userId, id);
    this.assertEditable(invoice.status);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.billPayment.updateMany({
        where: { accountingInvoiceId: id, deletedAt: null },
        data: { deletedAt: now },
      });
      // What the invoice added to the stock leaves it again.
      await this.removeStock(
        tx,
        await tx.productInvoice.findMany({
          where: { invoiceId: id, deletedAt: null },
        }),
      );
      await tx.productInvoice.updateMany({
        where: { invoiceId: id, deletedAt: null },
        data: { deletedAt: now },
      });
      await tx.accountingInvoice.update({
        where: { id },
        data: { deletedAt: now },
      });
      await this.posting.removeEntry(JOURNAL_SOURCE.ACCOUNTING_INVOICE, id, tx);
    });
    if (invoice.file) await this.storage.delete(invoice.file);
  }

  /** An invoice can only be changed or deleted until a payment was made on it. */
  private assertEditable(status: string | null): void {
    if (status !== 'approved') {
      throw new BadRequestException(
        'accounting.invoice_delete_restricted_after_payment',
      );
    }
  }

  private async owned(userId: string, id: string) {
    const invoice = isUuid(id)
      ? await this.prisma.accountingInvoice.findFirst({
          where: { id, deletedAt: null, type: 'purchase' },
        })
      : null;
    if (!invoice) throw ruleFailure('id', 'exists');
    if (invoice.userId !== userId) throw customFailure('id', NOT_YOURS);
    return invoice;
  }

  /** Old `UniquePerUser`. */
  private async assertNumberFree(
    userId: string,
    number: string,
    ignoreId?: string,
  ) {
    const taken = await this.prisma.accountingInvoice.count({
      where: {
        userId,
        invoiceNumber: number,
        ...(ignoreId && { id: { not: ignoreId } }),
      },
    });
    if (taken) {
      throw customFailure(
        'invoice_number',
        'The invoice number must be unique for this user.',
      );
    }
  }

  private dates(dto: StoreInvoiceDto | UpdateInvoiceDto) {
    const date = (value?: string | null) =>
      value ? toDateOnly(value) : undefined;
    return {
      releaseDate: date(dto.release_date),
      dueDate: date(dto.due_date),
      supplyDate: date(dto.supply_date),
    };
  }

  /** Stock goes up by the purchased quantities. */
  private async addStock(tx: Db, lines: readonly PricedLine[]) {
    for (const { input } of lines) {
      await tx.product.update({
        where: { id: input.product_id },
        data: { count: { increment: input.count } },
      });
    }
  }

  /**
   * Stored lines of the invoice leave the stock (edit and delete). A product whose stock is
   * already lower (sold or returned since) is left as it is, like a returned invoice does.
   */
  private async removeStock(
    tx: Db,
    lines: readonly { productId: string | null; count: number }[],
  ) {
    for (const { productId, count } of lines) {
      if (!productId || count <= 0) continue;
      await tx.product.updateMany({
        where: { id: productId, count: { gte: count } },
        data: { count: { decrement: count } },
      });
    }
  }

  /** Books the invoice from what is stored, so an edit that only moves a date re-posts too. */
  private async postInvoice(
    tx: Db,
    invoice: Prisma.AccountingInvoiceGetPayload<object>,
  ) {
    const stored = await tx.productInvoice.findMany({
      where: { invoiceId: invoice.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return this.posting.postPurchaseInvoice(
      {
        userId: invoice.userId!,
        sourceId: invoice.id,
        date: invoice.releaseDate ?? new Date(),
        description: `Purchase invoice ${invoice.invoiceNumber}`,
        lines: stored.map((line) => ({
          accountTreeId: line.accountTreeId,
          amount: line.priceAfterDiscount,
        })),
        totalVat: invoice.totalVat,
        totalBalance: invoice.totalBalance,
      },
      tx,
    );
  }

  private withRelations(
    row: InvoiceWithRelations | Omit<InvoiceWithRelations, 'paymentTerm'>,
  ) {
    const { user, supplier, products, ...invoice } = row;
    return {
      ...presentInvoice(invoice),
      user,
      supplier,
      products: products.map(presentProductLine),
    };
  }
}
