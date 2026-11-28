import { money } from '../../common/money';
import { planBooking } from './booking-plan';
import { reservationData } from './reservation-data';

const details = {
  reservation_source: 'with_u',
  rent_type: 'day',
  from: '2030-03-01',
  to: '2030-03-02',
  details_unit_prices: [{ unit_id: 'u1', num_days: 2, deposit: 20 }],
  final_price: 351.9,
  total_price: 300,
  final_unit_price: 330,
  partial_amount: 75.9,
  insurance: 10,
  lessor_commission: 5,
  lessor_commission_amount: 15,
  tenant_commission: 2,
  tenant_commission_amount: 6,
  state_tax: 15,
  state_tax_amount: 45.9,
  state_tax_amount_from_withU: 1.5,
  state_tax_amount_from_withU_tenant: 0.9,
  state_tax_amount_from_withU_lessor: 0.6,
  state_tax_amount_from_lessor: 44.4,
  lessor_discount_details: { type: 'fixed', value: 30 },
};

const input = (keepLessorDiscount: boolean) => {
  const plan = planBooking(details);
  if (!plan) throw new Error('plan');
  return {
    plan,
    lessorId: 'lessor',
    propertyId: 'property',
    tenantId: 'tenant',
    status: 'payment_pending' as const,
    received: money(0),
    escorts: 2,
    escortsChild: 1,
    contract: null,
    keepLessorDiscount,
  };
};

describe('reservationData', () => {
  it('copies the quote and holds the check-out day as the end of the reservation', () => {
    const data = reservationData(input(false));
    expect(data).toMatchObject({
      propertyId: 'property',
      userId: 'lessor',
      userOrdinaryId: 'tenant',
      numDays: 2,
      numHours: 0,
      status: 'payment_pending',
      totalPrice: '300.00',
      finalPrice: '351.90',
      receivedAmount: '0.00',
      remainingAmount: '351.90',
      stateTaxAmountFromWithUTenant: 0.9,
      lessorCommission: 5,
    });
    expect((data.from as Date).toISOString()).toBe('2030-02-28T21:00:00.000Z');
    expect((data.to as Date).toISOString()).toBe('2030-03-02T21:00:00.000Z');
    expect(data).not.toHaveProperty('rentDiscountType');
  });

  it('keeps the lessor discount of the quote only for lessor bookings', () => {
    expect(reservationData(input(true))).toMatchObject({
      rentDiscountType: 'fixed',
      rentDiscount: 30,
      rentDiscountAmount: '30.00',
    });
  });

  it('subtracts what was received from the remaining amount', () => {
    const data = reservationData({ ...input(false), received: money(100) });
    expect(data).toMatchObject({
      receivedAmount: '100.00',
      remainingAmount: '251.90',
    });
  });
});
