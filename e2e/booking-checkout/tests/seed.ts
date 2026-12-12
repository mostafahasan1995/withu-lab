import { expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { addDays, api, API, businessToken, type Json, localToday, mobile, one, rows } from "./helpers";

/**
 * The data of the scenarios, written the way the apps write it where a route exists (OTP logins,
 * the lessor's terms and coupons are rows the coupon route would write, the unit photos) and
 * straight into the database for the rest (lookups and the unit rows).
 *
 * - `main`: an instant apartment of OWNER with a night price (weekend prices), an hour price, a
 *   running 15% offer, a 30% deposit, a required and an optional service, terms with a 500 SAR
 *   refundable insurance; coupons WINTER10 (10%, usable), OLD5 (expired) and USEDUP (no uses left).
 * - `request`: an apartment of OWNER2 that books on request, 20% deposit, no insurance.
 */

const PHOTOS = process.env.PHOTOS_DIR ?? path.resolve(__dirname, "../../../front/apps/web/public/mock");

export const MAIN_TITLE = "شقة سكنية كسوة ديلوكس";
export const REQUEST_TITLE = "شقة هادئة بطلب حجز";
export const SERVICES = { required: ["تقديم وجبات", 100], optional: ["تنظيف إضافي", 100] } as const;
export const NIGHT = 350;
export const HOUR_PRICE = 40;
export const WEEKEND = { thursday: 250, friday: 250, saturday: 250 } as const;
export const OFFER_PERCENT = 15;
export const DEPOSIT = 30;
export const REQUEST_DEPOSIT = 20;
export const INSURANCE = 500;
export const COUPON = "WINTER10";
export const COUPON_PERCENT = 10;
export const OLD_COUPON = "OLD5";
export const USED_COUPON = "USEDUP";
export const CONDITIONS = "<p>الحفاظ على أثاث الوحدة ونظافتها.</p><p>عدم إزعاج الجيران.</p>";
export const POLICY = "<p>يسترد المبلغ كاملا عند الإلغاء قبل 3 أيام من الوصول.</p>";

export type Seed = {
  owner: { token: string; id: string };
  owner2: { token: string; id: string };
  main: string;
  request: string;
  services: { required: string; optional: string };
};

const uuid = async () => String((await one("SELECT gen_random_uuid() AS id")).id);

async function insert(table: string, values: Json): Promise<string> {
  const id = await uuid();
  const keys = Object.keys(values);
  const columns = ["id", ...keys.map((k) => `"${k}"`), "updated_at"];
  const params = ["$1", ...keys.map((_, i) => `$${i + 2}`), "now()"];
  await rows(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${params.join(", ")})`, [
    id,
    ...keys.map((k) => values[k]),
  ]);
  return id;
}

/** The cover photo through the owner's unit route (multipart), as the apps upload it. */
async function upload(token: string, unitId: string, photo: string) {
  const form = new FormData();
  form.append(
    "main-image",
    new Blob([readFileSync(path.join(PHOTOS, photo))], { type: "image/webp" }),
    photo,
  );
  const res = await fetch(`${API}/api/v1/business/unit/updateImages/${unitId}`, {
    method: "PUT",
    headers: { authorization: `Bearer ${token}`, lang: "ar" },
    body: form,
  });
  expect(res.status, await res.clone().text()).toBe(200);
}

/** A unit of `ownerId` in a new property (location in Jeddah), accepted by the admin and active. */
async function unit(ownerId: string, values: Json, city: [string, string], lookups: Json) {
  const property = await insert("properties", { name: String(values.title), is_complete: true, user_id: ownerId });
  await insert("property_locations", {
    lat: "21.5433",
    lng: "39.1728",
    city: city[0],
    neighborhood: city[1],
    street: "شارع الكورنيش",
    property_id: property,
  });
  return insert("units", {
    property_id: property,
    status: "active",
    accept_by_admin: "accepted",
    is_complete: true,
    reservation_status: "available",
    num_unit: "1",
    num_person_guest: 6,
    ...lookups,
    ...values,
  });
}

export async function seed(): Promise<Seed> {
  const owner = await businessToken(mobile("1"));
  const owner2 = await businessToken(mobile("2"));
  await rows("UPDATE users SET username = $2 WHERE id = $1", [owner.id, "أحمد عبدالله"]);
  await rows("UPDATE users SET username = $2 WHERE id = $1", [owner2.id, "سارة الشهري"]);
  const today = localToday();
  const lookups = {
    unit_category_id: await insert("unit_categories", { name: "شقق", description: "e2e" }),
    unit_type_id: await insert("unit_types", { name: "شقة", description: "e2e" }),
  };

  // ---- the instant apartment
  const main = await unit(
    owner.id,
    { title: MAIN_TITLE, description: "شقة واسعة قريبة من البحر.", reservation_type: "auto", deposit: DEPOSIT },
    ["جدة", "حي الشاطئ"],
    lookups,
  );
  await insert("prices", { price: NIGHT, type: "day", hour_price: HOUR_PRICE, unit_id: main });
  for (const [day, price] of Object.entries(WEEKEND)) {
    await insert("price_last_weeks", { day, price, unit_id: main });
  }
  await insert("offers", {
    name: "عرض الشتاء",
    num_usage: 50,
    remaining_usage: 0,
    status: "active",
    type_offer: "percent",
    value_offer: OFFER_PERCENT,
    from: addDays(today, -1),
    to: addDays(today, 120),
    unit_id: main,
  });
  const services = {
    required: await insert("services", {
      name: SERVICES.required[0],
      price: SERVICES.required[1],
      required: true,
      user_id: owner.id,
    }),
    optional: await insert("services", {
      name: SERVICES.optional[0],
      price: SERVICES.optional[1],
      required: false,
      user_id: owner.id,
    }),
  };
  for (const id of Object.values(services)) await insert("unit_service_pivots", { service_id: id, unit_id: main });
  // Coupons as the coupon route stores them (remaining_usage counts the uses).
  const coupon = (code: string, from: string, to: string, used: number) =>
    insert("coupons", {
      name: code,
      code,
      num_usage: 5,
      remaining_usage: used,
      status: "active",
      type_coupon: "percent",
      value_coupon: COUPON_PERCENT,
      from,
      to,
      user_id: owner.id,
    });
  await coupon(COUPON, addDays(today, -1), addDays(today, 120), 0);
  await coupon(OLD_COUPON, addDays(today, -30), addDays(today, -2), 0);
  await coupon(USED_COUPON, addDays(today, -1), addDays(today, 120), 5);

  const terms = await api(owner.token, "POST", "business/terms", {
    insurance: true,
    insurance_value: INSURANCE,
    conditions: CONDITIONS,
    cancellation_policy: POLICY,
    number_cancellation_days: true,
    number_cancellation_days_value: 3,
  });
  expect(terms.status, JSON.stringify(terms.body)).toBeLessThan(300);
  await upload(owner.token, main, "stay-1.webp");

  // ---- the apartment on request
  const request = await unit(
    owner2.id,
    {
      title: REQUEST_TITLE,
      description: "شقة صغيرة قريبة من الخدمات.",
      reservation_type: "request",
      deposit: REQUEST_DEPOSIT,
    },
    ["الرياض", "حي العليا"],
    lookups,
  );
  await insert("prices", { price: 200, type: "day", unit_id: request });
  await upload(owner2.token, request, "stay-2.webp");

  return { owner, owner2, main, request, services };
}
