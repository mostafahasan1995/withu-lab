import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { JournalPostingService } from '../../accounting/posting/journal-posting.service';
import { dateColumn, localToday } from '../../catalog/common/app-days';
import { money, round2, sum } from '../../common/money';
import { amountToWords } from '../../common/words';
import { BUSINESS_TENANT_TYPE } from '../../accounting/bonds/bond-destinations';
import { Prisma } from '../../generated/prisma/client';
import type { Reservation } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { PaymentLineDto } from '../booking/add-reservation.dto';

type Db = Prisma.TransactionClient;

/** The state tax rate the old code used to split a refund into taxable amount and VAT. */
const STATE_TAX_RATE = 15;
const WITH_U_CLIENT = {
  clientName: 'withU Company',
  clientPhone: '0000000000',
  clientEmail: 'withU@gmail.com',
  clientTaxNumber: '0123456789',
};

/** Account keys of the chart of accounts a receipt voucher is booked on, by payment method. */
const POOLED_ACCOUNT: Record<string, string> = {
  Cash: 'cash_in_treasury',
  CreditCard: 'card_stripe_stc_pay_merchant_account',
  Stc: 'card_stripe_stc_pay_merchant_account',
  DeferredPayment: 'debtors',
};

const lineTotal = (lines: PaymentLineDto[]): Decimal =>
  sum(lines.map((line) => line.amount ?? 0));

/** Invoices, receipts and credit notes that follow a reservation (and book them). */
@Injectable()
export class ReservationInvoicing {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posting: JournalPostingService,
  ) {}

  /**
   * The lessor's sales invoice of a reservation (and, for a WithU booking, the invoice WithU
   * gives the tenant). `lines` are the payments taken at the desk; without them the invoice
   * is on deferred payment. Does nothing when the reservation already has an invoice.
   */
  async createInvoice(
    tx: Db,
    reservation: Reservation,
    lines: PaymentLineDto[] = [],
  ): Promise<void> {
    if (reservation.invoiceId || !reservation.userId) {
      return;
    }
    const details = reservation.priceCalculationDetails as Record<
      string,
      unknown
    >;
    const withU = reservation.reservationSource === 'with_u';
    const payments = await this.paymentLines(tx, lines);
    const paid = withU ? money(0) : lineTotal(lines);
    const taxable = money(reservation.totalPrice).minus(
      reservation.lessorCommissionAmount,
    );
    const vat = money(reservation.stateTaxAmountFromLessor);
    const total = taxable.plus(vat);
    const discount = details.lessor_discount_details as {
      type: 'fixed' | 'percent';
      value: number;
    } | null;
    const customer = withU ? null : await this.customerOf(tx, reservation);
    const now = dateColumn(localToday());
    const invoice = await tx.electronicInvoice.create({
      data: {
        invoiceType: 'tax',
        date: now,
        supplyDate: now,
        status: withU ? 'unpaid' : this.statusOf(reservation.finalPrice, paid),
        ...(customer
          ? {
              clientName: customer.username ?? customer.companyName,
              clientPhone: customer.phone,
              clientTaxNumber: customer.taxNumber,
            }
          : WITH_U_CLIENT),
        partialPayment: paid.toString(),
        remainingBalance: total.minus(paid).toString(),
        discount: discount?.value ?? reservation.lessorCommission,
        discountType: discount?.type ?? 'percent',
        totalDiscount: (withU
          ? money(reservation.lessorCommissionAmount)
          : money(details.final_unit_price as number).minus(
              reservation.totalPrice,
            )
        ).toString(),
        totalTaxable: taxable.toString(),
        totalVat: vat.toString(),
        totalIncludingVat: total.toString(),
        from: reservation.userId,
        to: customer?.id ?? null,
        paymentMethods: payments as unknown as Prisma.InputJsonValue,
      },
    });
    await tx.reservation.update({
      where: { id: reservation.id },
      data: { invoiceId: invoice.id },
    });
    await this.posting.postEInvoice(
      {
        userId: reservation.userId,
        sourceId: invoice.id,
        date: invoice.date,
        description: `Reservation invoice ${reservation.uniqueId ?? ''}`.trim(),
        totalTaxable: invoice.totalTaxable,
        totalVat: invoice.totalVat,
        totalIncludingVat: invoice.totalIncludingVat,
      },
      tx,
    );
    if (withU) {
      await this.createWithUInvoice(tx, reservation);
    }
  }

  /**
   * After the lessor changed the dates of a reception booking (new price): the same invoice gets
   * the new totals, discount, balance and status, and its journal entry is posted again. Posting
   * is idempotent per invoice, so the entry's lines are replaced, never doubled. The payments
   * already taken (receipt vouchers, `partial_payment`) stay as they are.
   */
  async updateInvoice(tx: Db, reservation: Reservation): Promise<void> {
    if (!reservation.invoiceId || !reservation.userId) {
      return;
    }
    const invoice = await tx.electronicInvoice.findUniqueOrThrow({
      where: { id: reservation.invoiceId },
    });
    const details = reservation.priceCalculationDetails as Record<
      string,
      unknown
    >;
    const paid = money(invoice.partialPayment);
    const taxable = money(reservation.totalPrice).minus(
      reservation.lessorCommissionAmount,
    );
    const vat = money(reservation.stateTaxAmountFromLessor);
    const total = taxable.plus(vat);
    const discount = details.lessor_discount_details as {
      type: 'fixed' | 'percent';
      value: number;
    } | null;
    const updated = await tx.electronicInvoice.update({
      where: { id: invoice.id },
      data: {
        status: this.statusOf(reservation.finalPrice, paid),
        remainingBalance: total.minus(paid).toString(),
        discount: discount?.value ?? reservation.lessorCommission,
        discountType: discount?.type ?? 'percent',
        totalDiscount: money(details.final_unit_price as number)
          .minus(reservation.totalPrice)
          .toString(),
        totalTaxable: taxable.toString(),
        totalVat: vat.toString(),
        totalIncludingVat: total.toString(),
      },
    });
    await this.posting.postEInvoice(
      {
        userId: reservation.userId,
        sourceId: updated.id,
        date: updated.date,
        description: `Reservation invoice ${reservation.uniqueId ?? ''}`.trim(),
        totalTaxable: updated.totalTaxable,
        totalVat: updated.totalVat,
        totalIncludingVat: updated.totalIncludingVat,
      },
      tx,
    );
  }

  /** One receipt voucher per payment line, booked on the account of its payment method. */
  async createReceipts(
    tx: Db,
    reservation: Reservation,
    lines: PaymentLineDto[],
  ): Promise<void> {
    const { userId, userOrdinaryId } = reservation;
    if (!userId || !lines.length) {
      return;
    }
    const customer = await tx.businessTenant.findFirst({
      where: { userId, userOrdinaryId, deletedAt: null },
    });
    const methods = await tx.paymentMethod.findMany();
    const names = new Map(methods.map((method) => [method.id, method.name]));
    for (const line of lines) {
      const accountTreeId = await this.accountOf(
        tx,
        userId,
        names.get(line.id) ?? null,
        line.bank_id ?? null,
      );
      const bond = await tx.financialBond.create({
        data: {
          accountTreeId,
          destinationId: customer?.id ?? null,
          destinationType: BUSINESS_TENANT_TYPE,
          destinationName: customer?.username ?? null,
          userId,
          bondType: 'catch',
          date: dateColumn(localToday()),
          amount: money(line.amount).toString(),
          amountWord: amountToWords(money(line.amount)),
        },
      });
      await this.posting.postFinancialBond(
        {
          userId,
          sourceId: bond.id,
          date: bond.date ?? dateColumn(localToday()),
          description:
            `Reservation receipt ${reservation.uniqueId ?? ''}`.trim(),
          bondType: 'catch',
          accountTreeId,
          amount: money(line.amount),
        },
        tx,
      );
    }
  }

  /**
   * After a cancellation: a credit note for what is paid back (when the reservation had an
   * invoice) and the WithU invoice marked as returned. Returns whether the lessor must be told
   * about a returned WithU invoice.
   */
  async returnInvoices(
    tx: Db,
    reservation: Reservation,
    lines: PaymentLineDto[],
  ): Promise<boolean> {
    if (reservation.invoiceId && reservation.userId) {
      await this.createCreditNote(tx, reservation, lines);
    }
    const { count } = await tx.withUInvoice.updateMany({
      where: { reservationId: reservation.id },
      data: { haveReturned: true },
    });
    return count > 0;
  }

  private async createCreditNote(
    tx: Db,
    reservation: Reservation,
    lines: PaymentLineDto[],
  ): Promise<void> {
    const total = round2(lineTotal(lines));
    const taxable = round2(total.div(1 + STATE_TAX_RATE / 100));
    const shortfall = round2(money(reservation.receivedAmount).minus(total));
    const note = await tx.creditorEInvoice.create({
      data: {
        electronicInvoiceId: reservation.invoiceId,
        date: dateColumn(localToday()),
        userId: reservation.userId,
        finalPriceAfterDiscount: total.toString(),
        paymentMethods: lines as unknown as Prisma.InputJsonValue,
        discountType: 'fixed',
        discountPercent: shortfall.toString(),
        discountAmount: shortfall.toString(),
        totalTaxable: taxable.toString(),
        totalVat: total.minus(taxable).toString(),
        totalIncludingVat: total.toString(),
      },
    });
    await tx.electronicInvoice.update({
      where: { id: reservation.invoiceId ?? '' },
      data: { haveReturned: true },
    });
    await this.posting.postReturnedEInvoice(
      {
        userId: reservation.userId ?? '',
        sourceId: note.id,
        date: note.date,
        description:
          `Reservation credit note ${reservation.uniqueId ?? ''}`.trim(),
        totalTaxable: note.totalTaxable,
        totalVat: note.totalVat,
        totalIncludingVat: note.totalIncludingVat,
      },
      tx,
    );
  }

  private async createWithUInvoice(
    tx: Db,
    reservation: Reservation,
  ): Promise<void> {
    const [tenant, unit] = await Promise.all([
      tx.userOrdinary.findUnique({
        where: { id: reservation.userOrdinaryId ?? '' },
      }),
      tx.reservedUnit
        .findFirst({
          where: { reservationId: reservation.id },
          include: { unit: { include: { price: true } } },
        })
        .then((row) => row?.unit ?? null),
    ]);
    if (!tenant || !unit || !reservation.from || !reservation.to) {
      return;
    }
    const day = reservation.rentType === 'day';
    const finalAmount = money(reservation.finalPrice);
    const numUnit = Number.parseInt(unit.numUnit ?? '', 10);
    await tx.withUInvoice.create({
      data: {
        tenantName:
          tenant.type === 'individual' ? tenant.username : tenant.companyName,
        identityNumber: tenant.identityResidence,
        nationality: tenant.nationality,
        phone: tenant.phone ?? '',
        address: {
          country: tenant.country,
          city: tenant.city,
          full_address: tenant.fullAddress,
          national_address_country: tenant.nationalAddressCountry,
          national_address_neighborhood: tenant.nationalAddressNeighborhood,
          national_address_street: tenant.nationalAddressStreet,
          national_address_postal_code: tenant.nationalAddressPostalCode,
          national_address_building_num: tenant.nationalAddressBuildingNum,
          national_address_sub_number: tenant.nationalAddressSubNumber,
        },
        unitName: unit.title,
        unitType: unit.price?.type ?? reservation.rentType ?? 'day',
        unitNumber: Number.isNaN(numUnit) ? null : numUnit,
        reservationDuration: day ? reservation.numDays : reservation.numHours,
        reservationStart: reservation.from,
        reservationEnd: reservation.to,
        finalAmount: finalAmount.toString(),
        receivedAmount: reservation.receivedAmount,
        remainingAmount: reservation.remainingAmount,
        reservationId: reservation.id,
        status: finalAmount.eq(reservation.receivedAmount)
          ? 'paid'
          : 'partiallyPaid',
      },
    });
  }

  /** Payment lines as stored on the invoice (with the method name); deferred payment when none. */
  private async paymentLines(tx: Db, lines: PaymentLineDto[]) {
    const methods = await tx.paymentMethod.findMany();
    const names = new Map(methods.map((method) => [method.id, method.name]));
    const used = lines.length
      ? lines
      : methods
          .filter((method) => method.name === 'DeferredPayment')
          .map((method) => ({ id: method.id }) as PaymentLineDto);
    return used.map((line) => ({
      id: line.id,
      ...(line.amount !== undefined && { amount: line.amount }),
      ...(line.bank_id != null && { bank_id: line.bank_id }),
      name: names.get(line.id) ?? null,
    }));
  }

  private statusOf(finalPrice: Decimal.Value, paid: Decimal) {
    if (money(finalPrice).eq(paid)) return 'paid' as const;
    return paid.gt(0) ? ('partiallyPaid' as const) : ('unpaid' as const);
  }

  private customerOf(tx: Db, reservation: Reservation) {
    return tx.businessTenant.findFirst({
      where: {
        userId: reservation.userId,
        userOrdinaryId: reservation.userOrdinaryId,
        deletedAt: null,
      },
    });
  }

  /** Cash, gateway and deferred accounts are seeded per key; bank and network come from the bank account. */
  private async accountOf(
    tx: Db,
    userId: string,
    method: string | null,
    bankAccountId: string | null,
  ): Promise<string | null> {
    if (method === 'Bank' || method === 'Network') {
      const bank = bankAccountId
        ? await tx.bankAccount.findUnique({ where: { id: bankAccountId } })
        : null;
      return (
        (method === 'Bank'
          ? bank?.accountTreeBank
          : bank?.accountTreeNetwork) ?? null
      );
    }
    const key = method ? POOLED_ACCOUNT[method] : undefined;
    if (!key) {
      return null;
    }
    const account = await tx.accountTree.findFirst({
      where: {
        accountKey: key,
        canReceiveAndPay: true,
        OR: [{ userId }, { userId: null }],
      },
      orderBy: { userId: { sort: 'asc', nulls: 'last' } },
    });
    return account?.id ?? null;
  }
}
