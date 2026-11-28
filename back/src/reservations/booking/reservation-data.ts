import type Decimal from 'decimal.js';
import { toMoneyString } from '../../common/money';
import type { Prisma } from '../../generated/prisma/client';
import type { BookingPlan } from './booking-plan';

export interface NewReservation {
  plan: BookingPlan;
  lessorId: string;
  propertyId: string;
  tenantId: string | null;
  status: 'accept' | 'pending' | 'payment_pending';
  received: Decimal;
  escorts: number;
  escortsChild: number;
  contract: string | null;
  /** Business bookings keep the lessor discount of the quote; tenants never have one. */
  keepLessorDiscount: boolean;
}

const num = (details: Record<string, unknown>, key: string): number =>
  Number(details[key] ?? 0);

/** The `reservations` row of a booking: the quote's prices and the booked period (old `ReservationDataPreparer`). */
export function reservationData(
  input: NewReservation,
): Prisma.ReservationUncheckedCreateInput {
  const { plan, received } = input;
  const d = plan.details;
  const discount = input.keepLessorDiscount ? plan.lessorDiscount : null;
  return {
    propertyId: input.propertyId,
    userId: input.lessorId,
    userOrdinaryId: input.tenantId,
    reservationSource: plan.source,
    rentType: plan.rentType,
    numDays: plan.numDays,
    numHours: plan.numHours,
    escorts: input.escorts,
    escortsChild: input.escortsChild,
    status: input.status,
    ...(input.keepLessorDiscount && {
      rentDiscountType: discount?.type ?? 'fixed',
      rentDiscount: discount?.value ?? 0,
      rentDiscountAmount: toMoneyString(
        plan.finalUnitPrice.minus(plan.totalPrice),
      ),
    }),
    insurance: num(d, 'insurance'),
    lessorCommission: num(d, 'lessor_commission'),
    lessorCommissionAmount: num(d, 'lessor_commission_amount'),
    tenantCommission: num(d, 'tenant_commission'),
    tenantCommissionAmount: num(d, 'tenant_commission_amount'),
    stateTax: num(d, 'state_tax'),
    stateTaxAmount: num(d, 'state_tax_amount'),
    stateTaxAmountFromWithUTenant: num(d, 'state_tax_amount_from_withU_tenant'),
    stateTaxAmountFromWithULessor: num(d, 'state_tax_amount_from_withU_lessor'),
    stateTaxAmountFromWithU: num(d, 'state_tax_amount_from_withU'),
    stateTaxAmountFromLessor: num(d, 'state_tax_amount_from_lessor'),
    totalPrice: toMoneyString(plan.totalPrice),
    finalPrice: toMoneyString(plan.finalPrice),
    receivedAmount: toMoneyString(received),
    remainingAmount: toMoneyString(plan.finalPrice.minus(received)),
    contract: input.contract,
    from: plan.window.from,
    to: plan.window.checkOut,
    priceCalculationDetails: d as Prisma.InputJsonObject,
  };
}
