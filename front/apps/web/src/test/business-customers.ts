/** Backend rows of the customer list and reviews, shaped like withunew-back answers. */

export const ACCOUNT_ID = "4d2f0c1e-8a5b-4c3d-9e7f-1a2b3c4d5e6f";
export const ACCOUNT_2_ID = "5e3a1d2f-9b6c-4d4e-8f80-2b3c4d5e6f70";
export const RECORD_ID = "0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9";
export const BOOKING_ID = "7f8e9d0c-1b2a-4394-a5b6-c7d8e9f0a1b2";
export const REVIEW_ID = "9a8b7c6d-5e4f-4321-9abc-def012345678";
export const UNIT_ID = "1a2b3c4d-5e6f-4708-9a1b-2c3d4e5f6a7b";
export const PROPERTY_ID = "2b3c4d5e-6f70-4819-8a2b-3c4d5e6f7a8b";

/** A `business_tenants` row as `FiltersAndSearch` lists it. */
export const backendCustomer = (extra: Record<string, unknown> = {}) => ({
  id: RECORD_ID,
  unique_id: "10",
  user_id: "owner",
  user_ordinary_id: ACCOUNT_ID,
  username: "سالم السالم",
  company_name: null,
  identity_residence: "12345678",
  identity_type: "identity",
  tax_number: null,
  commercial_register: null,
  full_address: "4524",
  nationality: "سعودي",
  country: "سعودية",
  city: "صقلية",
  phone: "966550610408",
  date_of_birth: "1993-01-22",
  type: "individual",
  national_address_country: null,
  national_address_neighborhood: "الحي",
  national_address_street: null,
  national_address_postal_code: "12345",
  national_address_building_num: null,
  national_address_sub_number: null,
  deleted_at: null,
  created_at: "2026-11-20T10:00:00.000000Z",
  updated_at: "2026-11-20T10:00:00.000000Z",
  ...extra,
});

export const customersPage = (rows: unknown[], extra: Record<string, unknown> = {}) => ({
  current_page: 1,
  data: rows,
  last_page: 1,
  per_page: 10,
  total: rows.length,
  ...extra,
});

/** `show/:user_ordinary_id` data. */
export const backendCustomerShow = (extra: Record<string, unknown> = {}) => ({
  customer: {
    id: ACCOUNT_ID,
    username: "Account name",
    email: "fyjafiwisa@mailinator.com",
    phone: "966550610408",
    type: "individual",
  },
  business_customer: backendCustomer(),
  The_total_amount: "27800.00",
  num_reservations: 1,
  last_reservation: "2026-11-24T09:15:00.000000Z",
  reservations: [
    {
      id: BOOKING_ID,
      unique_id: "BN000010",
      total_price: "100",
      created_at: "2026-04-26T10:22:00.000000Z",
      property_id: PROPERTY_ID,
      property: { id: PROPERTY_ID, title: "شقة سكنية" },
      units: [{ id: UNIT_ID, title: "شقة سكنية كسوة ديلوكس" }],
    },
  ],
  ...extra,
});

/** A review as `business/review/unitWithFiltersAndSearch` lists it. */
export const backendReview = (extra: Record<string, unknown> = {}) => ({
  id: REVIEW_ID,
  unique_id: "9",
  unit_id: UNIT_ID,
  user_ordinary_id: ACCOUNT_ID,
  reason: "عقار مميز وأنصح بالتعامل مع مالك العقار",
  rating: "4.5",
  cleanliness: "4",
  accuracy: "5",
  check_in: "4",
  communication: "5",
  value: "4.5",
  translate_file_path: null,
  deleted_at: null,
  created_at: "2026-04-26T10:22:00.000000Z",
  translated_data: null,
  unit: { id: UNIT_ID, title: "شقة سكنية كسوة ديلوكس", property_id: PROPERTY_ID },
  user_ordinary: {
    id: ACCOUNT_ID,
    username: "سالم السالم",
    company_name: null,
    city: "صقلية",
    country: "سعودية",
    image: null,
  },
  ...extra,
});
