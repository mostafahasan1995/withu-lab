/** Backend-shaped rows of the admin bookings screens (GET /admin/reservation[/:id]), for the tests. */

export const BOOKING_ID = "0b6c1c9e-0000-4000-8000-0000000000b1";
export const CATEGORY_ID = "0b6c1c9e-0000-4000-8000-0000000000a1";
export const FEATURE_ID = "0b6c1c9e-0000-4000-8000-0000000000f1";

/** `GET /translatedConfig` (lang: ar), the parts the bookings use. */
export const lookupsData = {
  categories: [
    { id: CATEGORY_ID, name: "شقة سكنية" },
    { id: "bad", name: "" },
  ],
  features: [{ id: FEATURE_ID, name: "مصعد خاص" }],
  cities: [],
};

export const reservationRow = {
  id: BOOKING_ID,
  unique_id: "BN000010",
  status: "accept",
  reservation_source: "with_u",
  rent_type: "day",
  num_days: 17,
  num_hours: 0,
  from: "2026-11-26 00:00:00",
  to: "2026-12-12 00:00:00",
  created_at: "2026-11-23T09:30:00.000000Z",
  total_price: "3750",
  rent_discount_amount: "200",
  state_tax: 15,
  state_tax_amount: "532.5",
  insurance: "0",
  final_price: "4516",
  received_amount: "200",
  remaining_amount: "4316",
  user_ordinary_id: "0b6c1c9e-0000-4000-8000-0000000000c1",
  // A reception guest: the account has only a phone; the lessor saved the name.
  user_ordinary: {
    id: "0b6c1c9e-0000-4000-8000-0000000000c1",
    username: null,
    phone: "966550610408",
  },
  customer: {
    id: "cust-1",
    username: "سالم السالم",
    company_name: null,
    identity_residence: "12345678",
    nationality: "سعودي",
    phone: "966550610409",
    city: "صقلية",
    country: "سعودية",
  },
  payment_lines: [
    { name: "Cash", amount: "150", bank_id: null },
    { name: "Cash", amount: "50", bank_id: null },
  ],
  price_calculation_details: {
    details_unit_prices: [
      {
        title: "شقة غير مفروشة",
        num_days: 17,
        days: {
          other_days: { beforePrice: 200, afterPrice: 200, count: 14, total_price_after: 2800 },
          thursday: { beforePrice: 250, afterPrice: 250, count: 3, total_price_after: 750 },
        },
        services: [{ name: "تقديم وجبات", price: 50, required: 1 }],
      },
    ],
  },
  property: {
    id: "p1",
    name: "شقة غير مفروشة",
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
      national_address_neighborhood: "حي الورود",
      city: "الرياض",
      national_address_country: "سعودية",
      terms_conditions_user: {
        conditions: "<p>الحفاظ على أثاث العقار.</p><script>alert(1)</script>",
        cancellation_policy:
          '<p class="text-align-center"><strong>سياسة الإلغاء</strong> للعقارات المؤجرة</p>',
      },
    },
  },
  units: [
    {
      title: "شقة غير مفروشة",
      num_unit: 9,
      unit_category_id: CATEGORY_ID,
      features: [{ id: FEATURE_ID, name: "Private elevator" }],
    },
  ],
};

/** A list page of `GET /admin/reservation` (Laravel style). */
export const listPage = {
  current_page: 1,
  last_page: 2,
  per_page: 10,
  total: 12,
  data: [
    reservationRow,
    {
      ...reservationRow,
      id: "0b6c1c9e-0000-4000-8000-0000000000b2",
      unique_id: "BN000011",
      status: "pending",
      final_price: "0",
      user_ordinary: { id: "u2", username: "نورة", phone: "0500000000" },
      customer: null,
      units: [{ title: "شاليه البحر", unit_category_id: "unknown" }],
    },
    { id: "", status: "accept" },
    { id: "0b6c1c9e-0000-4000-8000-0000000000b3", status: "deleted" },
  ],
};
