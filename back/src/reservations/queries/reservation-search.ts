import type { Prisma } from '../../generated/prisma/client';
import { trimDecimal } from '../../catalog/common/values';
import type { ReservationScope } from './reservation-queries.service';

/** Longest search text looked at. */
export const SEARCH_MAX = 100;

/**
 * `search` of a reservation list: part of the booking number (a leading `#` is ignored), of the
 * guest's account name or company, or of the name a lessor saved for that guest in the customer
 * list (a lessor: their own list; the admin: any lessor's list, as reception guests are often
 * named only there). Case-insensitive. Null when there is nothing to search for.
 */
export function searchWhere(
  scope: ReservationScope,
  search: string | undefined,
): Prisma.ReservationWhereInput[] | null {
  const text = (search ?? '').trim().replace(/^#/, '').slice(0, SEARCH_MAX);
  if (!text) {
    return null;
  }
  const like = { contains: text, mode: 'insensitive' as const };
  const saved: Prisma.BusinessTenantWhereInput = {
    deletedAt: null,
    OR: [{ username: like }, { companyName: like }],
  };
  const names: Prisma.UserOrdinaryWhereInput[] = [
    { username: like },
    { companyName: like },
    ...(scope.kind === 'business'
      ? [{ lessorCustomers: { some: { userId: scope.id, ...saved } } }]
      : scope.kind === 'admin'
        ? [{ lessorCustomers: { some: saved } }]
        : []),
  ];
  return [{ uniqueId: like }, { userOrdinary: { is: { OR: names } } }];
}

export interface PaymentLine {
  /** Payment method (`Cash`, `Bank`, `Network`, ...) or the online payment provider. */
  name: string | null;
  amount: string | null;
  bank_id: string | null;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const amountOf = (value: unknown): string | null => {
  const n =
    typeof value === 'number' || typeof value === 'string'
      ? Number(value)
      : NaN;
  return value !== '' && Number.isFinite(n) ? trimDecimal(n) : null;
};

/**
 * How a booking was paid: the desk payments saved on the lessor's invoice (reception), else
 * the paid online payments (WithU).
 */
export function paymentLinesOf(
  invoiceLines: Prisma.JsonValue | undefined,
  payments: { provider: string; amount: Prisma.Decimal }[],
): PaymentLine[] {
  const lines = Array.isArray(invoiceLines) ? invoiceLines : [];
  const desk = lines.flatMap((item: unknown) =>
    isObject(item)
      ? [
          {
            name: typeof item.name === 'string' ? item.name : null,
            amount: amountOf(item.amount),
            bank_id: typeof item.bank_id === 'string' ? item.bank_id : null,
          },
        ]
      : [],
  );
  return desk.length
    ? desk
    : payments.map((payment) => ({
        name: payment.provider,
        amount: trimDecimal(payment.amount),
        bank_id: null,
      }));
}
