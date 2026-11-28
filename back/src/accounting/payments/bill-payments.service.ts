import { BadRequestException, Injectable } from '@nestjs/common';
import { money, round2 } from '../../common/money';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { amountToWords } from '../../common/words';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountLookup } from '../common/account-lookup';
import { lockInvoice } from '../common/db';
import { customFailure, requiredFailure } from '../common/failures';
import { presentRow } from '../common/present';
import { toDateOnly } from '../common/validators';
import { FinancialBondsService } from '../bonds/financial-bonds.service';
import { PaymentNoticeDto } from '../invoices/dto/invoice.dto';
import { presentInvoice } from '../invoices/invoice-presenter';
import { JournalPostingService } from '../posting/journal-posting.service';

const NOT_YOURS =
  'The selected record does not belong to the authenticated user.';
/** Description of the payment voucher a bill payment creates ("a payment voucher was recorded for"). */
const BOND_DESCRIPTION = 'تم تسجيل سند صرف بقيمة';
const PAYMENT_DATES = { dates: ['date'] } as const;

const INCLUDE = {
  accountingInvoice: true,
  supplier: { select: { id: true, phone: true, email: true } },
} satisfies Prisma.BillPaymentInclude;
type PaymentRow = Prisma.BillPaymentGetPayload<{ include: typeof INCLUDE }>;

/** Payments of purchase invoices to suppliers (old `BillPaymentsService`). */
@Injectable()
export class BillPaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountLookup,
    private readonly bonds: FinancialBondsService,
    private readonly posting: JournalPostingService,
  ) {}

  async index(userId: string, page: PageRequest) {
    const where: Prisma.BillPaymentWhereInput = { userId, deletedAt: null };
    const result = await paginateOrAll(
      (skip, take) =>
        this.prisma.billPayment.findMany({
          where,
          include: INCLUDE,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        }),
      () => this.prisma.billPayment.count({ where }),
      page,
    );
    return Array.isArray(result)
      ? result.map((row) => this.present(row))
      : { ...result, data: result.data.map((row) => this.present(row)) };
  }

  /** An unknown id gives an empty `data`, as before. */
  async show(userId: string, id: string) {
    const payment = isUuid(id)
      ? await this.prisma.billPayment.findFirst({
          where: { id, userId, deletedAt: null },
          include: INCLUDE,
        })
      : null;
    return payment && this.present(payment);
  }

  /**
   * Pays (part of) an approved purchase invoice: the invoice balance and status are updated,
   * a payment voucher is recorded and one journal entry is posted for the payment.
   */
  async store(userId: string, dto: PaymentNoticeDto) {
    if (!dto.accounting_invoice_id) {
      throw requiredFailure('accounting_invoice_id');
    }
    await this.accounts.assertUsable(userId, [
      { id: dto.account_tree_id, path: 'account_tree_id' },
    ]);
    const invoice = await this.ownInvoice(userId, dto.accounting_invoice_id);
    const supplierId = dto.supplier_id ?? invoice.supplierId;
    if (dto.supplier_id) await this.ownSupplier(userId, dto.supplier_id);

    const paid = round2(dto.amount_paid);
    return this.prisma.$transaction(async (tx) => {
      await lockInvoice(tx, invoice.id);
      const current = await tx.accountingInvoice.findUniqueOrThrow({
        where: { id: invoice.id },
      });
      // The old message is the literal text of a missing translation key.
      if (paid.lte(0) || paid.gt(current.remainingBalance)) {
        throw new BadRequestException('accounting.amount_paid_wrong');
      }
      const remaining = current.remainingBalance.minus(paid);
      await tx.accountingInvoice.update({
        where: { id: invoice.id },
        data: {
          status: remaining.isZero() ? 'paid' : 'partially_paid',
          remainingBalance: remaining,
        },
      });
      const date = dto.date ? toDateOnly(dto.date) : new Date();
      await this.bonds.store(
        userId,
        {
          bond_type: 'exchange',
          account_tree_id: dto.account_tree_id,
          destination_id: supplierId ?? undefined,
          date: date.toISOString().slice(0, 10),
          amount: paid.toFixed(2),
          description: `${BOND_DESCRIPTION} ${dto.amount_paid}`,
        },
        undefined,
        { post: false },
        tx,
      );
      const payment = await tx.billPayment.create({
        data: {
          userId,
          accountingInvoiceId: invoice.id,
          supplierId,
          accountTreeId: dto.account_tree_id,
          description: dto.description ?? null,
          date,
          amountPaid: paid,
          remainingBalance: remaining,
          amountWord: amountToWords(paid),
          status: money(dto.amount_paid).eq(current.totalBalance)
            ? 'paid'
            : 'partially_paid',
        },
      });
      await this.posting.postBillPayment(
        {
          userId,
          sourceId: payment.id,
          date,
          description: `Payment of invoice ${invoice.invoiceNumber}`,
          accountTreeId: dto.account_tree_id,
          amountPaid: paid,
        },
        tx,
      );
      return presentRow(payment, PAYMENT_DATES);
    });
  }

  private async ownInvoice(userId: string, id: string) {
    const invoice = isUuid(id)
      ? await this.prisma.accountingInvoice.findFirst({
          where: { id, deletedAt: null },
        })
      : null;
    if (!invoice) throw ruleFailure('accounting_invoice_id', 'exists');
    if (invoice.userId !== userId) {
      throw customFailure('accounting_invoice_id', NOT_YOURS);
    }
    return invoice;
  }

  private async ownSupplier(userId: string, id: string) {
    const supplier = isUuid(id)
      ? await this.prisma.supplier.findFirst({ where: { id, deletedAt: null } })
      : null;
    if (!supplier) throw ruleFailure('supplier_id', 'exists');
    if (supplier.userId !== userId) customFailureNotYours('supplier_id');
  }

  private present(row: PaymentRow) {
    const { accountingInvoice, supplier, ...payment } = row;
    return {
      ...presentRow(payment, PAYMENT_DATES),
      invoice: accountingInvoice && presentInvoice(accountingInvoice),
      supplier,
    };
  }
}

function customFailureNotYours(path: string): never {
  throw customFailure(path, NOT_YOURS);
}
