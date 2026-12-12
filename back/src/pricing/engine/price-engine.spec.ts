import {
  calculatePrice,
  EmptyPeriodError,
  type PriceInput,
  type UnitPricingInput,
} from './price-engine';
import { presentPrice } from './price-presenter';

// 2026-11-04 is a Wednesday, so 05 = Thursday, 06 = Friday, 07 = Saturday, 08 = Sunday.
const unit = (over: Partial<UnitPricingInput> = {}): UnitPricingInput => ({
  unitId: 'u1',
  title: 'Unit',
  deposit: 0,
  basePrice: 100,
  weekendPrices: {},
  deal: null,
  newPropertyPromotion: false,
  longStay: [],
  offer: null,
  services: [],
  ...over,
});

const input = (over: Partial<PriceInput> = {}): PriceInput => ({
  rentType: 'day',
  source: 'with_u',
  from: '2026-11-04',
  to: '2026-11-05',
  taxRate: false,
  units: [unit()],
  coupon: null,
  ownerDiscount: null,
  insurance: 0,
  ...over,
});

const run = (over: Partial<PriceInput> = {}) => calculatePrice(input(over));
const total = (over: Partial<PriceInput> = {}) =>
  run(over).totalPrice.toNumber();
// Three nights Wed, Thu, Fri.
const THREE = { from: '2026-11-04', to: '2026-11-07' };
const hours = (from: string, to: string) => ({
  rentType: 'hour' as const,
  from: `2026-11-04 ${from}`,
  to: `2026-11-04 ${to}`,
});

describe('nights and hours', () => {
  it('1. prices one night', () => {
    const r = run();
    expect(r.totalPrice.toNumber()).toBe(100);
    expect(r.units[0].count).toBe(1);
  });

  it('2. sums the nights from `from` to `to - 1`', () => {
    expect(total({ from: '2026-11-02', to: '2026-11-05' })).toBe(300);
  });

  it('3. answers `to` as the last night', () => {
    expect(run(THREE).to).toBe('2026-11-06');
  });

  it('4. uses Thursday, Friday and Saturday prices when set', () => {
    const r = run({
      to: '2026-11-09',
      units: [
        unit({ weekendPrices: { thursday: 150, friday: 200, saturday: 180 } }),
      ],
    });
    expect(r.totalPrice.toNumber()).toBe(730);
    expect(Object.keys(r.units[0].groups)).toEqual([
      'other_days',
      'thursday',
      'friday',
      'saturday',
    ]);
    expect(r.units[0].groups.other_days.count).toBe(2);
  });

  it('5. falls back to the normal price for a weekend day without a price', () => {
    const r = run({
      ...THREE,
      units: [unit({ weekendPrices: { thursday: 150 } })],
    });
    expect(r.totalPrice.toNumber()).toBe(350);
  });

  it('6. a weekend price of 0 is used, not replaced', () => {
    const r = run({
      from: '2026-11-06',
      to: '2026-11-07',
      units: [unit({ weekendPrices: { friday: 0 } })],
    });
    expect(r.totalPrice.toNumber()).toBe(0);
  });

  it('7. counts hours from `from` to `to - 1h`', () => {
    const r = run({
      ...hours('10:00:00', '13:00:00'),
      units: [unit({ basePrice: 50 })],
    });
    expect(r.totalPrice.toNumber()).toBe(150);
    expect(r.units[0].count).toBe(3);
    expect(r.to).toBe('2026-11-04 12:00:00');
  });

  it('8. hour bookings ignore weekend prices', () => {
    const r = run({
      rentType: 'hour',
      from: '2026-11-06 10:00:00',
      to: '2026-11-06 12:00:00',
      units: [unit({ basePrice: 50, weekendPrices: { friday: 200 } })],
    });
    expect(r.totalPrice.toNumber()).toBe(100);
  });

  it('9. keeps the minutes when counting hours', () => {
    const r = run({
      ...hours('10:30:00', '12:30:00'),
      units: [unit({ basePrice: 50 })],
    });
    expect(r.units[0].count).toBe(2);
  });

  it('10. fails when less than one hour is booked', () => {
    expect(() => run(hours('10:00:00', '10:30:00'))).toThrow(EmptyPeriodError);
  });

  it('11. fails when no night is booked', () => {
    expect(() => run({ from: '2026-11-04', to: '2026-11-04' })).toThrow(
      EmptyPeriodError,
    );
  });
});

describe('discount priority', () => {
  const tiers = [
    { numDay: 3, percent: 10 },
    { numDay: 7, percent: 20 },
  ];
  const offer = { id: 'o1', type: 'fixed' as const, value: 30 };

  it('12. a deal fixes the first night only', () => {
    const r = run({
      ...THREE,
      units: [unit({ deal: { id: 'd1', price: 60 } })],
    });
    expect(r.totalPrice.toNumber()).toBe(260);
    expect(r.units[0].totalBefore.toNumber()).toBe(300);
    expect(r.units[0].dealId).toBe('d1');
    expect(r.units[0].groups.deal.afterPrice.toNumber()).toBe(60);
    expect(Object.keys(r.units[0].groups)).toEqual([
      'deal',
      'thursday',
      'friday',
    ]);
  });

  it('13. a deal on a single night leaves the other discounts unused but reported', () => {
    const r = run({
      units: [
        unit({
          deal: { id: 'd1', price: 60 },
          newPropertyPromotion: true,
          offer,
        }),
      ],
    });
    expect(r.totalPrice.toNumber()).toBe(60);
    expect(r.units[0].promotionalOffer.toNumber()).toBe(20);
    expect(r.units[0].offer).not.toBeNull();
  });

  it('14. the nights after a deal still get the promotion (old behaviour)', () => {
    const r = run({
      ...THREE,
      units: [
        unit({ deal: { id: 'd1', price: 60 }, newPropertyPromotion: true }),
      ],
    });
    expect(r.totalPrice.toNumber()).toBe(220);
  });

  it('15. the nights after a deal still get the long-stay discount (old behaviour)', () => {
    const r = run({
      ...THREE,
      units: [unit({ deal: { id: 'd1', price: 60 }, longStay: [tiers[0]] })],
    });
    expect(r.totalPrice.toNumber()).toBe(240);
  });

  it('16. a deal is ignored for hour bookings', () => {
    const r = run({
      ...hours('10:00:00', '12:00:00'),
      units: [unit({ basePrice: 50, deal: { id: 'd1', price: 1 } })],
    });
    expect(r.totalPrice.toNumber()).toBe(100);
    expect(r.units[0].dealId).toBeNull();
  });

  it('17. a negative deal price counts as 0', () => {
    const r = run({ units: [unit({ deal: { id: 'd1', price: -5 } })] });
    expect(r.totalPrice.toNumber()).toBe(0);
  });

  it('18. the promotion takes 20% and wins over long stay and offers', () => {
    const r = run({
      ...THREE,
      units: [unit({ newPropertyPromotion: true, longStay: tiers, offer })],
    });
    expect(r.totalPrice.toNumber()).toBe(240);
    expect(r.units[0].promotionalOffer.toNumber()).toBe(20);
    expect(r.units[0].longTermOffer.toNumber()).toBe(0);
    expect(r.units[0].offer).toBeNull();
  });

  it('19. long stay uses the biggest tier that fits and drops the offer', () => {
    const r = run({
      from: '2026-11-04',
      to: '2026-11-09',
      units: [unit({ longStay: tiers, offer })],
    });
    expect(r.totalPrice.toNumber()).toBe(450);
    expect(r.units[0].longTermOffer.toNumber()).toBe(10);
    expect(r.units[0].offer).toBeNull();
  });

  it('20. seven nights use the 7-day tier', () => {
    const r = run({
      from: '2026-11-04',
      to: '2026-11-11',
      units: [unit({ longStay: tiers })],
    });
    expect(r.totalPrice.toNumber()).toBe(560);
  });

  it('21. below every tier the offer applies and long term is 0', () => {
    const r = run({
      from: '2026-11-04',
      to: '2026-11-06',
      units: [unit({ longStay: tiers, offer })],
    });
    expect(r.totalPrice.toNumber()).toBe(140);
    expect(r.units[0].longTermOffer.toNumber()).toBe(0);
    expect(r.units[0].offer?.id).toBe('o1');
  });

  it('22. a tier with 0 days is ignored', () => {
    const r = run({
      ...THREE,
      units: [unit({ longStay: [{ numDay: 0, percent: 50 }] })],
    });
    expect(r.totalPrice.toNumber()).toBe(300);
  });

  it('23. a percent offer takes its percent off each night', () => {
    const r = run({
      to: '2026-11-06',
      units: [unit({ offer: { id: 'o1', type: 'percent', value: 10 } })],
    });
    expect(r.totalPrice.toNumber()).toBe(180);
    expect(r.units[0].offer?.value.toNumber()).toBe(10);
  });

  it('24. a fixed offer is taken off every night', () => {
    expect(total({ ...THREE, units: [unit({ offer })] })).toBe(210);
  });

  it('25. a fixed offer bigger than the night price gives 0', () => {
    const big = { id: 'o1', type: 'fixed' as const, value: 150 };
    expect(total({ units: [unit({ offer: big })] })).toBe(0);
  });

  it('26. the offer applies to the weekend price', () => {
    const r = run({
      from: '2026-11-05',
      to: '2026-11-06',
      units: [unit({ weekendPrices: { thursday: 150 }, offer })],
    });
    expect(r.totalPrice.toNumber()).toBe(120);
  });

  it('27. hour bookings get the promotion', () => {
    const r = run({
      ...hours('10:00:00', '13:00:00'),
      units: [unit({ basePrice: 50, newPropertyPromotion: true })],
    });
    expect(r.totalPrice.toNumber()).toBe(120);
  });

  it('28. hour bookings get the offer and ignore long stay', () => {
    const r = run({
      ...hours('10:00:00', '13:00:00'),
      units: [
        unit({
          basePrice: 50,
          longStay: [{ numDay: 1, percent: 90 }],
          offer: { id: 'o1', type: 'percent', value: 10 },
        }),
      ],
    });
    expect(r.totalPrice.toNumber()).toBe(135);
  });
});

describe('services', () => {
  const services = [
    { name: 'Clean', price: 30, required: true },
    { name: 'Breakfast', price: 20, required: false },
  ];

  it('29. adds each service once, not per night', () => {
    expect(total({ to: '2026-11-06', units: [unit({ services })] })).toBe(250);
  });

  it('30. services are not discounted by the promotion', () => {
    const r = run({
      to: '2026-11-06',
      units: [unit({ newPropertyPromotion: true, services: [services[0]] })],
    });
    expect(r.totalPrice.toNumber()).toBe(190);
    expect(r.units[0].totalAfter.toNumber()).toBe(160);
  });

  it('31. services are counted for every unit', () => {
    const r = run({
      units: [unit({ services }), unit({ unitId: 'u2', services })],
    });
    expect(r.totalPrice.toNumber()).toBe(300);
  });
});

describe('coupon and owner discount', () => {
  const two = [unit(), unit({ unitId: 'u2' })];

  it('32. a fixed coupon is taken off', () => {
    const r = run({
      ...THREE,
      coupon: { type: 'fixed', value: 50 },
    });
    expect(r.totalPrice.toNumber()).toBe(250);
    expect(r.priceAfterCoupon.toNumber()).toBe(250);
  });

  it('33. a percent coupon is taken off', () => {
    expect(total({ ...THREE, coupon: { type: 'percent', value: 10 } })).toBe(
      270,
    );
  });

  it('34. a coupon never goes below 0', () => {
    expect(total({ coupon: { type: 'fixed', value: 500 } })).toBe(0);
  });

  it('35. a fixed coupon is split equally across the units', () => {
    const r = run({ units: two, coupon: { type: 'fixed', value: 50 } });
    expect(r.units.map((u) => u.afterCoupon.toNumber())).toEqual([75, 75]);
    expect(r.totalPrice.toNumber()).toBe(150);
  });

  it('36. a percent coupon applies to each unit', () => {
    const r = run({
      units: [unit(), unit({ unitId: 'u2', basePrice: 200 })],
      coupon: { type: 'percent', value: 10 },
    });
    expect(r.totalPrice.toNumber()).toBe(270);
  });

  it('37. the coupon applies after the services', () => {
    const r = run({
      units: [unit({ services: [{ name: 'S', price: 50, required: true }] })],
      to: '2026-11-06',
      coupon: { type: 'percent', value: 10 },
    });
    expect(r.totalPrice.toNumber()).toBe(225);
  });

  it('38. the owner discount applies after the coupon', () => {
    const r = run({
      to: '2026-11-06',
      coupon: { type: 'percent', value: 10 },
      ownerDiscount: { type: 'fixed', value: 30 },
    });
    expect(r.priceAfterCoupon.toNumber()).toBe(180);
    expect(r.totalPrice.toNumber()).toBe(150);
  });

  it('39. a percent owner discount (100% gives 0)', () => {
    expect(
      total({
        to: '2026-11-06',
        ownerDiscount: { type: 'percent', value: 50 },
      }),
    ).toBe(100);
    expect(total({ ownerDiscount: { type: 'percent', value: 100 } })).toBe(0);
  });

  it('40. a fixed owner discount never goes below 0', () => {
    expect(total({ ownerDiscount: { type: 'fixed', value: 500 } })).toBe(0);
  });

  it('41. a fixed owner discount is split across the units', () => {
    const r = run({
      units: two,
      ownerDiscount: { type: 'fixed', value: 60 },
    });
    expect(r.totalPrice.toNumber()).toBe(140);
    expect(r.ownerDiscount?.value).toEqual(expect.anything());
    expect(Number(r.ownerDiscount?.value)).toBe(30);
  });

  it('42. coupon then owner percent', () => {
    const r = run({
      to: '2026-11-06',
      coupon: { type: 'fixed', value: 10 },
      ownerDiscount: { type: 'percent', value: 10 },
    });
    expect(r.totalPrice.toNumber()).toBe(171);
  });

  it('43. discount_amount is the saving including services', () => {
    const r = run({
      ...THREE,
      units: [
        unit({
          newPropertyPromotion: true,
          services: [{ name: 'S', price: 20, required: true }],
        }),
      ],
    });
    expect(r.units[0].discountAmount.toNumber()).toBe(60);
  });
});

describe('commission, VAT and deposit', () => {
  it('44. WithU: 2% from the tenant, 10% inside the price, 15% VAT', () => {
    const r = run({ units: [unit({ deposit: 20 })] });
    expect(r.tenantCommission).toBe(2);
    expect(r.ownerCommission).toBe(10);
    expect(r.tenantCommissionAmount.toNumber()).toBe(2);
    expect(r.ownerCommissionAmount.toFixed(4)).toBe('9.0909');
    expect(r.vatAmount.toNumber()).toBe(15.3);
    expect(r.finalPrice.toNumber()).toBe(117.3);
    expect(r.vatFromOwner.toFixed(4)).toBe('13.6364');
    expect(r.vatFromWithU.toFixed(4)).toBe('1.6636');
    expect(r.vatFromWithUTenant.toNumber()).toBe(0.3);
    expect(r.vatFromWithUOwner.toFixed(4)).toBe('1.3636');
  });

  it('45. WithU deposit is the VAT-inclusive price times the deposit percent plus the tenant fees', () => {
    const r = run({ units: [unit({ deposit: 20 })] });
    expect(r.partialAmount.toNumber()).toBe(25.3);
    expect(r.balance.toNumber()).toBe(92);
  });

  it('46. reception without tax: no commission and no VAT', () => {
    const r = run({ source: 'reception', taxRate: false });
    expect(r.tenantCommissionAmount.toNumber()).toBe(0);
    expect(r.ownerCommissionAmount.toNumber()).toBe(0);
    expect(r.vat).toBe(0);
    expect(r.finalPrice.toNumber()).toBe(100);
  });

  it('47. reception with tax charges 15% VAT and no commission', () => {
    const r = run({ source: 'reception', taxRate: true });
    expect(r.vatAmount.toNumber()).toBe(15);
    expect(r.finalPrice.toNumber()).toBe(115);
    expect(r.tenantCommission).toBe(0);
  });

  it('48. reception deposit', () => {
    const r = run({
      source: 'reception',
      taxRate: true,
      units: [unit({ deposit: 30 })],
    });
    expect(r.partialAmount.toNumber()).toBe(34.5);
    expect(r.balance.toNumber()).toBe(80.5);
  });

  it('49. the deposit is summed per unit with its own percent', () => {
    const r = run({
      units: [
        unit({ deposit: 10 }),
        unit({ unitId: 'u2', basePrice: 200, deposit: 50 }),
      ],
    });
    expect(r.finalPrice.toNumber()).toBe(351.9);
    expect(r.partialAmount.toNumber()).toBe(133.4);
    expect(r.balance.toNumber()).toBe(218.5);
  });

  it('50. a free unit costs nothing', () => {
    const r = run({ units: [unit({ basePrice: 0 })] });
    expect(r.finalPrice.toNumber()).toBe(0);
    expect(r.partialAmount.toNumber()).toBe(0);
  });

  it('51. insurance is reported but not added to the totals', () => {
    const r = run({ insurance: 50 });
    expect(r.insurance.toNumber()).toBe(50);
    expect(r.finalPrice.toNumber()).toBe(117.3);
  });

  it('52. VAT is taken on price plus the tenant commission', () => {
    const r = run({ units: [unit({ basePrice: 33.33 })] });
    expect(r.finalPrice.toFixed(5)).toBe('39.09609');
  });
});

describe('response shape', () => {
  it('53. cuts to 2 decimals instead of rounding, after summing', () => {
    const api = presentPrice(
      run({ units: [unit({ basePrice: 33.33 })] }),
      null,
    );
    expect(api.tenant_commission_amount).toBe(0.66);
    expect(api.state_tax_amount).toBe(5.09);
    expect(api.final_price).toBe(39.09);
  });

  it('54. exact decimals avoid the float cut of 1.15 to 1.14', () => {
    const api = presentPrice(run({ units: [unit({ basePrice: 1.15 })] }), null);
    expect(api.total_price).toBe(1.15);
  });

  it('55. `first` keeps the exact price, the rest is cut', () => {
    const r = run({
      units: [
        unit({
          basePrice: 33.33,
          offer: { id: 'o1', type: 'percent', value: 15 },
        }),
      ],
    });
    const detail = presentPrice(r, null).details_unit_prices as {
      first: { afterPrice: number };
      total_unit_price_after: number;
    }[];
    expect(detail[0].first.afterPrice).toBe(28.3305);
    expect(detail[0].total_unit_price_after).toBe(28.33);
  });

  it('56. day units carry days and deal_id, hour units carry hours', () => {
    const day = presentPrice(run(), 'CODE');
    const dayUnit = (day.details_unit_prices as Record<string, unknown>[])[0];
    expect(day.code_coupon).toBe('CODE');
    expect(dayUnit).toHaveProperty('days.other_days.total_price_after', 100);
    expect(dayUnit).toHaveProperty('deal_id', null);
    const hour = presentPrice(run(hours('10:00:00', '12:00:00')), null);
    const hourUnit = (hour.details_unit_prices as Record<string, unknown>[])[0];
    expect(hourUnit).toHaveProperty('num_hours', 2);
    expect(hourUnit).not.toHaveProperty('days');
    expect(hourUnit).toHaveProperty('hours.beforePrice', 100);
  });

  it('57. services show `required` as 1 or 0', () => {
    const api = presentPrice(
      run({
        units: [unit({ services: [{ name: 'S', price: 5, required: true }] })],
      }),
      null,
    );
    const detail = api.details_unit_prices as Record<string, unknown>[];
    expect(detail[0].services).toEqual([{ name: 'S', price: 5, required: 1 }]);
  });

  it('58. the owner discount details keep the per-unit share', () => {
    const api = presentPrice(
      run({
        units: [unit(), unit({ unitId: 'u2' })],
        ownerDiscount: { type: 'fixed', value: 25 },
      }),
      null,
    );
    expect(api.lessor_discount_details).toEqual({ type: 'fixed', value: 12.5 });
  });
});

describe('date prices (business calendar)', () => {
  // Wed 04, Thu 05, Fri 06 (THREE); the weekend prices are 150 / 200 / 180.
  const weekend = { thursday: 150, friday: 200, saturday: 180 };

  it('59. a date price replaces the base price of its night, in a group keyed by its date', () => {
    const r = run({
      ...THREE,
      units: [unit({ dayPrices: { '2026-11-04': 70 } })],
    });
    expect(r.totalPrice.toNumber()).toBe(70 + 100 + 100);
    expect(r.units[0].groups['2026-11-04']).toMatchObject({ count: 1 });
    expect(r.units[0].groups['2026-11-04'].beforePrice.toNumber()).toBe(70);
    expect(Object.keys(r.units[0].groups)).toEqual([
      '2026-11-04',
      'thursday',
      'friday',
    ]);
    expect(r.units[0].first.beforePrice.toNumber()).toBe(70);
  });

  it('60. a date price comes before the weekend price; other nights keep theirs', () => {
    const r = run({
      ...THREE,
      units: [
        unit({ weekendPrices: weekend, dayPrices: { '2026-11-05': 90 } }),
      ],
    });
    expect(r.totalPrice.toNumber()).toBe(100 + 90 + 200);
    expect(Object.keys(r.units[0].groups)).toEqual([
      'other_days',
      '2026-11-05',
      'friday',
    ]);
  });

  it('61. long-stay discounts apply on top of a date price', () => {
    const r = run({
      from: '2026-11-02',
      to: '2026-11-09',
      units: [
        unit({
          longStay: [{ numDay: 7, percent: 10 }],
          dayPrices: { '2026-11-03': 200 },
        }),
      ],
    });
    // 6 nights of 100 and one of 200, 10% off each.
    expect(r.units[0].totalBefore.toNumber()).toBe(800);
    expect(r.totalPrice.toNumber()).toBe(720);
    expect(r.units[0].groups['2026-11-03'].afterPrice.toNumber()).toBe(180);
  });

  it('62. the new-property promotion and offers apply on top of a date price', () => {
    const promoted = run({
      units: [
        unit({ newPropertyPromotion: true, dayPrices: { '2026-11-04': 50 } }),
      ],
    });
    expect(promoted.totalPrice.toNumber()).toBe(40);
    const offered = run({
      units: [
        unit({
          offer: { id: 'o1', type: 'fixed', value: 5 },
          dayPrices: { '2026-11-04': 50 },
        }),
      ],
    });
    expect(offered.totalPrice.toNumber()).toBe(45);
  });

  it('63. a deal still fixes the first night (its before price is the date price)', () => {
    const r = run({
      ...THREE,
      units: [
        unit({
          deal: { id: 'd1', price: 60 },
          dayPrices: { '2026-11-04': 70, '2026-11-05': 80 },
        }),
      ],
    });
    expect(r.units[0].groups.deal.beforePrice.toNumber()).toBe(70);
    expect(r.units[0].groups.deal.afterPrice.toNumber()).toBe(60);
    expect(r.units[0].groups['2026-11-05'].afterPrice.toNumber()).toBe(80);
    expect(r.totalPrice.toNumber()).toBe(60 + 80 + 100);
  });

  it('64. hour bookings take the date price for the hours of that date only', () => {
    const r = run({
      rentType: 'hour',
      from: '2026-11-04 22:00:00',
      to: '2026-11-05 02:00:00',
      units: [unit({ dayPrices: { '2026-11-05': 30 } })],
    });
    // 22:00 and 23:00 on the 4th at 100, 00:00 and 01:00 on the 5th at 30.
    expect(r.units[0].count).toBe(4);
    expect(r.totalPrice.toNumber()).toBe(260);
    expect(r.units[0].groups).toEqual({});
  });

  it('65. no date price, or none in the period: the result is the same as before', () => {
    const plain = run({ ...THREE, units: [unit({ weekendPrices: weekend })] });
    for (const dayPrices of [{}, { '2026-12-25': 10 }]) {
      const priced = run({
        ...THREE,
        units: [unit({ weekendPrices: weekend, dayPrices })],
      });
      expect(presentPrice(priced, null)).toEqual(presentPrice(plain, null));
    }
  });

  it('66. the response lists the date group with its own totals', () => {
    const api = presentPrice(
      run({ ...THREE, units: [unit({ dayPrices: { '2026-11-06': 100.5 } })] }),
      null,
    );
    const detail = (api.details_unit_prices as Record<string, unknown>[])[0];
    const night = {
      beforePrice: 100,
      afterPrice: 100,
      count: 1,
      total_price_before: 100,
      total_price_after: 100,
    };
    expect(detail.days).toEqual({
      other_days: night,
      thursday: night,
      '2026-11-06': {
        beforePrice: 100.5,
        afterPrice: 100.5,
        count: 1,
        total_price_before: 100.5,
        total_price_after: 100.5,
      },
    });
    expect(detail.total_unit_price).toBe(300.5);
  });
});
