import { Prisma } from '../../generated/prisma/client';
import type { Reservation } from '../../generated/prisma/client';
import {
  isOverdue,
  overdueWhere,
  paymentDeadlineOf,
  paymentDueFrom,
  secondsLeft,
  UNPAID_HOURS,
} from './payment-deadline';
import { presentReservation } from './reservation-presenter';

const at = (iso: string) => new Date(iso);

describe('payment deadline', () => {
  const created = at('2026-12-14T08:00:00.000Z');
  const accepted = at('2026-12-15T10:30:00.000Z');

  it('gives the tenant 24 hours from the moment the booking waits for its payment', () => {
    expect(UNPAID_HOURS).toBe(24);
    expect(paymentDueFrom(accepted).toISOString()).toBe(
      '2026-12-16T10:30:00.000Z',
    );
  });

  it('uses the stored deadline (set on acceptance) of a booking waiting for its payment', () => {
    const row = {
      status: 'payment_pending',
      paymentDueAt: paymentDueFrom(accepted),
      createdAt: created,
    };
    expect(paymentDeadlineOf(row)?.toISOString()).toBe(
      '2026-12-16T10:30:00.000Z',
    );
    expect(secondsLeft(row, at('2026-12-16T09:30:00.000Z'))).toBe(3600);
    expect(isOverdue(row, at('2026-12-16T10:29:59.000Z'))).toBe(false);
    expect(isOverdue(row, at('2026-12-16T10:30:00.000Z'))).toBe(true);
  });

  it('counts an older row without a deadline from its creation', () => {
    const row = {
      status: 'payment_pending',
      paymentDueAt: null,
      createdAt: created,
    };
    expect(paymentDeadlineOf(row)?.toISOString()).toBe(
      '2026-12-15T08:00:00.000Z',
    );
    expect(isOverdue(row, at('2026-12-15T08:00:00.000Z'))).toBe(true);
  });

  it('has no deadline outside payment_pending, and never counts below zero', () => {
    for (const status of ['pending', 'accept', 'cancel']) {
      const row = { status, paymentDueAt: accepted, createdAt: created };
      expect(paymentDeadlineOf(row)).toBeNull();
      expect(secondsLeft(row)).toBeNull();
      expect(isOverdue(row, at('2030-01-01T00:00:00.000Z'))).toBe(false);
    }
    const late = {
      status: 'payment_pending',
      paymentDueAt: accepted,
      createdAt: created,
    };
    expect(secondsLeft(late, at('2026-12-20T00:00:00.000Z'))).toBe(0);
  });

  it('selects the stored deadlines that passed and the old rows older than 24 hours', () => {
    const now = at('2026-12-16T12:00:00.000Z');
    expect(overdueWhere(now)).toEqual({
      status: 'payment_pending',
      deletedAt: null,
      OR: [
        { paymentDueAt: { lte: now } },
        {
          paymentDueAt: null,
          createdAt: { lte: at('2026-12-15T12:00:00.000Z') },
        },
      ],
    });
  });
});

describe('presentReservation payment deadline', () => {
  const row = (over: Partial<Reservation>): Reservation =>
    ({
      id: 'r1',
      status: 'payment_pending',
      paymentDueAt: at('2026-12-16T10:30:00.000Z'),
      refusedAt: null,
      refusalReason: null,
      createdAt: at('2026-12-14T08:00:00.000Z'),
      updatedAt: at('2026-12-14T08:00:00.000Z'),
      from: null,
      to: null,
      giftedToUserOrdinaryId: null,
      stateTaxAmountFromWithUTenant: new Prisma.Decimal(0),
      stateTaxAmountFromWithULessor: new Prisma.Decimal(0),
      stateTaxAmountFromWithU: new Prisma.Decimal(0),
      rentDiscount: new Prisma.Decimal(0),
      rentDiscountAmount: new Prisma.Decimal(0),
      insurance: new Prisma.Decimal(0),
      lessorCommissionAmount: new Prisma.Decimal(0),
      tenantCommissionAmount: new Prisma.Decimal(0),
      stateTaxAmount: new Prisma.Decimal(0),
      stateTaxAmountFromLessor: new Prisma.Decimal(0),
      totalPrice: new Prisma.Decimal(0),
      finalPrice: new Prisma.Decimal(0),
      receivedAmount: new Prisma.Decimal(0),
      remainingAmount: new Prisma.Decimal(0),
      ...over,
    }) as Reservation;

  it('gives the deadline and the seconds left of a booking waiting for its payment', () => {
    const out = presentReservation(row({}), at('2026-12-16T10:00:00.000Z'));
    expect(out.payment_due_at).toBe('2026-12-16T10:30:00.000000Z');
    expect(out.payment_due_in).toBe(1800);
  });

  it('gives no deadline once the booking is paid, and keeps the refusal fields', () => {
    const out = presentReservation(
      row({
        status: 'cancel',
        refusedAt: at('2026-12-15T09:00:00.000Z'),
        refusalReason: 'Dates are closed',
      }),
    );
    expect(out.payment_due_at).toBeNull();
    expect(out.payment_due_in).toBeNull();
    expect(out.refused_at).toBe('2026-12-15T09:00:00.000000Z');
    expect(out.refusal_reason).toBe('Dates are closed');
  });
});
