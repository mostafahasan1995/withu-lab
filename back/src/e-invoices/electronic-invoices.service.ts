import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { requiredFailure } from '../accounting/common/failures';
import { toDateOnly } from '../accounting/common/validators';
import { JournalPostingService } from '../accounting/posting/journal-posting.service';
import { ELECTRONIC_INVOICE_MORPH_TYPE } from '../common/morph-types';
import Decimal from 'decimal.js';
import { money, sum } from '../common/money';
import { paginateOrAll, type PageRequest } from '../common/pagination/paginate';
import { toAppDateTime } from '../common/serialization/app-time';
import { isUuid } from '../common/validation/is-uuid';
import { ValidationFailedException } from '../common/validation/validation-failed.exception';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BUSINESS_TENANT_TYPE } from '../accounting/bonds/bond-destinations';
import { amountToWords } from '../common/words/number-to-words';
import { PriceDataLoader } from '../pricing/calculator/price-data.loader';
import {
  PromotionUnavailableError,
  PromotionUsageService,
} from '../pricing/promotions/promotion-usage.service';
import { ZatcaDocumentService } from '../zatca/documents/zatca-document.service';
import type { PayInvoiceDto, StoreInvoiceDto } from './dto/invoice.dto';
import { presentEInvoice } from './e-invoice-presenter';
import { searchWhere } from './search-where';
import { InvoiceLinesService } from './invoice-lines.service';
import {
  calculateInvoiceTotals,
  invoiceDiscount,
  paymentStatus,
  type DiscountType,
} from './invoice-pricing';
import { InvoiceRequestChecks, isEmpty } from './invoice-request-checks';

/** Query filters of the invoice list; `from_date` and `to_date` compare the invoice date. */
export interface InvoiceListFilters {
  status?: string;
  invoice_type?: string;
  from_date?: string;
  to_date?: string;
  /** Part of the customer name, phone, tax number or readable number; `#<number>`: that invoice. */
  search?: string;
}

const INVOICE_STATUSES = [
  'paid',
  'unpaid',
  'partiallyPaid',
  'deferredPayment',
  'cancelled',
];
const INVOICE_TYPES = ['simplified', 'tax'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Prisma `where` pieces for the list filters; a value that cannot match gives no rows. */
export function invoiceFilterWhere(
  filters: InvoiceListFilters,
): Prisma.ElectronicInvoiceWhereInput {
  const { status, invoice_type: type, from_date: from, to_date: to } = filters;
  const invalid =
    (status && !INVOICE_STATUSES.includes(status)) ||
    (type && !INVOICE_TYPES.includes(type)) ||
    (from && !DAY.test(from)) ||
    (to && !DAY.test(to));
  if (invalid) {
    return { id: { in: [] } };
  }
  return {
    ...(status && { status: status as never }),
    ...(type && { invoiceType: type as never }),
    ...((from || to) && {
      date: {
        ...(from && { gte: toDateOnly(from) }),
        ...(to && { lte: toDateOnly(to) }),
      },
    }),
    ...(searchWhere(filters.search, [
      'clientName',
      'clientPhone',
      'clientTaxNumber',
    ]) as Prisma.ElectronicInvoiceWhereInput),
  };
}

const NOT_OWNED = 'The attribute does not belong to the authenticated user';

/**
 * The customers' receivable (debtors) account: a payment is credited to it, so it cannot be the
 * account that receives the money (the receipt would debit and credit the same account).
 */
const RECEIVABLE_KEY = 'debtors';

/** Trimmed text, or the fallback when it is empty or not text. */
const text = (value: unknown, fallback: string | null = null) =>
  typeof value === 'string' && value.trim() ? value.trim() : fallback;

/** A payment line amount as money; anything that is not a number counts as 0. */
const toMoney = (value: unknown): string | number =>
  (typeof value === 'number' || typeof value === 'string') &&
  String(value).trim() !== '' &&
  Number.isFinite(Number(value))
    ? value
    : 0;

const failure = (path: string, rule: string, fallback: string) =>
  new ValidationFailedException([{ path, rule, args: {}, fallback }]);

/** Sales e-invoices of a business. */
@Injectable()
export class ElectronicInvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly checks: InvoiceRequestChecks,
    private readonly lines: InvoiceLinesService,
    private readonly posting: JournalPostingService,
    private readonly zatca: ZatcaDocumentService,
    private readonly coupons: PriceDataLoader,
    private readonly promotions: PromotionUsageService,
  ) {}

  /**
   * The owner's coupon with this code that can be used now (the booking rules: active, today
   * within its period, uses left), as the add-invoice form shows it; 400 otherwise.
   */
  async coupon(userId: string, code: string) {
    const found = await this.usableCoupon(userId, code);
    return {
      id: found.id,
      code: code.trim(),
      type_coupon: found.type,
      value_coupon: money(found.value).toFixed(2),
    };
  }

  private async usableCoupon(userId: string, code: string) {
    const trimmed = code.trim();
    const found = trimmed
      ? await this.coupons.usableCoupon(trimmed, userId)
      : null;
    if (!found) {
      throw failure(
        'coupon_code',
        'exists',
        'The selected coupon code is invalid.',
      );
    }
    return found;
  }

  async index(
    userId: string,
    page: PageRequest,
    filters: InvoiceListFilters = {},
  ) {
    const where = { from: userId, ...invoiceFilterWhere(filters) };
    const result = await paginateOrAll(
      (skip, take) =>
        this.prisma.electronicInvoice.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        }),
      () => this.prisma.electronicInvoice.count({ where }),
      page,
    );
    const rows = Array.isArray(result) ? result : result.data;
    const withLines = await this.withLines(rows);
    return Array.isArray(result) ? withLines : { ...result, data: withLines };
  }

  /** `null` for an unknown id, like the old `first()` (200 with null data). */
  async show(userId: string, id: string) {
    if (!isUuid(id)) return null;
    const invoice = await this.prisma.electronicInvoice.findFirst({
      where: { id, from: userId },
    });
    return invoice ? (await this.withLines([invoice]))[0] : null;
  }

  async store(userId: string, dto: StoreInvoiceDto) {
    const { lines: payments, tenant } = await this.checks.store(userId, dto);
    if (!dto.items?.length || !tenant) {
      throw new InternalServerErrorException('infra.some_problem');
    }
    // An invoice without VAT: every line at 0% (no tax), whatever tax it names.
    const items =
      dto.has_vat === false
        ? dto.items.map((item) => ({
            product_id: item.product_id,
            item_name: item.item_name,
            category_name: item.category_name,
            quantity: item.quantity,
            unit: item.unit,
            price: item.price,
            tax_id: null,
          }))
        : dto.items;
    const discountType = (dto.discount_type ?? null) as DiscountType | null;
    const today = toDateOnly(toAppDateTime(new Date()));
    // The invoice date is today or later (owner's rule); the supply date is free.
    if (dto.date && toDateOnly(dto.date) < today) {
      throw new ValidationFailedException([
        {
          path: 'date',
          rule: 'after_or_equal',
          args: { date: 'today' },
          fallback: 'The date must be a date after or equal to today.',
        },
      ]);
    }
    // The owner's own coupon, by the booking rules; one use is taken with the invoice.
    const coupon = text(dto.coupon_code, null)
      ? await this.usableCoupon(userId, String(dto.coupon_code))
      : null;
    const priced = await this.lines.price(userId, items);
    const totals = calculateInvoiceTotals(
      priced,
      dto.discount,
      discountType,
      coupon,
    );
    // Paid now: the sent `partial_payment`, else the amounts of the payment lines.
    const paid = money(
      dto.partial_payment ?? sum(payments.map((line) => toMoney(line.amount))),
    );
    const remaining = Decimal.max(totals.totalIncludingVat.minus(paid), 0);

    const { invoice, issued } = await this.prisma.$transaction(async (tx) => {
      const created = await tx.electronicInvoice.create({
        data: {
          invoiceType: dto.invoice_type,
          supplyDate: dto.supply_date ? toDateOnly(dto.supply_date) : today,
          date: dto.date ? toDateOnly(dto.date) : today,
          status: paymentStatus(payments, totals.totalIncludingVat),
          partialPayment: paid,
          remainingBalance: remaining,
          discount: dto.discount ?? 0,
          ...(discountType ? { discountType } : {}),
          totalDiscount: invoiceDiscount(
            priced,
            dto.discount,
            discountType,
            coupon,
          ),
          insuranceAmount: money(dto.insurance ?? 0),
          couponCode: text(dto.coupon_code, null),
          totalTaxable: totals.totalTaxable,
          totalVat: totals.totalVat,
          totalIncludingVat: totals.totalIncludingVat,
          from: userId,
          to: tenant.id,
          // What the form sent for the customer wins over the saved customer record.
          clientName: text(dto.client_name, tenant.username),
          clientTaxNumber: text(dto.client_tax_number, tenant.taxNumber),
          clientPhone: text(dto.client_phone, tenant.phone),
          clientEmail: text(dto.client_email, null),
          isDraft: !isEmpty(dto.is_draft) && dto.is_draft !== 'false',
          paymentMethods: payments.map(({ id, amount, bank_id, name }) => ({
            id,
            ...(amount !== undefined ? { amount } : {}),
            ...(bank_id !== undefined ? { bank_id } : {}),
            name,
          })),
        },
      });
      await tx.electronicInvoiceProduct.createMany({
        data: await this.lines.rows(items, {
          type: ELECTRONIC_INVOICE_MORPH_TYPE,
          id: created.id,
        }),
      });
      await this.lines.decrementStock(tx, userId, items);
      if (coupon) await this.takeCoupon(coupon.id, tx);
      await this.posting.postEInvoice(
        {
          userId,
          sourceId: created.id,
          date: created.date,
          description: `Sales invoice ${created.uniqueId ?? ''}`.trim(),
          totalTaxable: created.totalTaxable,
          totalVat: created.totalVat,
          totalIncludingVat: created.totalIncludingVat,
        },
        tx,
      );
      return {
        invoice: created,
        issued: await this.zatca.issueForInvoice(tx, created.id),
      };
    });
    await this.zatca.enqueue(issued);
    return presentEInvoice(invoice);
  }

  async paymentDetails(userId: string, id: string, lang: string) {
    const invoice = await this.ownInvoice(userId, id);
    return {
      0: {
        entity: invoice.clientName,
        date: toAppDateTime(new Date()).slice(0, 10),
        remaining_balance: invoice.remainingBalance.toFixed(2),
      },
      accounts: await this.receivingAccounts(userId, lang),
    };
  }

  async pay(userId: string, id: string | undefined, dto: PayInvoiceDto) {
    if (!id) throw requiredFailure('id');
    await this.ownInvoice(userId, id);
    await this.ownAccount(userId, dto.account_tree_id);
    if (dto.amount === undefined) {
      throw new InternalServerErrorException('infra.some_problem');
    }
    const amount = money(dto.amount);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM electronic_invoices WHERE id = ${id}::uuid FOR UPDATE`;
      const invoice = await tx.electronicInvoice.findUniqueOrThrow({
        where: { id },
      });
      if (invoice.remainingBalance.lt(amount)) {
        throw failure(
          'amount',
          'custom',
          'The amount cannot exceed the remaining balance of the invoice.',
        );
      }
      const paid = invoice.partialPayment.plus(amount);
      await tx.electronicInvoice.update({
        where: { id },
        data: {
          status: paid.eq(invoice.totalIncludingVat) ? 'paid' : 'partiallyPaid',
          partialPayment: paid,
          remainingBalance: invoice.remainingBalance.minus(amount),
        },
      });
      // A receipt voucher of the customer for the invoice, booked like any receipt voucher
      // (Dr the receiving account, Cr debtors). Deleting it gives the amount back to the invoice.
      const voucher = await tx.financialBond.create({
        data: {
          userId,
          accountTreeId: dto.account_tree_id,
          bondType: 'catch',
          description:
            text(dto.description) ??
            `Payment of invoice ${invoice.uniqueId ?? ''}`.trim(),
          date: toDateOnly(dto.date),
          amount: amount.toString(),
          amountWord: amountToWords(amount),
          electronicInvoiceId: id,
          ...(invoice.to
            ? {
                destinationId: invoice.to,
                destinationType: BUSINESS_TENANT_TYPE,
              }
            : {}),
          destinationName: invoice.clientName,
        },
      });
      await this.posting.postFinancialBond(
        {
          userId,
          sourceId: voucher.id,
          date: voucher.date ?? new Date(),
          description: voucher.description,
          bondType: 'catch',
          accountTreeId: voucher.accountTreeId,
          amount: voucher.amount,
        },
        tx,
      );
    });
    return true;
  }

  /**
   * Old `getInvoiceOfProduct`: a raw join, so the line's `id`, `unique_id` and timestamps
   * replace the invoice's and values keep their database text form.
   */
  async invoicesOfProduct(userId: string, productId: string) {
    if (!isUuid(productId)) return [];
    const lines = await this.prisma.electronicInvoiceProduct.findMany({
      where: {
        itemId: productId,
        electronicInvoiceId: null,
        invoiceableType: ELECTRONIC_INVOICE_MORPH_TYPE,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const invoices = await this.prisma.electronicInvoice.findMany({
      where: {
        id: { in: lines.map((line) => line.invoiceableId ?? '') },
        from: userId,
      },
    });
    const byId = new Map(invoices.map((invoice) => [invoice.id, invoice]));
    return lines.flatMap((line) => {
      const invoice = byId.get(line.invoiceableId ?? '');
      return invoice ? [rawJoin(invoice, line)] : [];
    });
  }

  private async withLines(
    invoices: Prisma.ElectronicInvoiceGetPayload<object>[],
  ) {
    const lines = await this.prisma.electronicInvoiceProduct.findMany({
      where: {
        invoiceableType: ELECTRONIC_INVOICE_MORPH_TYPE,
        invoiceableId: { in: invoices.map((invoice) => invoice.id) },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return invoices.map((invoice) =>
      presentEInvoice(
        invoice,
        lines.filter((line) => line.invoiceableId === invoice.id),
      ),
    );
  }

  /** One use of the coupon, in the invoice's transaction (a coupon used up meanwhile: 400). */
  private async takeCoupon(id: string, tx: Prisma.TransactionClient) {
    try {
      await this.promotions.reserve({ couponId: id }, tx);
    } catch (error) {
      if (error instanceof PromotionUnavailableError) {
        throw failure(
          'coupon_code',
          'exists',
          'The selected coupon code is invalid.',
        );
      }
      throw error;
    }
  }

  /** Old rules `exists` + `VerifyOwnershipRule` on the route id. */
  private async ownInvoice(userId: string, id: string) {
    const invoice = isUuid(id)
      ? await this.prisma.electronicInvoice.findUnique({ where: { id } })
      : null;
    if (!invoice) throw failure('id', 'exists', 'The selected id is invalid.');
    if (invoice.from !== userId) throw failure('id', 'custom', NOT_OWNED);
    return invoice;
  }

  private async ownAccount(userId: string, id: string) {
    const account = isUuid(id)
      ? await this.prisma.accountTree.findUnique({ where: { id } })
      : null;
    if (!account) {
      throw failure(
        'account_tree_id',
        'exists',
        'The selected account tree id is invalid.',
      );
    }
    if (account.userId !== userId) {
      throw failure('account_tree_id', 'custom', NOT_OWNED);
    }
    if (account.accountKey === RECEIVABLE_KEY) {
      throw failure(
        'account_tree_id',
        'exists',
        'The selected account tree id is invalid.',
      );
    }
  }

  /**
   * Accounts of the business that can receive money and sit under "Current Assets". The default
   * accounts hang under the shared chart (accounts without an owner), so those are walked too.
   */
  private async receivingAccounts(userId: string, lang: string) {
    const accounts = await this.prisma.accountTree.findMany({
      where: { OR: [{ userId }, { userId: null }], deletedAt: null },
      select: {
        id: true,
        userId: true,
        parentId: true,
        nameEn: true,
        nameAr: true,
        canReceiveAndPay: true,
        accountKey: true,
      },
    });
    const byId = new Map(accounts.map((account) => [account.id, account]));
    const roots = new Set(
      accounts
        .filter((account) => account.nameEn === 'Current Assets')
        .map((account) => account.id),
    );
    const below = (parentId: string | null): boolean => {
      for (let id = parentId; id; id = byId.get(id)?.parentId ?? null) {
        if (roots.has(id)) return true;
      }
      return false;
    };
    return accounts
      .filter(
        (account) =>
          account.userId === userId &&
          account.canReceiveAndPay &&
          account.accountKey !== RECEIVABLE_KEY &&
          below(account.parentId),
      )
      .map((account) => ({
        id: account.id,
        name: lang === 'ar' ? account.nameAr : account.nameEn,
      }));
  }
}

const rawDate = (date: Date) => date.toISOString().slice(0, 10);
const rawTime = (date: Date) => toAppDateTime(date);

/** `electronic_invoices.*` then `electronic_invoice_products.*` as `DB::table()->join()` returns them. */
function rawJoin(
  invoice: Prisma.ElectronicInvoiceGetPayload<object>,
  line: Prisma.ElectronicInvoiceProductGetPayload<object>,
) {
  return {
    id: line.id,
    unique_id: line.uniqueId,
    invoice_type: invoice.invoiceType,
    supply_date: rawDate(invoice.supplyDate),
    date: rawDate(invoice.date),
    status: invoice.status,
    client_name: invoice.clientName,
    client_phone: invoice.clientPhone,
    client_email: invoice.clientEmail,
    client_tax_number: invoice.clientTaxNumber,
    partial_payment: invoice.partialPayment.toFixed(2),
    remaining_balance: invoice.remainingBalance.toFixed(2),
    discount: invoice.discount.toFixed(2),
    discount_type: invoice.discountType,
    total_discount: invoice.totalDiscount.toFixed(2),
    total_after_discount: invoice.totalAfterDiscount.toFixed(2),
    total_taxable: invoice.totalTaxable.toFixed(2),
    total_VAT: invoice.totalVat.toFixed(2),
    total_including_VAT: invoice.totalIncludingVat.toFixed(2),
    from: invoice.from,
    to: invoice.to,
    account_tree_id: invoice.accountTreeId,
    is_draft: invoice.isDraft ? 1 : 0,
    payment_methods: JSON.stringify(invoice.paymentMethods),
    have_returned: invoice.haveReturned ? 1 : 0,
    item_id: line.itemId,
    item_name: line.itemName,
    category_name: line.categoryName,
    quantity: line.quantity.toFixed(2),
    unit: line.unit,
    price: line.price.toFixed(2),
    total_price: line.totalPrice.toFixed(2),
    final_with_VAT: line.finalWithVat.toFixed(2),
    tax_percent: line.taxPercent.toFixed(2),
    tax_amount: line.taxAmount.toFixed(2),
    tax_id: line.taxId,
    electronic_invoice_id: line.electronicInvoiceId,
    invoiceable_type: line.invoiceableType,
    invoiceable_id: line.invoiceableId,
    type: line.type,
    created_at: rawTime(line.createdAt),
    updated_at: rawTime(line.updatedAt),
  };
}
