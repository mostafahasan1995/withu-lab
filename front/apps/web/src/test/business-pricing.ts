/** Backend rows of the pricing lists (shaped like withunew-back `toApiRow`). */

export const COUPON_ID = "1f0c7e62-5a1d-4c51-9a54-0d0e7a1c2b11";
export const COUPON_2_ID = "2a4c4c7e-6f43-4a3a-8c0b-58a2f3d1e902";
export const OFFER_ID = "3b8f8a0e-3c1d-4a51-9a54-0d0e7a1c2b13";
export const UNIT_ID = "4c6c0a62-1b0f-4e1a-8f63-2f4b8f0d7a14";
export const UNIT_2_ID = "5d6c0a62-1b0f-4e1a-8f63-2f4b8f0d7a15";
export const DEAL_ID = "6e6c0a62-1b0f-4e1a-8f63-2f4b8f0d7a16";

/** A coupon as `indexCouponWithFiltersAndSearch` serialises it. */
export const backendCoupon = (over: Record<string, unknown> = {}) => ({
  id: COUPON_ID,
  unique_id: "10",
  name: "عطلة",
  code: "FG463453",
  num_usage: 5,
  remaining_usage: 2,
  status: "active",
  type_coupon: "fixed",
  value_coupon: "10",
  from: "2026-05-19",
  to: "2026-05-22",
  user_id: "0b6c0a62-1b0f-4e1a-8f63-2f4b8f0d7a10",
  ...over,
});

/** An offer as `indexOfferWithFiltersAndSearch` serialises it, with its unit and property. */
export const backendOffer = (over: Record<string, unknown> = {}) => ({
  id: OFFER_ID,
  unique_id: "9",
  name: "عرض عطلة الأسبوع",
  num_usage: 5,
  remaining_usage: 0,
  status: "active",
  type_offer: "percent",
  value_offer: "10",
  from: "2026-04-22",
  to: "2026-04-23",
  unit_id: UNIT_ID,
  unit: {
    id: UNIT_ID,
    title: "شقة مميزة",
    property_id: "7f6c0a62-1b0f-4e1a-8f63-2f4b8f0d7a17",
    property: { id: "7f6c0a62-1b0f-4e1a-8f63-2f4b8f0d7a17", name: "شقة سكنية كسوة ديلوكس" },
  },
  ...over,
});

/** A unit of `deal/units`, with its running deal. */
export const backendDealUnit = (over: Record<string, unknown> = {}) => ({
  id: UNIT_ID,
  unique_id: "21",
  title: "شقة مفروشة",
  is_complete: 1,
  price: {
    id: "8a6c0a62-1b0f-4e1a-8f63-2f4b8f0d7a18",
    price: "100",
    type: "day",
    unit_id: UNIT_ID,
  },
  latest_deal: {
    id: DEAL_ID,
    unique_id: "7",
    status: "active",
    price: "60",
    user_id: "0b6c0a62-1b0f-4e1a-8f63-2f4b8f0d7a10",
    unit_id: UNIT_ID,
    expire_at: "2026-12-02 12:00:00",
    deleted_at: null,
  },
  ...over,
});

/** A Laravel page body around rows. */
export const pageOf = (rows: unknown[], over: Record<string, unknown> = {}) => ({
  current_page: 1,
  data: rows,
  last_page: 1,
  per_page: 10,
  total: rows.length,
  ...over,
});
