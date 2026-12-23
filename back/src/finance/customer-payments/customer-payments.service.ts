import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { Prisma } from '../../generated/prisma/client';
import { BUSINESS_TENANT_TYPE } from '../../accounting/bonds/bond-destinations';
import { formatDateOnly } from '../../accounting/common/validators';
import { isUuid } from '../../common/validation/is-uuid';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { PrismaService } from '../../prisma/prisma.service';

type BondWithRelations = Prisma.FinancialBondGetPayload<{
  include: { electronicInvoice: true; accountTree: true };
}>;

/** A payment line of the e-invoice `payment_methods` JSON (`[{ name, amount, bank_id }]`). */
interface PaymentMethodLine {
  name?: string | null;
}

/**
 * Customer payments (المدفوعات): the receipt vouchers a lessor collected from their customers.
 * A row is a `FinancialBond` receipt (`catch`, destination = a customer) enriched with the sales
 * invoice it paid (status, remaining balance, payment method, phone) when one is linked.
 */
@Injectable()
export class CustomerPaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, page: PageRequest, search?: string) {
    const where = this.whereFor(userId, search);
    const result = await paginateOrAll(
      (skip, take) =>
        this.prisma.financialBond.findMany({
          where,
          include: { electronicInvoice: true, accountTree: true },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        }),
      () => this.prisma.financialBond.count({ where }),
      page,
    );
    const rows = Array.isArray(result) ? result : result.data;
    const phones = await this.phonesFor(rows);
    const mapped = rows.map((row) => this.toRow(row, phones));
    return Array.isArray(result) ? mapped : { ...result, data: mapped };
  }

  async show(userId: string, id: string) {
    const found = isUuid(id)
      ? await this.prisma.financialBond.findFirst({
          where: { ...this.whereFor(userId), id },
          include: { electronicInvoice: true, accountTree: true },
        })
      : null;
    if (!found) return null;
    const phones = await this.phonesFor([found]);
    return this.toDetail(found, phones);
  }

  private whereFor(
    userId: string,
    search?: string,
  ): Prisma.FinancialBondWhereInput {
    const term = search?.trim();
    return {
      userId,
      bondType: 'catch',
      destinationType: BUSINESS_TENANT_TYPE,
      deletedAt: null,
      ...(term && {
        OR: [
          { destinationName: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
          { uniqueId: { contains: term, mode: 'insensitive' } },
        ],
      }),
    };
  }

  /** Customer phones by their BusinessTenant id (no FK relation on the bond itself). */
  private async phonesFor(rows: BondWithRelations[]) {
    const ids = [
      ...new Set(
        rows
          .map((row) => row.destinationId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (!ids.length) return new Map<string, string | null>();
    const tenants = await this.prisma.businessTenant.findMany({
      where: { id: { in: ids } },
      select: { id: true, phone: true },
    });
    return new Map(tenants.map((t) => [t.id, t.phone]));
  }

  private toRow(row: BondWithRelations, phones: Map<string, string | null>) {
    const invoice = row.electronicInvoice;
    const remaining = invoice ? invoice.remainingBalance : new Decimal(0);
    return {
      id: row.id,
      trx_ref: row.uniqueId,
      party: row.destinationName,
      phone:
        invoice?.clientPhone ?? phones.get(row.destinationId ?? '') ?? null,
      description: row.description,
      amount_paid: (row.amount ?? new Decimal(0)).toFixed(2),
      remaining: remaining.toFixed(2),
      method: this.methodOf(row),
      status: this.statusOf(row),
      booking_date: formatDateOnly(row.date),
    };
  }

  private toDetail(row: BondWithRelations, phones: Map<string, string | null>) {
    const invoice = row.electronicInvoice;
    const paid = row.amount ?? new Decimal(0);
    const remaining = invoice ? invoice.remainingBalance : new Decimal(0);
    return {
      ...this.toRow(row, phones),
      transfer_reference: row.transferReference,
      amount_word: row.amountWord,
      // Progress bar: how much of the whole obligation this payment covers.
      total: paid.plus(remaining).toFixed(2),
    };
  }

  /** `paid` / `partiallyPaid` / `unpaid`: from the linked invoice, else a standalone receipt is paid. */
  private statusOf(row: BondWithRelations): string {
    const invoice = row.electronicInvoice;
    if (!invoice) return 'paid';
    return invoice.status;
  }

  /** The payment method name: the invoice's first payment line, else the posting account name. */
  private methodOf(row: BondWithRelations): string | null {
    const lines = this.paymentLines(row.electronicInvoice?.paymentMethods);
    const fromInvoice = lines[0]?.name?.trim();
    if (fromInvoice) return fromInvoice;
    return row.accountTree?.nameAr ?? row.accountTree?.nameEn ?? null;
  }

  private paymentLines(
    value: Prisma.JsonValue | undefined,
  ): PaymentMethodLine[] {
    if (!Array.isArray(value)) return [];
    const lines: PaymentMethodLine[] = [];
    for (const line of value) {
      if (line && typeof line === 'object' && !Array.isArray(line)) {
        const name = (line as Record<string, Prisma.JsonValue>).name;
        lines.push({ name: typeof name === 'string' ? name : null });
      }
    }
    return lines;
  }
}
