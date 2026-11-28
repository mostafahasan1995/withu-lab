import { Injectable } from '@nestjs/common';
import { trimDecimal } from '../../catalog/common/values';
import { money, round2, sum } from '../../common/money';
import { fromAppDateTime } from '../../common/serialization/app-time';
import { toApiRow } from '../../common/serialization/to-api-row';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { fixed2 } from '../finance-format';

type Db = Prisma.TransactionClient;

export interface StatementFilters {
  phone?: string;
  unique_reservation?: string;
  from?: string;
  to?: string;
}

const AMOUNTS = [
  'totalPrice',
  'tenantCommissionTaxAmount',
  'lessorCommissionTaxAmount',
  'netPrice',
  'receivedAmountLessor',
  'receivedAmount',
  'finalPrice',
] as const;

/** Lessor account statements: one row per WithU reservation, kept in step with what was received. */
@Injectable()
export class AccountStatementsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Statements of one lessor (`ownerId`) or of everybody (admin, `ownerId` null), newest first.
   * Only the admin sees the tenant-side amounts.
   */
  async list(ownerId: string | null, filters: StatementFilters) {
    const created = this.createdBetween(filters);
    const rows = created
      ? await this.prisma.accountStatement.findMany({
          where: {
            ...(ownerId && { userId: ownerId }),
            ...(filters.phone && { tenantPhone: filters.phone }),
            ...(filters.unique_reservation && {
              uniqueReservation: filters.unique_reservation,
            }),
            createdAt: created,
          },
          include: { reservation: true },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        })
      : [];
    const isAdmin = ownerId === null;
    const data = rows.map(({ reservation, ...row }) => {
      const view = toApiRow(row, AMOUNTS);
      return {
        ...view,
        ...Object.fromEntries(
          AMOUNTS.map((key) => [snake(key), trimDecimal(row[key])]),
        ),
        lessor_commission: reservation?.lessorCommission ?? null,
        tenant_commission: reservation?.tenantCommission ?? null,
        final_price: isAdmin ? trimDecimal(row.finalPrice) : null,
        tenant_commission_tax_amount: isAdmin
          ? trimDecimal(row.tenantCommissionTaxAmount)
          : null,
        received_amount: isAdmin ? trimDecimal(row.receivedAmount) : null,
        date: view.created_at,
      };
    });
    return { data, sums: this.sums(data) };
  }

  /**
   * Writes the statement of a WithU reservation from what has been received so far, and moves
   * the difference into what WithU owes the lessor. Call it inside the payment transaction.
   */
  async recordPayment(reservationId: string, tx: Db): Promise<void> {
    const reservation = await tx.reservation.findUniqueOrThrow({
      where: { id: reservationId },
      include: {
        reservedUnits: { include: { unit: { select: { title: true } } } },
        userOrdinary: { select: { username: true, phone: true } },
        user: { select: { username: true, phone: true } },
      },
    });
    const tenantTax = money(reservation.tenantCommissionAmount).plus(
      reservation.stateTaxAmountFromWithUTenant,
    );
    const lessorTax = money(reservation.lessorCommissionAmount).plus(
      reservation.stateTaxAmountFromWithULessor,
    );
    const receivedLessor = money(reservation.receivedAmount).minus(tenantTax);
    const net = round2(receivedLessor.minus(lessorTax));
    const values = {
      totalPrice: round2(money(reservation.finalPrice).minus(tenantTax)),
      tenantCommissionTaxAmount: round2(tenantTax),
      lessorCommissionTaxAmount: round2(lessorTax),
      netPrice: net,
      receivedAmountLessor: round2(receivedLessor),
      receivedAmount: reservation.receivedAmount,
      finalPrice: reservation.finalPrice,
    };
    const existing = await tx.accountStatement.findFirst({
      where: { reservationId },
    });
    if (existing) {
      await tx.accountStatement.update({
        where: { id: existing.id },
        data: values,
      });
    } else {
      const title = reservation.reservedUnits[0]?.unit?.title ?? '';
      await tx.accountStatement.create({
        data: {
          ...values,
          userId: reservation.userId,
          userOrdinaryId: reservation.userOrdinaryId,
          reservationId,
          uniqueReservation: reservation.uniqueId,
          data: `تم حجز وحدة ${title}`,
          tenantName: reservation.userOrdinary?.username ?? null,
          tenantPhone: reservation.userOrdinary?.phone ?? null,
          lessorName: reservation.user?.username ?? null,
        },
      });
    }
    if (reservation.userId) {
      await this.owe(
        tx,
        reservation.userId,
        net.minus(existing?.netPrice ?? 0),
        !existing,
        reservation.user,
      );
    }
  }

  /** Adds `delta` to what WithU owes the lessor (a new row on the lessor's first statement). */
  private async owe(
    tx: Db,
    userId: string,
    delta: ReturnType<typeof money>,
    newOrder: boolean,
    lessor: { username: string | null; phone: string | null } | null,
  ): Promise<void> {
    const { count } = await tx.paymentsToDelivered.updateMany({
      where: { userId },
      data: {
        totalAmount: { increment: delta.toString() },
        remainingAmount: { increment: delta.toString() },
        ...(newOrder && { numOrders: { increment: 1 } }),
      },
    });
    if (count === 0) {
      await tx.paymentsToDelivered.create({
        data: {
          userId,
          totalAmount: delta.toString(),
          remainingAmount: delta.toString(),
          numOrders: 1,
          lessorName: lessor?.username ?? null,
          phone: lessor?.phone ?? null,
        },
      });
    }
  }

  /** `from` / `to` are dates; `to` includes its whole day. Null when a date is not valid. */
  private createdBetween(
    filters: StatementFilters,
  ): Prisma.DateTimeFilter | undefined | null {
    const range: Prisma.DateTimeFilter = {};
    if (filters.from) {
      const from = fromAppDateTime(filters.from);
      if (!from) return null;
      range.gte = from;
    }
    if (filters.to) {
      const to = fromAppDateTime(`${filters.to.slice(0, 10)} 23:59:59`);
      if (!to) return null;
      range.lte = to;
    }
    return range;
  }

  private sums(data: Record<string, unknown>[]) {
    const keys = [
      'final_price',
      'total_price',
      'net_price',
      'received_amount',
      'received_amount_lessor',
      'tenant_commission_tax_amount',
      'lessor_commission_tax_amount',
    ];
    return Object.fromEntries(
      keys.map((key) => [
        key,
        fixed2(sum(data.map((row) => Number(row[key] ?? 0)))),
      ]),
    );
  }
}

const snake = (key: string) =>
  key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
