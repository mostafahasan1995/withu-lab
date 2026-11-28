import { onlineAmount, planBooking } from './booking-plan';

const quote = (extra: Record<string, unknown> = {}) => ({
  reservation_source: 'with_u',
  rent_type: 'day',
  from: '2030-03-01',
  to: '2030-03-03',
  details_unit_prices: [
    {
      unit_id: 'u1',
      deal_id: 'd1',
      offer: { id: 'o1' },
      num_days: 3,
      deposit: 20,
    },
    { unit_id: 'u2', num_days: 3, deposit: 0 },
  ],
  code_coupon: 'TEN',
  final_price: 690,
  total_price: 600,
  final_unit_price: 600,
  partial_amount: 90,
  ...extra,
});

describe('planBooking', () => {
  it('reads units, promotions, counts and prices from the snapshot', () => {
    const plan = planBooking(quote());
    expect(plan).toMatchObject({
      rentType: 'day',
      source: 'with_u',
      unitIds: ['u1', 'u2'],
      offerIds: ['o1'],
      dealIds: ['d1'],
      couponCode: 'TEN',
      numDays: 6,
      numHours: 0,
    });
    expect(plan?.finalPrice.toNumber()).toBe(690);
    expect(plan?.deposit.toNumber()).toBe(20);
  });

  it('counts hours for an hourly quote', () => {
    const plan = planBooking(
      quote({
        rent_type: 'hour',
        from: '2030-03-01 10:00:00',
        to: '2030-03-01 12:00:00',
        details_unit_prices: [{ unit_id: 'u1', num_hours: 3 }],
      }),
    );
    expect(plan).toMatchObject({ numDays: 0, numHours: 3 });
  });

  it('rejects a quote without units or with bad dates', () => {
    expect(planBooking(quote({ details_unit_prices: [] }))).toBeNull();
    expect(planBooking(quote({ from: 'bad' }))).toBeNull();
  });
});

describe('onlineAmount', () => {
  it('pays the deposit for 1, the full price for 2 and nothing for a request', () => {
    const plan = planBooking(quote());
    if (!plan) throw new Error('plan');
    expect(onlineAmount(plan, 1).toNumber()).toBe(90);
    expect(onlineAmount(plan, 2).toNumber()).toBe(690);
    expect(onlineAmount(plan, 0).toNumber()).toBe(0);
  });
});
