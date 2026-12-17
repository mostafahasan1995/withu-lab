import { expect } from "@playwright/test";
import { api, businessAccount, mobile, num, one, rows, type Account, type Json } from "./helpers";

/**
 * The owner of the reception booking v2 scenarios (design "إضافة حجز استقبال"): a residential
 * property in Riyadh with two daily apartments (one with a mandatory service and one with an
 * additional service) and an hourly one (another booking type: it cannot be picked with them), a
 * bank account linked to the chart of accounts (bank transfer and card payments), a contract
 * template, a coupon and a customer. The account comes from the normal OTP login; the bank, the
 * coupon and the customer through the owner's API; the lookups, units and services straight into
 * the database.
 */

export const PROPERTY = "عقار سكني";
export const UNIT_A = "شقة سكنية";
export const UNIT_B = "شقة سكنية كسوة ديلوكس";
export const UNIT_HOUR = "شقة مميزة";
export const NIGHT = 300;
export const MEALS = "تقديم وجبات";
export const MEALS_PRICE = 100;
export const CLEANING = "تنظيف";
export const CLEANING_PRICE = 50;
export const BANK = "بنك الراجحي";
export const ACCOUNT = "حساب الاستقبال";
export const CONTRACT = "عقد الإيجار القياسي";
export const COUPON = "RECEPTION10";
export const CUSTOMER = "سالم السالم";

export type Reception = {
  owner: Account;
  property: string;
  unitA: string;
  unitB: string;
  unitHour: string;
  meals: string;
  cleaning: string;
  bank: string;
  customer: string;
  methods: Record<"Cash" | "Bank" | "Network" | "DeferredPayment", string>;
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

/** `YYYY-MM-DD` of today + n days in the app time zone (UTC+3). */
const day = (n: number) =>
  new Date(Date.now() + 3 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);

export async function receptionOwner(suffix: string): Promise<Reception> {
  const owner = await businessAccount(mobile(suffix));
  await rows("UPDATE users SET username = $2 WHERE id = $1", [owner.id, "وائل الديري"]);
  // The chart of accounts is made after the sign-up (an event); the bank account links to it.
  await expect
    .poll(
      async () =>
        num((await one("SELECT count(*) AS n FROM account_trees WHERE user_id = $1", [owner.id])).n),
      { timeout: 30_000 },
    )
    .toBeGreaterThan(1);
  const trees = await rows(
    "SELECT id FROM account_trees WHERE user_id = $1 ORDER BY created_at, id LIMIT 2",
    [owner.id],
  );
  // The booking payment methods (the seed has other names).
  await rows(
    `INSERT INTO payment_methods (id, name, updated_at)
     SELECT gen_random_uuid(), v.name, now()
     FROM (VALUES ('Cash'), ('Bank'), ('Network'), ('DeferredPayment')) AS v(name)
     WHERE NOT EXISTS (SELECT 1 FROM payment_methods p WHERE p.name = v.name)`,
  );
  const methods = Object.fromEntries(
    (
      await rows(
        "SELECT DISTINCT ON (name) name, id FROM payment_methods WHERE name IN ('Cash', 'Bank', 'Network', 'DeferredPayment') ORDER BY name, created_at",
      )
    ).map((r) => [String(r.name), String(r.id)]),
  ) as Reception["methods"];

  const lookups = {
    unit_category_id: await insert("unit_categories", { name: "شقق", description: "e2e" }),
    unit_type_id: await insert("unit_types", { name: "شقة", description: "e2e" }),
  };
  const property = await insert("properties", {
    name: PROPERTY,
    is_complete: true,
    user_id: owner.id,
  });
  await insert("property_locations", {
    lat: "24.7136",
    lng: "46.6753",
    city: "الرياض",
    neighborhood: "العليا",
    street: "شارع العليا",
    building: "الطابق 3",
    zip_code: "12251",
    property_id: property,
  });
  const unit = async (title: string, rent: "day" | "hour", price: number, numUnit: string, extra: Json = {}) => {
    const id = await insert("units", {
      property_id: property,
      title,
      description: "وحدة لاختبار حجز الاستقبال.",
      status: "active",
      accept_by_admin: "accepted",
      is_complete: true,
      reservation_status: "available",
      reservation_type: "auto",
      num_unit: numUnit,
      num_person_guest: 2,
      access_time: "16:00",
      leaving_time: "12:00",
      ...lookups,
      ...extra,
    });
    await insert("prices", { price, type: rent, unit_id: id });
    return id;
  };
  // Unit A books on request: the WithU request of scenario 1 (its platform fee) waits for the owner.
  const unitA = await unit(UNIT_A, "day", NIGHT, "101", { reservation_type: "request", deposit: 30 });
  const unitB = await unit(UNIT_B, "day", NIGHT, "102");
  const unitHour = await unit(UNIT_HOUR, "hour", 90, "103");
  const service = async (name: string, price: number, required: boolean, unitId: string) => {
    const id = await insert("services", { name, price, required, user_id: owner.id });
    await insert("unit_service_pivots", { service_id: id, unit_id: unitId });
    return id;
  };
  const meals = await service(MEALS, MEALS_PRICE, true, unitA);
  const cleaning = await service(CLEANING, CLEANING_PRICE, false, unitB);

  const bank = await insert("bank_accounts", {
    bank_name: BANK,
    account_name: ACCOUNT,
    account_number: "1234567",
    iban_number: "SA0380000000608010167519",
    account_tree_bank: trees[0]?.id,
    account_tree_network: trees[1]?.id,
    user_id: owner.id,
  });
  await insert("contracts", {
    name: CONTRACT,
    description: "e2e",
    active: true,
    content: "<p>عقد جديد <strong>مخصص</strong> للاختبار</p><p>البند الثاني</p>",
    user_id: owner.id,
  });
  const coupon = await api(owner.token, "POST", "business/PriceInterfaceSection/addCoupon", {
    name: "قسيمة الاستقبال",
    code: COUPON,
    num_usage: 5,
    type_coupon: "fixed",
    value_coupon: 50,
    from: day(0),
    to: day(90),
  });
  expect(coupon.status, JSON.stringify(coupon.body)).toBeLessThan(300);
  const customer = await api(owner.token, "POST", "business/CustomerList/add", {
    username: CUSTOMER,
    identity_residence: "1098765432",
    identity_type: "identity",
    nationality: "سعودي",
    phone: mobile(`${suffix.slice(0, 1)}9`),
    city: "الرياض",
    country: "السعودية",
    type: "individual",
  });
  expect(customer.status, JSON.stringify(customer.body)).toBe(201);
  return {
    owner,
    property,
    unitA,
    unitB,
    unitHour,
    meals,
    cleaning,
    bank,
    customer: String((customer.body?.data as Json).user_ordinary_id),
    methods,
  };
}
