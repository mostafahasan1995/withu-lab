/** Backend-shaped rows of the bookings screens (GET /business/reservation/:id), for the tests. */

export const BOOKING_ID = "0b6c1c9e-0000-4000-8000-0000000000b1";

export const reservationRow = {
  id: BOOKING_ID,
  unique_id: "BN000010",
  status: "accept",
  reservation_source: "reception",
  rent_type: "day",
  num_days: 3,
  num_hours: 0,
  from: "2026-11-26 00:00:00",
  to: "2026-11-29 00:00:00",
  created_at: "2026-11-23T09:30:00.000000Z",
  escorts: 2,
  escorts_child: 1,
  total_price: "600",
  rent_discount_amount: "30",
  state_tax: 15,
  state_tax_amount: "85.5",
  insurance: "0",
  final_price: "655.5",
  received_amount: "200",
  remaining_amount: "455.5",
  contract: "عقد إيجار للاختبار",
  user_ordinary_id: "0b6c1c9e-0000-4000-8000-0000000000c1",
  user_ordinary: {
    id: "0b6c1c9e-0000-4000-8000-0000000000c1",
    username: "سالم السالم",
    phone: "966550610408",
  },
  customer: {
    username: "سالم السالم",
    identity_residence: "1234567890",
    nationality: "سعودي",
    phone: "966550610408",
    city: "صقلية",
    country: "سعودية",
  },
  payment_lines: [
    { name: "Cash", amount: "150", bank_id: null },
    { name: "Bank", amount: "50", bank_id: "b1", bank_name: "بنك الراجحي", account_name: "حساب" },
  ],
  price_calculation_details: {
    details_unit_prices: [
      {
        title: "شقة غير مفروشة",
        num_days: 3,
        days: {
          other_days: { beforePrice: 200, afterPrice: 200, count: 2, total_price_after: 400 },
          thursday: { beforePrice: 250, afterPrice: 250, count: 1, total_price_after: 250 },
        },
        services: [{ name: "تقديم وجبات", price: 50, required: 1 }],
      },
    ],
  },
  property: {
    id: "p1",
    name: "عقار سكني",
    location: {
      city: "الرياض",
      neighborhood: "العليا",
      street: "شارع العليا",
      building: "الطابق 3",
      zip_code: "12251",
      lat: "24.7136",
      lng: "46.6753",
    },
    user: {
      username: "وائل الديري",
      commercial_registration_no: "11111111",
      tax_number: "741",
      phone: "966550610408",
      national_address_street: "الورود",
      national_address_country: "سعودية",
      terms_conditions_user: {
        conditions: "الحفاظ على أثاث العقار.",
        cancellation_policy: "سياسة الإلغاء للعقارات المؤجرة",
      },
    },
  },
  units: [
    {
      title: "شقة غير مفروشة",
      num_unit: 9,
      features: [{ id: "f1", name: "مصعد خاص" }],
    },
  ],
};

/**
 * The booking of the "booking details v2" design: 17 nights of one unit (Thursday, Friday and
 * Saturday 3 x 750 each, other days 8 x 250 = 8,750), a 10% lessor discount, VAT 15%, 200
 * received; the guest's saved address has an empty part ("null" of old clients).
 */
export const designRow = {
  ...reservationRow,
  num_days: 17,
  from: "2026-11-26 00:00:00",
  to: "2026-12-13 00:00:00",
  rent_discount_type: "percent",
  rent_discount: "10",
  rent_discount_amount: "875",
  total_price: "7875",
  tenant_commission: 0,
  tenant_commission_amount: "0",
  state_tax: 15,
  state_tax_amount: "1181.25",
  insurance: "100",
  final_price: "9056.25",
  received_amount: "200",
  remaining_amount: "8856.25",
  customer: { ...reservationRow.customer, full_address: "null-صقلية-سعودية" },
  price_calculation_details: {
    rent_type: "day",
    final_unit_price: 8750,
    total_price: 7875,
    final_price: 9056.25,
    details_unit_prices: [
      {
        title: "شقة غير مفروشة",
        num_days: 17,
        days: {
          thursday: { afterPrice: 750, count: 3, total_price_after: 2250 },
          friday: { afterPrice: 750, count: 3, total_price_after: 2250 },
          saturday: { afterPrice: 750, count: 3, total_price_after: 2250 },
          other_days: { afterPrice: 250, count: 8, total_price_after: 2000 },
        },
        services: [],
        total_unit_price_after: 8750,
        total_unit_price: 8750,
      },
    ],
  },
  units: [
    {
      ...reservationRow.units[0],
      access_time: "15:00",
      leaving_time: "12:00",
      features: ["مصعد خاص", "مسبح", "موقف سيارات", "واي فاي", "مطبخ", "تكييف"].map((name, i) => ({
        id: `f${i}`,
        name,
      })),
    },
  ],
};
