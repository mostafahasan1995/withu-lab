import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business bookings screens (designs 00-07) against the real backend and web app, in Arabic:
 * 1. empty list -> "add booking": 3 steps (units + period + a NEW customer, contract + services +
 *    discount + deposit + VAT + a refused coupon, desk payments cash + bank), saved; the booking
 *    is read back from the database (amounts, customer, contract, invoice payments) and the API;
 * 2. the list: cards, expanded card, search by number and by guest, newest/oldest order;
 * 3. the booking page (parties, rent table, money, terms, QR);
 * 4. cancel and delete from the row menu, each confirmed, checked in the database.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const PHONE = `05${String(Date.now()).slice(-8)}`;
const GUEST_PHONE = `05${String(Date.now() + 7).slice(-8)}`;
const GUEST = "سالم السالم";
const PROPERTY = "عقار سكني";
const UNIT_DAY = "شقة سكنية";
const UNIT_DELUXE = "شقة سكنية كسوة ديلوكس";
const UNIT_HOUR = "شقة مميزة";

let db: Client;
let token = "";
let ownerId = "";
const ids = {
  property: "",
  unitDay: "",
  unitDeluxe: "",
  unitHour: "",
  bank: "",
  cleaning: "",
  first: "",
  second: "",
};
const codes = { first: "", second: "" };

async function api(method: string, route: string, body?: unknown) {
  const res = await fetch(`${API}/api/v1/${route}`, {
    method,
    headers: {
      "content-type": "application/json",
      lang: "ar",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as { data?: unknown; message?: string } | null;
  return { status: res.status, body: json };
}

async function one<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  const { rows } = await db.query(sql, params);
  expect(rows, sql).toHaveLength(1);
  return rows[0] as T;
}
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

const today = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const plusDays = (n: number) => ymd(new Date(today().getTime() + n * 86_400_000));

let shot = 0;
async function snap(page: Page, name: string, fullPage = true) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage,
  });
}

const card = (page: Page, id: string) => page.locator(`li[data-booking="${id}"]`);
const cards = (page: Page) => page.locator("li[data-booking]");
const toggle = (page: Page, id: string) => page.locator(`label[for="${id}"]`);

async function login(page: Page, nextPath: string) {
  await page.goto(`/ar/login?next=${encodeURIComponent(nextPath)}`);
  await page.locator('input[name="actor"][value="business"]').check();
  await page.locator("#phone").fill(PHONE);
  await snap(page, "login", false);
  await page.getByRole("button", { name: "أرسل الرمز" }).click();
  await page.locator("#code").fill(OTP);
  await page.getByRole("button", { name: "تحقق ودخول" }).click();
  await page.waitForURL((url) => url.pathname === nextPath);

  // The same account through the API, for the checks.
  await api("POST", "business/login", { phone: PHONE, type_message: "sms" });
  const checked = await api("POST", "business/checkCode", { phone: PHONE, code: OTP });
  token = (checked.body?.data as { access_token: string }).access_token;
  expect(token).toBeTruthy();
  const payload = token.split(".")[1] ?? "";
  ownerId = String((JSON.parse(Buffer.from(payload, "base64url").toString()) as { sub: string }).sub);
}

/** The owner's property, units (2 daily, 1 hourly), services, bank, contract and terms. */
async function seedOwner() {
  // The chart of accounts is created after the sign-up (an event); the bank links need it.
  await expect
    .poll(async () => num((await one("SELECT count(*) AS n FROM account_trees WHERE user_id = $1", [ownerId])).n), {
      timeout: 30_000,
    })
    .toBeGreaterThan(1);
  const trees = (await db.query("SELECT id FROM account_trees WHERE user_id = $1 ORDER BY created_at, id LIMIT 2", [ownerId])).rows;
  await db.query(
    `UPDATE users SET username = 'وائل الديري', commercial_registration_no = '11111111', tax_number = '741',
       national_address_street = 'الورود', national_address_country = 'السعودية' WHERE id = $1`,
    [ownerId],
  );
  // Booking payment methods use the old names (the seed creates other ones).
  await db.query(
    `INSERT INTO payment_methods (id, name, updated_at)
     SELECT gen_random_uuid(), v.name, now() FROM (VALUES ('Cash'), ('Bank'), ('Network'), ('DeferredPayment')) AS v(name)
     WHERE NOT EXISTS (SELECT 1 FROM payment_methods p WHERE p.name = v.name)`,
  );
  ids.property = (
    await one<{ id: string }>(
      `INSERT INTO properties (id, name, is_complete, user_id, updated_at) VALUES (gen_random_uuid(), $1, true, $2, now()) RETURNING id`,
      [PROPERTY, ownerId],
    )
  ).id;
  await db.query(
    `INSERT INTO property_locations (id, lat, lng, city, street, building, neighborhood, zip_code, property_id, updated_at)
     VALUES (gen_random_uuid(), '24.7136', '46.6753', 'الرياض', 'شارع العليا', 'الطابق 3', 'العليا', '12251', $1, now())`,
    [ids.property],
  );
  const unit = async (title: string, rent: "day" | "hour", price: number, guests: number, numUnit: string) => {
    const id = (
      await one<{ id: string }>(
        `INSERT INTO units (id, property_id, title, status, reservation_type, is_complete, num_person_guest, num_unit,
           reservation_status, updated_at)
         VALUES (gen_random_uuid(), $1, $2, 'active', 'auto', true, $3, $4, 'available', now()) RETURNING id`,
        [ids.property, title, guests, numUnit],
      )
    ).id;
    await db.query(`INSERT INTO prices (id, price, type, unit_id, updated_at) VALUES (gen_random_uuid(), $1, $2, $3, now())`, [
      price,
      rent,
      id,
    ]);
    return id;
  };
  ids.unitDay = await unit(UNIT_DAY, "day", 300, 4, "9");
  ids.unitDeluxe = await unit(UNIT_DELUXE, "day", 400, 2, "10");
  ids.unitHour = await unit(UNIT_HOUR, "hour", 90, 2, "11");
  const service = async (name: string, price: number, required: boolean): Promise<string> => {
    const id = (
      await one<{ id: string }>(
        `INSERT INTO services (id, name, price, required, user_id, updated_at) VALUES (gen_random_uuid(), $1, $2, $3, $4, now()) RETURNING id`,
        [name, price, required, ownerId],
      )
    ).id;
    await db.query(`INSERT INTO unit_service_pivots (id, service_id, unit_id, updated_at) VALUES (gen_random_uuid(), $1, $2, now())`, [
      id,
      ids.unitDay,
    ]);
    return id;
  };
  await service("تقديم وجبات", 100, true);
  ids.cleaning = await service("تنظيف", 50, false);
  await db.query(
    `INSERT INTO all_feature_unit_pivots (id, all_feature_id, unit_id, updated_at)
     SELECT gen_random_uuid(), id, $1, now() FROM all_features ORDER BY name LIMIT 2`,
    [ids.unitDay],
  );
  ids.bank = (
    await one<{ id: string }>(
      `INSERT INTO bank_accounts (id, bank_name, account_name, account_number, iban_number, account_tree_bank,
         account_tree_network, user_id, updated_at)
       VALUES (gen_random_uuid(), 'Al Rajhi', 'بنك الراجحي', '1234567', 'SA0380000000608010167519', $1, $2, $3, now()) RETURNING id`,
      [trees[0]?.id, trees[1]?.id, ownerId],
    )
  ).id;
  await db.query(
    `INSERT INTO contracts (id, name, description, active, content, user_id, updated_at)
     VALUES (gen_random_uuid(), 'عقد الإيجار القياسي', 'e2e', true, '<p>عقد جديد مخصص للاختبار</p><p>البند الثاني</p>', $1, now())`,
    [ownerId],
  );
  await db.query(
    `INSERT INTO terms_conditions_users (id, conditions, cancellation_policy, user_id, updated_at)
     VALUES (gen_random_uuid(), '<p>الحفاظ على أثاث العقار.</p>', '<p><strong>سياسة الإلغاء</strong> للعقارات المؤجرة</p>', $1, now())`,
    [ownerId],
  );
}

/**
 * The backend allows 60 requests a minute per account (ThrottlerModule); the browser and these
 * checks share the owner's account and run much faster than a person, so a test that follows a
 * busy one starts in a fresh minute.
 */
async function freshMinute(page: Page) {
  await page.waitForTimeout(61_000);
}

async function waitQuote(page: Page) {
  await expect(page.locator('aside[data-summary-state="ok"]')).toBeVisible();
}

async function confirmIn(page: Page, kind: "cancel" | "delete") {
  const dialog = page.locator(`dialog[data-confirm="${kind}"]`);
  await expect(dialog).toBeVisible();
  return dialog;
}

async function openMenu(page: Page, id: string): Promise<Locator> {
  await card(page, id).locator('button[aria-haspopup="menu"]').click();
  const menu = card(page, id).getByRole("menu");
  await expect(menu).toBeVisible();
  return menu;
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
  await db.connect();
});

test.afterAll(async () => {
  await db?.end();
});

test("adds a reception booking in 3 steps with a new customer and saves every field", async ({ page }) => {
  await login(page, "/ar/business/bookings");
  await expect(page.getByRole("heading", { level: 1, name: "الحجوزات" })).toBeVisible();
  await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد حجوزات بعد.");
  await snap(page, "bookings-empty");
  await seedOwner();

  await page.locator('[data-add-booking="true"]').click();
  await page.waitForURL("**/ar/business/bookings/new");
  await expect(page.getByRole("heading", { level: 1, name: "إضافة حجز" })).toBeVisible();
  await expect(page.locator('[data-step-tab="booking"]')).toHaveAttribute("aria-current", "step");

  // Continue without anything: the step says what is missing.
  await page.locator("[data-next]").click();
  await expect(page.locator('[data-field-error="required"]').first()).toBeVisible();

  // Step 1: booking type and source, property, units, period, customer, companions.
  await expect(page.locator("#booking-rent-type")).toHaveValue("day");
  await expect(page.locator("#booking-source")).toHaveValue("reception");
  await page.locator("#booking-property-id").selectOption({ label: PROPERTY });
  await expect(page.locator(`[data-unit="${ids.unitHour}"] input`)).toBeDisabled();
  await page.locator(`[data-unit="${ids.unitDay}"]`).click();
  await expect(page.locator(`[data-unit="${ids.unitDay}"] input`)).toBeChecked();
  await page.locator("#booking-from").fill(plusDays(10));
  await page.locator("#booking-to").fill(plusDays(13));
  await expect(page.locator("#booking-count")).toHaveValue("3");

  // A new customer from the dialog, picked at once.
  await page.locator('[data-add-customer="true"]').click();
  const dialog = page.locator('dialog[data-dialog="new-customer"]');
  await expect(dialog).toBeVisible();
  await page.locator("#new-customer-username").fill(GUEST);
  await page.locator("#new-customer-phone").fill(GUEST_PHONE);
  await page.locator("#new-customer-identityType").selectOption("identity");
  await page.locator("#new-customer-identity").fill(`1${String(Date.now()).slice(-9)}`);
  await page.locator("#new-customer-nationality").fill("سعودي");
  await page.locator("#new-customer-city").fill("الرياض");
  await page.locator("#new-customer-country").fill("السعودية");
  await snap(page, "add-customer-dialog", false);
  await page.locator('[data-save-customer="true"]').click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("[data-customer]")).toContainText(GUEST);

  await page.getByRole("button", { name: "زيادة المرافقون" }).click();
  await page.getByRole("button", { name: "زيادة المرافقون" }).click();
  await page.getByRole("button", { name: "زيادة الأطفال المرافقون" }).click();
  await expect(page.locator("#booking-escorts")).toHaveText("02");
  await expect(page.locator("[data-guest-limit]")).toContainText("4");
  await waitQuote(page);
  await expect(page.locator('[data-summary="guest"]')).toContainText(GUEST);
  await snap(page, "add-step1-booking-customer");
  await page.locator("[data-next]").click();

  // Step 2: contract template, prices, services, discount, deposit, VAT, coupon.
  await expect(page.locator('[data-step-tab="pricing"]')).toHaveAttribute("aria-current", "step");
  await page.locator("#booking-contract-id").selectOption({ label: "عقد الإيجار القياسي" });
  await expect(page.locator("#booking-contract-text")).toHaveValue("عقد جديد مخصص للاختبار\nالبند الثاني");
  await expect(page.locator(`[data-unit-price="${ids.unitDay}"]`)).toContainText("300");
  await expect(page.getByText("إجباري مع الحجز")).toBeVisible();
  await page.locator(`input[data-service="${ids.cleaning}"]`).check();
  await toggle(page, "booking-discount").click();
  await page.locator("#booking-discount-type").selectOption("percent");
  await page.locator("#booking-discount-value").fill("10");
  await toggle(page, "booking-insurance").click();
  await page.locator("#booking-insurance-value").fill("100");
  await toggle(page, "booking-tax").click();
  await toggle(page, "booking-coupon").click();
  await page.locator("#booking-coupon-code").fill("NOPE-E2E");
  await page.locator('[data-apply-coupon="true"]').click();
  await expect(page.locator('[data-coupon-error="true"]')).toBeVisible();
  await snap(page, "add-step2-coupon-refused");
  await toggle(page, "booking-coupon").click();
  await waitQuote(page);
  await expect(page.locator('[data-summary="tax"]')).toContainText("15%");
  await expect(page.locator('[data-summary="insurance"]')).toContainText("100");
  const finalText = await page.locator('[data-summary="final"] dd').innerText();
  const final = Number(/\d[\d,]*(\.\d+)?/.exec(finalText)?.[0]?.replace(/,/g, "") ?? NaN);
  expect(final).toBeGreaterThan(0);
  await snap(page, "add-step2-contract-pricing");
  await page.locator("[data-next]").click();

  // Step 3: cash 100 + bank transfer 50 with the bank.
  await expect(page.locator('[data-step-tab="payment"]')).toHaveAttribute("aria-current", "step");
  await page.locator('input[data-method="Cash"]').check();
  await page.locator('input[data-method="Bank"]').check();
  await page.locator('[data-payment-line="Cash"] input[inputmode="decimal"]').fill("100");
  await page.locator('[data-payment-line="Bank"] select').selectOption({ label: "بنك الراجحي" });
  await page.locator('[data-payment-line="Bank"] input[inputmode="decimal"]').fill("50");
  await expect(page.locator('[data-summary="paid"]')).toContainText("150");
  await snap(page, "add-step3-payment");
  await page.locator('[data-save-booking="true"]').click();

  // Back on the list, the new booking expanded.
  await page.waitForURL(/\/ar\/business\/bookings\?booking=/);
  ids.first = new URL(page.url()).searchParams.get("booking") ?? "";
  expect(ids.first).toMatch(/^[0-9a-f-]{36}$/);
  const body = page.locator(`[data-expanded-body="${ids.first}"]`);
  await expect(body).toBeVisible();
  await expect(body).toContainText(GUEST);
  await expect(body.locator('[data-field="method"]')).toContainText("نقدي");
  await expect(body.locator('[data-field="method"]')).toContainText("تحويل بنكي");
  await expect(body.locator('[data-field="received"]')).toContainText("150");
  await expect(card(page, ids.first).locator('[data-status="accept"]')).toContainText("مقبول");
  await snap(page, "bookings-list-expanded");

  // Database: the booking, its customer, contract, prices and the invoice's desk payments.
  const saved = await one(
    `SELECT r.*, t.username AS customer FROM reservations r
     JOIN business_tenants t ON t.user_ordinary_id = r.user_ordinary_id AND t.user_id = r.user_id
     WHERE r.id = $1`,
    [ids.first],
  );
  codes.first = String(saved.unique_id);
  expect(saved).toMatchObject({
    status: "accept",
    reservation_source: "reception",
    rent_type: "day",
    rent_discount_type: "percent",
    escorts: 2,
    escorts_child: 1,
    customer: GUEST,
    property_id: ids.property,
    user_id: ownerId,
  });
  expect(num(saved.rent_discount)).toBe(10);
  expect(num(saved.insurance)).toBe(100);
  expect(num(saved.received_amount)).toBe(150);
  expect(num(saved.final_price)).toBeCloseTo(final, 2);
  expect(num(saved.state_tax)).toBe(15);
  expect(String(saved.contract)).toContain("عقد جديد مخصص للاختبار");
  const details = saved.price_calculation_details as { details_unit_prices: { services: { name: string }[] }[] };
  expect(details.details_unit_prices[0]?.services.map((s) => s.name).sort()).toEqual(["تقديم وجبات", "تنظيف"]);
  expect(num((await one("SELECT count(*) AS n FROM reserved_units WHERE reservation_id = $1 AND unit_id = $2", [ids.first, ids.unitDay])).n)).toBe(1);
  const invoice = await one<{ payment_methods: { name: string; amount: number; bank_id?: string }[] }>(
    "SELECT payment_methods FROM electronic_invoices WHERE id = $1",
    [saved.invoice_id],
  );
  expect(invoice.payment_methods.map((l) => [l.name, l.amount, l.bank_id ?? null])).toEqual([
    ["Cash", 100, null],
    ["Bank", 50, ids.bank],
  ]);
  // The API shows the same.
  const shown = await api("GET", `business/reservation/${ids.first}`);
  expect(shown.status).toBe(200);
  expect((shown.body?.data as { payment_lines: unknown[] }).payment_lines).toEqual([
    { name: "Cash", amount: "100", bank_id: null },
    { name: "Bank", amount: "50", bank_id: ids.bank },
  ]);
});

test("lists bookings as cards: search by number and guest, order, expand", async ({ page }) => {
  await freshMinute(page);
  await login(page, "/ar/business/bookings");
  // A second booking (API, later dates) for the search, the order, cancel and delete.
  const customer = await one<{ user_ordinary_id: string }>(
    "SELECT user_ordinary_id FROM business_tenants WHERE user_id = $1 AND username = $2",
    [ownerId, GUEST],
  );
  const quote = await api("POST", "business/reservation/CalculateTheReservationPrice", {
    reservation_source: "reception",
    status: "day",
    unit_ids: [ids.unitDeluxe],
    from: plusDays(20),
    to: plusDays(22),
  });
  expect(quote.status, JSON.stringify(quote.body)).toBe(200);
  const added = await api("POST", "business/reservation/add", {
    reservationPrice_id: (quote.body?.data as { reservation_price_id: string }).reservation_price_id,
    user_ordinary_id: customer.user_ordinary_id,
    escorts: 1,
    escorts_child: 0,
    payment_method: [],
  });
  expect(added.status, JSON.stringify(added.body)).toBe(201);
  ids.second = (added.body?.data as { id: string }).id;
  codes.second = (added.body?.data as { unique_id: string }).unique_id;

  await page.reload();
  await expect(cards(page)).toHaveCount(2);
  // Newest first.
  await expect(cards(page).first()).toHaveAttribute("data-booking", ids.second);
  await expect(card(page, ids.second)).toContainText(`#${codes.second}`);
  await expect(card(page, ids.second)).toContainText(UNIT_DELUXE);
  await expect(card(page, ids.second)).toContainText(GUEST);
  await snap(page, "bookings-list");

  // Search by booking number (with #), then by the guest's name.
  await page.locator('input[name="q"]').fill(`#${codes.first}`);
  await page.locator('input[name="q"]').press("Enter");
  await page.waitForURL(/q=/);
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toHaveAttribute("data-booking", ids.first);
  await snap(page, "bookings-search-number");
  await page.locator('input[name="q"]').fill("سالم");
  await page.locator('input[name="q"]').press("Enter");
  await expect(cards(page)).toHaveCount(2);
  await page.locator('input[name="q"]').fill("لا أحد بهذا الاسم");
  await page.locator('input[name="q"]').press("Enter");
  await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد حجوزات مطابقة.");
  await page.goto("/ar/business/bookings");

  // Oldest first.
  await page.locator("select[data-sort]").selectOption("oldest");
  await page.waitForURL(/sort=oldest/);
  await expect(cards(page).first()).toHaveAttribute("data-booking", ids.first);
  await snap(page, "bookings-sort-oldest");

  // Expand and collapse a card.
  await card(page, ids.second).locator("a[aria-expanded]").click();
  await expect(page.locator(`[data-expanded-body="${ids.second}"]`)).toBeVisible();
  await expect(page.locator(`[data-expanded-body="${ids.second}"]`)).toContainText("معلومات موقع العقار");
  await expect(page.locator(`[data-expanded-body="${ids.second}"] [data-map]`)).toBeVisible();
  await snap(page, "bookings-expanded-second");
  await card(page, ids.second).locator('a[aria-expanded="true"]').click();
  await expect(page.locator(`[data-expanded-body="${ids.second}"]`)).toHaveCount(0);
});

test("opens the booking page from the row menu and edits its dates and note", async ({ page }) => {
  await freshMinute(page);
  await login(page, "/ar/business/bookings");
  const menu = await openMenu(page, ids.first);
  // Not cancelled: no delete item.
  await expect(menu.getByRole("menuitem", { name: "حذف" })).toHaveCount(0);
  await snap(page, "bookings-row-menu", false);
  await menu.getByRole("menuitem", { name: "تفاصيل" }).click();
  await page.waitForURL(`**/ar/business/bookings/${ids.first}`);
  const article = page.locator(`[data-booking-page="${ids.first}"]`);
  await expect(article).toBeVisible();
  for (const text of [`#${codes.first}`, "وائل الديري", "11111111", "741", GUEST, "سعودي", PROPERTY, UNIT_DAY, "تقديم وجبات", "تنظيف", "سياسة الإلغاء للعقارات المؤجرة", "الحفاظ على أثاث العقار.", "عقد جديد مخصص للاختبار"]) {
    await expect(article).toContainText(text);
  }
  // The terms are HTML: shown formatted (bold kept), never as tags.
  await expect(article).not.toContainText("<p>");
  await expect(article.locator('[data-rich-html="cancel-policy"] strong')).toHaveText("سياسة الإلغاء");
  await expect(article.locator('[data-rich-html="conditions"] p')).toHaveText("الحفاظ على أثاث العقار.");
  await expect(article.locator('[data-field="check-in"]')).toHaveText(plusDays(10));
  await expect(article.locator('[data-field="check-out"]')).toHaveText(plusDays(13));
  // Nights grouped by weekend day / other days, then the two services.
  expect(await article.locator("[data-rent-table] tbody tr").count()).toBeGreaterThanOrEqual(3);
  await expect(article.locator('svg[role="img"][aria-label*="QR"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "طباعة" })).toBeVisible();
  await snap(page, "booking-page");

  // Edit: one more night and a note.
  const before = await one(
    "SELECT final_price, received_amount, invoice_id FROM reservations WHERE id = $1",
    [ids.first],
  );
  await page.locator('[data-edit-booking="true"]').click();
  const dialog = page.locator('dialog[data-dialog="edit-booking"]');
  await expect(dialog).toBeVisible();
  await expect(page.locator("#edit-from")).toHaveValue(plusDays(10));
  await expect(page.locator("#edit-to")).toHaveValue(plusDays(13));
  await expect(dialog.locator('[data-dates-note="reprice"]')).toBeVisible();
  // A check-out before the check-in is refused in the dialog; the error goes once it is valid.
  await page.locator("#edit-to").fill(plusDays(9));
  await page.locator('[data-save-edit="true"]').click();
  await expect(dialog.locator('[data-field-error="order"]')).toBeVisible();
  await page.locator("#edit-to").fill(plusDays(14));
  await expect(dialog.locator("[data-field-error]")).toHaveCount(0);
  await page.locator("#edit-note").fill("وصول متأخر بعد العاشرة");
  await snap(page, "edit-booking-dialog", false);
  await page.locator('[data-save-edit="true"]').click();
  await expect(dialog).toBeHidden();
  await expect(article.locator('[data-field="check-out"]')).toHaveText(plusDays(14));
  await expect(article).toContainText("وصول متأخر بعد العاشرة");
  await snap(page, "booking-page-edited");

  // Database: 4 nights, a higher price, the same received amount, the invoice and its one entry follow.
  const after = await one("SELECT * FROM reservations WHERE id = $1", [ids.first]);
  expect(after.num_days).toBe(4);
  expect(num(after.final_price)).toBeGreaterThan(num(before.final_price) ?? 0);
  expect(num(after.received_amount)).toBe(150);
  expect(num(after.remaining_amount)).toBeCloseTo((num(after.final_price) ?? 0) - 150, 2);
  expect(after.invoice_id).toBe(before.invoice_id);
  const reserved = await one<{ n: string; last: Date }>(
    "SELECT count(*) AS n, max(\"to\") AS last FROM reserved_units WHERE reservation_id = $1",
    [ids.first],
  );
  expect(num(reserved.n)).toBe(1);
  const invoice = await one(
    "SELECT * FROM electronic_invoices WHERE id = $1",
    [after.invoice_id],
  );
  expect(num(invoice.partial_payment)).toBe(150);
  expect(num(invoice.total_including_VAT)).toBeCloseTo(
    (num(after.total_price) ?? 0) - (num(after.lessor_commission_amount) ?? 0) + (num(after.state_tax_amount_from_lessor) ?? 0),
    2,
  );
  expect(num(invoice.remaining_balance)).toBeCloseTo((num(invoice.total_including_VAT) ?? 0) - 150, 2);
  const entries = (
    await db.query(
      "SELECT id, amount FROM journals WHERE source_type LIKE '%ElectronicInvoices' AND source_id = $1 AND deleted_at IS NULL",
      [after.invoice_id],
    )
  ).rows;
  expect(entries).toHaveLength(1);
  expect(num(entries[0].amount)).toBeCloseTo(num(invoice.total_including_VAT) ?? 0, 2);
  const sides = await one<{ d: string; c: string }>(
    "SELECT sum(debit) AS d, sum(credit) AS c FROM account_tree_journal WHERE journal_id = $1",
    [entries[0].id],
  );
  expect(num(sides.d)).toBeCloseTo(num(sides.c) ?? 0, 2);
  expect(num(sides.d)).toBeCloseTo(num(invoice.total_including_VAT) ?? 0, 2);
  expect((await db.query("SELECT note FROM reservation_notes WHERE reservation_id = $1", [ids.first])).rows.map((r) => r.note)).toEqual([
    "وصول متأخر بعد العاشرة",
  ]);
});

test("cancels with a refund, and deletes only a cancelled booking", async ({ page }) => {
  await freshMinute(page);
  await login(page, "/ar/business/bookings");
  // A booking that is not cancelled cannot be deleted (no menu item, and the API refuses).
  let menu = await openMenu(page, ids.second);
  await expect(menu.getByRole("menuitem", { name: "حذف" })).toHaveCount(0);
  const refused = await api("DELETE", `business/reservation/${ids.second}`);
  expect(refused.status).toBe(400);
  expect(String(refused.body?.message)).toContain("Only a cancelled reservation can be deleted");
  await page.keyboard.press("Escape");

  // Cancel the paid booking: the dialog asks what is paid back (all of it by default).
  menu = await openMenu(page, ids.first);
  await menu.getByRole("menuitem", { name: "الغاء" }).click();
  let dialog = await confirmIn(page, "cancel");
  await expect(dialog).toContainText("هل انت متأكد من الإلغاء ؟");
  await expect(dialog.locator('[data-refund="true"]')).toBeVisible();
  await expect(page.locator("#refund-amount")).toHaveValue("150");
  await dialog.getByRole("button", { name: "إلغاء", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect((await one("SELECT status FROM reservations WHERE id = $1", [ids.first])).status).toBe("accept");

  menu = await openMenu(page, ids.first);
  await menu.getByRole("menuitem", { name: "الغاء" }).click();
  dialog = await confirmIn(page, "cancel");
  // More than received is refused in the dialog.
  await page.locator("#refund-amount").fill("999");
  await expect(page.locator("#refund-method option").first()).toBeAttached();
  await page.locator("#refund-method").selectOption({ label: "نقدي" });
  await dialog.locator('[data-confirm-button="cancel"]').click();
  await expect(dialog.getByRole("alert")).toContainText("150");
  await page.locator("#refund-amount").fill("100");
  // A valid amount clears the error at once.
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await snap(page, "confirm-cancel-refund", false);
  await dialog.locator('[data-confirm-button="cancel"]').click();
  await expect(dialog).toBeHidden();
  await expect(card(page, ids.first).locator('[data-status="cancel"]')).toContainText("ملغي");
  await snap(page, "bookings-cancelled");

  // Database: cancelled, units freed, a credit note of 100 paid back in cash, posted once.
  const cancelled = await one("SELECT status, invoice_id FROM reservations WHERE id = $1", [ids.first]);
  expect(cancelled.status).toBe("cancel");
  expect(num((await one("SELECT count(*) AS n FROM reserved_units WHERE reservation_id = $1", [ids.first])).n)).toBe(0);
  const cash = await one<{ id: string }>("SELECT id FROM payment_methods WHERE name = 'Cash'");
  const note = await one<{ id: string; total_including_VAT: string; payment_methods: { id: string; amount: number }[] }>(
    `SELECT id, "total_including_VAT", payment_methods FROM creditor_e_invoices WHERE electronic_invoice_id = $1`,
    [cancelled.invoice_id],
  );
  expect(num(note.total_including_VAT)).toBe(100);
  expect(note.payment_methods.map((l) => [l.id, Number(l.amount)])).toEqual([[cash.id, 100]]);
  expect((await one("SELECT have_returned FROM electronic_invoices WHERE id = $1", [cancelled.invoice_id])).have_returned).toBe(true);
  const posted = (
    await db.query(
      "SELECT amount FROM journals WHERE source_type LIKE '%CreditorEInvoice' AND source_id = $1 AND deleted_at IS NULL",
      [note.id],
    )
  ).rows;
  expect(posted.map((r) => num(r.amount))).toEqual([100]);
  // A cancelled booking has no cancel item any more, and can now be deleted.
  menu = await openMenu(page, ids.first);
  await expect(menu.getByRole("menuitem", { name: "الغاء" })).toHaveCount(0);
  await menu.getByRole("menuitem", { name: "حذف" }).click();
  dialog = await confirmIn(page, "delete");
  await expect(dialog).toContainText("هل أنت متأكد من الحذف؟");
  await snap(page, "confirm-delete", false);
  await dialog.locator('[data-confirm-button="delete"]').click();
  await expect(dialog).toBeHidden();
  await expect(card(page, ids.first)).toHaveCount(0);
  await expect(cards(page)).toHaveCount(1);
  expect((await one("SELECT deleted_at FROM reservations WHERE id = $1", [ids.first])).deleted_at).not.toBeNull();
  expect((await api("GET", `business/reservation/${ids.first}`)).status).toBe(404);
  await snap(page, "bookings-after-delete");

  // The same list in English.
  await page.goto("/en/business/bookings");
  await expect(page.getByRole("heading", { level: 1, name: "Bookings" })).toBeVisible();
  await expect(card(page, ids.second).locator('[data-status="accept"]')).toContainText("Accepted");
  await snap(page, "bookings-list-en");
});
