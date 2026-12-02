import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business "price list" and "edit prices" screens (designs business-prices 00-03) against
 * the real backend and web app, in Arabic:
 * 1. the list: one card per property (units count, displayed / not displayed from the units'
 *    status, menu), newest / oldest first, search by property name, a card expanded to its
 *    units' day price, 7-day promotion and deposit;
 * 2. edit prices of a unit: day + hour price, all five promotions, one weekend price, deposit and
 *    booking limits, saved and read back from the database and the API; then per-day weekend
 *    prices, a promotion and the hour price turned off; then the checks ("undo the changes",
 *    longest booking above the shortest) and everything optional turned off (0 / 0 limits);
 * 3. the list shows the new prices; an unknown unit is a 404.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");
const LIST = "/ar/business/pricing/prices";

const PHONE = `05${String(Date.now()).slice(-8)}`;
const FEATURED = "شقق مميزة";
const VILLA = "فيلا الياسمين";
const REST = "استراحة النخيل";
const DELUXE = "شقة سكنية كسوة ديلوكس";

/** The promotions of the design (`long_prices`), in its order. */
const PROMOS = [
  { key: "E2E_PRICES_180", name: "خصم 180 يوم", days: 180 },
  { key: "NEW_PROPERTY_PROMOTION", name: "العرض الترويجي للمسكن الجديد", days: 0 },
  { key: "E2E_PRICES_7", name: "سعر لكل 7أيام", days: 7 },
  { key: "E2E_PRICES_14", name: "سعر لكل 14أيام", days: 14 },
  { key: "E2E_PRICES_30", name: "خصم شهري", days: 30 },
] as const;

let db: Client;
let token = "";
let ownerId = "";
const ids = { featured: "", villa: "", rest: "", deluxe: "", second: "", villaUnit: "", hourUnit: "" };
const promo: Record<string, string> = {};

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

let shot = 0;
async function snap(page: Page, name: string, fullPage = true) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage,
  });
}

async function login(page: Page, nextPath: string) {
  await page.goto(`/ar/login?next=${encodeURIComponent(nextPath)}`);
  await page.locator('input[name="actor"][value="business"]').check();
  await page.locator("#phone").fill(PHONE);
  await page.getByRole("button", { name: "أرسل الرمز" }).click();
  await page.locator("#code").fill(OTP);
  await page.getByRole("button", { name: "تحقق ودخول" }).click();
  await page.waitForURL((url) => url.pathname === nextPath);
  if (token) return;
  // The same account through the API, for the checks.
  await api("POST", "business/login", { phone: PHONE, type_message: "sms" });
  const checked = await api("POST", "business/checkCode", { phone: PHONE, code: OTP });
  token = (checked.body?.data as { access_token: string }).access_token;
  expect(token).toBeTruthy();
  const payload = token.split(".")[1] ?? "";
  ownerId = String((JSON.parse(Buffer.from(payload, "base64url").toString()) as { sub: string }).sub);
}

/** The promotions, and the owner's three properties (oldest first) with their units. */
async function seedOwner() {
  for (const p of PROMOS) {
    await db.query(
      `INSERT INTO long_prices (id, key, name, description, long_price, num_day, type, updated_at)
       VALUES (gen_random_uuid(), $1, $2, '', 0, $3, 'day', now()) ON CONFLICT (key) DO NOTHING`,
      [p.key, p.name, p.days],
    );
    promo[p.key] = (await one<{ id: string }>("SELECT id FROM long_prices WHERE key = $1", [p.key])).id;
  }
  const property = async (name: string, minutesAgo: number) =>
    (
      await one<{ id: string }>(
        `INSERT INTO properties (id, name, is_complete, user_id, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, true, $2, now() - make_interval(mins => $3), now()) RETURNING id`,
        [name, ownerId, minutesAgo],
      )
    ).id;
  ids.rest = await property(REST, 30);
  ids.featured = await property(FEATURED, 20);
  ids.villa = await property(VILLA, 10);
  const unit = async (
    propertyId: string,
    title: string,
    status: string,
    rent: "day" | "hour",
    price: number,
    deposit: number,
    minutesAgo: number,
  ) => {
    const id = (
      await one<{ id: string }>(
        `INSERT INTO units (id, property_id, title, status, reservation_type, is_complete, deposit, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, 'auto', true, $4, now() - make_interval(mins => $5), now()) RETURNING id`,
        [propertyId, title, status, deposit, minutesAgo],
      )
    ).id;
    await db.query(`INSERT INTO prices (id, price, type, unit_id, updated_at) VALUES (gen_random_uuid(), $1, $2, $3, now())`, [
      price,
      rent,
      id,
    ]);
    return id;
  };
  ids.deluxe = await unit(ids.featured, DELUXE, "wait", "day", 300, 10, 20);
  ids.second = await unit(ids.featured, "شقة سكنية", "wait", "day", 300, 10, 19);
  ids.villaUnit = await unit(ids.villa, "الجناح الملكي", "active", "day", 900, 0, 10);
  ids.hourUnit = await unit(ids.rest, "قاعة المناسبات", "inactive", "hour", 150, 0, 30);
  await db.query(
    `INSERT INTO long_price_unit_pivots (id, long_price_id, unit_id, price, updated_at) VALUES (gen_random_uuid(), $1, $2, 12, now())`,
    [promo.E2E_PRICES_7, ids.villaUnit],
  );
}

/**
 * The backend allows 60 requests a minute per account (ThrottlerModule); the browser and these
 * checks share the owner's account, so a test that follows a busy one starts in a fresh minute.
 */
async function freshMinute(page: Page) {
  await page.waitForTimeout(61_000);
}

/** The expand button of a property card (the menu button has aria-expanded too). */
const EXPAND = "button[aria-expanded]:not([aria-haspopup])";
const cards = (page: Page) => page.locator("li[data-price-property]");
const card = (page: Page, id: string) => page.locator(`li[data-price-property="${id}"]`);
const unitCard = (page: Page, id: string) => page.locator(`li[data-price-unit="${id}"]`);
const toggle = (page: Page, id: string) => page.locator(`#${id}-switch`);
const promoInput = (page: Page, key: string) => page.locator(`[id="promo-${promo[key]}"]`);
const promoSwitch = (page: Page, key: string) => page.locator(`[id="promo-${promo[key]}-switch"]`);

async function on(control: Locator, wanted: boolean) {
  if ((await control.getAttribute("aria-checked")) !== String(wanted)) await control.click();
  await expect(control).toHaveAttribute("aria-checked", String(wanted));
}

async function save(page: Page) {
  await page.locator('[data-save-prices="true"]').click();
  await expect(page.locator('[data-saved="prices"]')).toBeVisible();
}

async function unitRow(unitId: string) {
  return one<{
    deposit: string;
    less_time_reservation: number;
    more_time_reservation: number;
    price: string;
    type: string;
    hour_price: string | null;
  }>(
    `SELECT u.deposit, u.less_time_reservation, u.more_time_reservation, p.price, p.type, p.hour_price
     FROM units u JOIN prices p ON p.unit_id = u.id WHERE u.id = $1`,
    [unitId],
  );
}
async function promosOf(unitId: string) {
  const { rows } = await db.query(
    `SELECT l.key, p.price FROM long_price_unit_pivots p JOIN long_prices l ON l.id = p.long_price_id
     WHERE p.unit_id = $1 ORDER BY l.key`,
    [unitId],
  );
  return Object.fromEntries(rows.map((r: { key: string; price: string }) => [r.key, Number(r.price)]));
}
async function weekendOf(unitId: string) {
  const { rows } = await db.query(
    "SELECT day, price FROM price_last_weeks WHERE unit_id = $1 ORDER BY day",
    [unitId],
  );
  return Object.fromEntries(rows.map((r: { day: string; price: string }) => [r.day, Number(r.price)]));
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

test("lists the properties with their unit prices: order, search, expand, menu", async ({ page }) => {
  await login(page, LIST);
  await expect(page.getByRole("heading", { level: 1, name: "قائمة الأسعار" })).toBeVisible();
  await expect(page.locator('[data-prices-empty="true"]')).toContainText("لا توجد عقارات مكتملة بعد");
  await snap(page, "prices-empty");
  await seedOwner();

  await page.reload();
  await expect(cards(page)).toHaveCount(3);
  // Newest first; "displayed" only where a unit is active.
  await expect(cards(page).nth(0)).toHaveAttribute("data-price-property", ids.villa);
  await expect(cards(page).nth(1)).toHaveAttribute("data-price-property", ids.featured);
  await expect(cards(page).nth(2)).toHaveAttribute("data-price-property", ids.rest);
  await expect(card(page, ids.featured)).toContainText(FEATURED);
  await expect(card(page, ids.featured)).toContainText("عدد الوحدات: 2");
  await expect(card(page, ids.featured).locator("[data-displayed]")).toHaveText("غير معروض");
  await expect(card(page, ids.villa).locator("[data-displayed]")).toHaveText("معروض");
  await expect(card(page, ids.rest).locator("[data-displayed]")).toHaveText("غير معروض");
  await expect(unitCard(page, ids.deluxe)).toBeHidden();
  await snap(page, "prices-list");

  // Expand: one card per unit with the day price, the 7-day promotion and the deposit.
  await card(page, ids.featured).locator(EXPAND).click();
  await expect(card(page, ids.featured).locator(`${EXPAND}[aria-expanded="true"]`)).toBeVisible();
  await expect(unitCard(page, ids.deluxe)).toBeVisible();
  await expect(unitCard(page, ids.second)).toBeVisible();
  await expect(unitCard(page, ids.deluxe)).toContainText(DELUXE);
  await expect(unitCard(page, ids.deluxe).locator('[data-price-line="day"]')).toHaveText("300 SAR");
  await expect(unitCard(page, ids.deluxe).locator('[data-price-line="week"]')).toHaveText("-");
  await expect(unitCard(page, ids.deluxe).locator('[data-price-line="deposit"]')).toHaveText("10%");
  await snap(page, "prices-expanded");
  await card(page, ids.villa).locator(EXPAND).click();
  await expect(unitCard(page, ids.villaUnit).locator('[data-price-line="week"]')).toHaveText("12%");
  await card(page, ids.rest).locator(EXPAND).click();
  await expect(unitCard(page, ids.hourUnit).locator('[data-price-line="hour"]')).toHaveText("150 SAR");
  await expect(unitCard(page, ids.hourUnit).locator('[data-price-line="day"]')).toHaveCount(0);
  await card(page, ids.villa).locator(EXPAND).click();
  await expect(unitCard(page, ids.villaUnit)).toBeHidden();

  // The menu: the property page and its edit form.
  await card(page, ids.featured).locator('button[aria-haspopup="menu"]').click();
  const menu = card(page, ids.featured).getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "عرض العقار" })).toHaveAttribute(
    "href",
    `/ar/business/properties/${ids.featured}`,
  );
  await expect(menu.getByRole("menuitem", { name: "تعديل العقار" })).toHaveAttribute(
    "href",
    `/ar/business/properties/${ids.featured}/edit`,
  );
  await snap(page, "prices-menu", false);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  // Oldest first, then search by the property name.
  await page.locator("select[data-price-sort]").selectOption("oldest");
  await page.waitForURL(/sort=oldest/);
  await expect(cards(page).first()).toHaveAttribute("data-price-property", ids.rest);
  await expect(cards(page).last()).toHaveAttribute("data-price-property", ids.villa);
  await snap(page, "prices-oldest");
  await page.locator('input[name="q"]').fill("شقق");
  await page.locator('input[name="q"]').press("Enter");
  await page.waitForURL(/q=/);
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toHaveAttribute("data-price-property", ids.featured);
  await snap(page, "prices-search");
  await page.locator('input[name="q"]').fill("لا يوجد عقار بهذا الاسم");
  await page.locator('input[name="q"]').press("Enter");
  await expect(page.locator('[data-prices-empty="true"]')).toContainText("لا توجد نتائج");

  // The same list through the API: search and order.
  const listed = await api("GET", "business/PriceInterfaceSection/displayAllUnitsWithPrice?search=%D8%B4%D9%82%D9%82");
  expect(listed.status).toBe(200);
  const rows = (listed.body?.data as { data: { id: string; units: { id: string; status: string }[] }[] }).data;
  expect(rows.map((r) => r.id)).toEqual([ids.featured]);
  expect(rows[0]?.units.map((u) => u.status)).toEqual(["wait", "wait"]);
});

test("edits every price of a unit and saves them", async ({ page }) => {
  await freshMinute(page);
  await login(page, LIST);
  await card(page, ids.featured).locator(EXPAND).click();
  await unitCard(page, ids.deluxe).locator("[data-edit-prices]").click();
  await page.waitForURL(`**/ar/business/pricing/prices/${ids.deluxe}/edit`);
  await expect(page.getByRole("heading", { level: 1, name: "تعديل الأسعار" })).toBeVisible();
  await expect(page.locator('nav[aria-label="تعديل الأسعار"] ol')).toContainText("قائمة الأسعار");
  await expect(page.locator("[data-unit-title]")).toContainText(DELUXE);
  // The saved values: day price on, hour off, no promotion, deposit 10 %.
  await expect(page.locator("#price-daily")).toHaveValue("300");
  await expect(toggle(page, "price-hourly")).toHaveAttribute("aria-checked", "false");
  await expect(page.locator('[data-switch-card="price-hourly"]')).toContainText("غير مفعل");
  for (const p of PROMOS) {
    await expect(page.locator(`[data-section="promos"]`)).toContainText(p.name);
    await expect(promoSwitch(page, p.key)).toHaveAttribute("aria-checked", "false");
  }
  await expect(toggle(page, "deposit")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#deposit-percent")).toHaveValue("10");
  await expect(page.locator('[data-reset-prices="true"]')).toBeDisabled();
  await snap(page, "edit-saved-values");

  // Main prices.
  await page.locator("#price-daily").fill("120");
  await on(toggle(page, "price-hourly"), true);
  await page.locator("#price-hourly").fill("40");
  // Promotions: all five on.
  const percents: Record<string, number> = {
    E2E_PRICES_180: 5,
    NEW_PROPERTY_PROMOTION: 20,
    E2E_PRICES_7: 10,
    E2E_PRICES_14: 12,
    E2E_PRICES_30: 15,
  };
  for (const [key, value] of Object.entries(percents)) {
    await on(promoSwitch(page, key), true);
    await promoInput(page, key).fill(String(value));
  }
  // Weekend: one price for the three days; deposit; booking limits.
  await on(toggle(page, "weekend"), true);
  await expect(page.locator('input[name="weekend-mode"][value="same"]')).toBeChecked();
  await page.locator("#weekend-price").fill("350");
  await page.locator("#deposit-percent").fill("25");
  await on(toggle(page, "limit"), true);
  await page.locator("#limit-min").fill("2");
  await page.locator("#limit-max").fill("14");
  await snap(page, "edit-unified-weekend");
  await save(page);
  await snap(page, "edit-saved");

  expect(await unitRow(ids.deluxe)).toMatchObject({
    type: "day",
    less_time_reservation: 2,
    more_time_reservation: 14,
  });
  const row = await unitRow(ids.deluxe);
  expect([num(row.price), num(row.hour_price), num(row.deposit)]).toEqual([120, 40, 25]);
  expect(await promosOf(ids.deluxe)).toEqual(percents);
  expect(await weekendOf(ids.deluxe)).toEqual({ thursday: 350, friday: 350, saturday: 350 });
  // The other unit of the property is untouched.
  expect(num((await unitRow(ids.second)).price)).toBe(300);
  const shown = await api("GET", `business/PriceInterfaceSection/showUnitPrice/${ids.deluxe}`);
  expect(shown.status).toBe(200);
  expect(shown.body?.data).toMatchObject({ type: "day", unit_price: "120", hour_price: "40", deposit: "25" });

  // After the reload the page shows what was saved.
  await page.reload();
  await expect(page.locator("#price-daily")).toHaveValue("120");
  await expect(page.locator("#price-hourly")).toHaveValue("40");
  await expect(promoInput(page, "NEW_PROPERTY_PROMOTION")).toHaveValue("20");
  await expect(page.locator("#weekend-price")).toHaveValue("350");
  await expect(page.locator("#limit-max")).toHaveValue("14");

  // Per-day weekend prices (Thursday and Friday; Saturday uses the base price), the 14-day
  // promotion and the hour price off.
  await page.locator('input[name="weekend-mode"][value="perDay"]').check();
  await expect(page.locator('[data-weekend="perDay"]')).toBeVisible();
  const day = (d: string) => page.locator(`[data-weekend-day="${d}"]`);
  for (const d of ["thursday", "friday", "saturday"]) {
    await day(d).locator('input[type="checkbox"]').uncheck();
  }
  await expect(page.locator("#weekend-saturday")).toBeDisabled();
  await day("thursday").locator('input[type="checkbox"]').check();
  await page.locator("#weekend-thursday").fill("400");
  await day("friday").locator('input[type="checkbox"]').check();
  await page.locator("#weekend-friday").fill("450");
  await expect(day("saturday")).toContainText("يُستخدم السعر الأساسي");
  await expect(day("thursday")).toContainText("سعر مخصص");
  await on(promoSwitch(page, "E2E_PRICES_14"), false);
  await on(toggle(page, "price-hourly"), false);
  await snap(page, "edit-per-day-weekend");
  await save(page);

  expect(await weekendOf(ids.deluxe)).toEqual({ thursday: 400, friday: 450 });
  const { E2E_PRICES_14: _off, ...rest } = percents;
  expect(await promosOf(ids.deluxe)).toEqual(rest);
  expect((await unitRow(ids.deluxe)).hour_price).toBeNull();
  await snap(page, "edit-per-day-saved");
});

test("checks the values, undoes changes, and turns everything optional off", async ({ page }) => {
  await freshMinute(page);
  await login(page, `/ar/business/pricing/prices/${ids.deluxe}/edit`);
  await expect(page.locator('[data-weekend="perDay"]')).toBeVisible();
  await expect(page.locator("#weekend-thursday")).toHaveValue("400");

  // The longest booking must be above the shortest; nothing is sent.
  await page.locator("#limit-max").fill("2");
  await expect(page.locator("#limit-max-error")).toHaveText("الحد الأقصى يجب أن يكون أكبر من الحد الأدنى.");
  await page.locator("#price-daily").fill("12.345");
  await expect(page.locator("#price-daily-error")).toContainText("أدخل رقماً صالحاً");
  await page.locator('[data-save-prices="true"]').click();
  await expect(page.locator('[data-save-error="invalid"]')).toBeVisible();
  await snap(page, "edit-errors");
  expect((await unitRow(ids.deluxe)).more_time_reservation).toBe(14);
  expect(num((await unitRow(ids.deluxe)).price)).toBe(120);

  // "Undo the changes" goes back to the saved values.
  await page.locator('[data-reset-prices="true"]').click();
  await expect(page.locator("#limit-max")).toHaveValue("14");
  await expect(page.locator("#price-daily")).toHaveValue("120");
  await expect(page.locator('[data-save-error]')).toHaveCount(0);
  await expect(page.locator('[data-reset-prices="true"]')).toBeDisabled();

  // Turn off the weekend price, the deposit, the limits and every promotion; hour price only.
  await on(toggle(page, "weekend"), false);
  await on(toggle(page, "deposit"), false);
  await on(toggle(page, "limit"), false);
  for (const p of PROMOS) await on(promoSwitch(page, p.key), false);
  await on(toggle(page, "price-hourly"), true);
  await page.locator("#price-hourly").fill("55.5");
  await on(toggle(page, "price-daily"), false);
  await snap(page, "edit-all-off");
  await save(page);

  const row = await unitRow(ids.deluxe);
  expect(row).toMatchObject({ type: "hour", less_time_reservation: 0, more_time_reservation: 0, hour_price: null });
  expect([num(row.price), num(row.deposit)]).toEqual([55.5, 0]);
  expect(await promosOf(ids.deluxe)).toEqual({});
  expect(await weekendOf(ids.deluxe)).toEqual({});

  // Back to day pricing with the 7-day promotion, through the page again.
  await on(toggle(page, "price-daily"), true);
  await page.locator("#price-daily").fill("280");
  await on(toggle(page, "price-hourly"), false);
  await on(promoSwitch(page, "E2E_PRICES_7"), true);
  await promoInput(page, "E2E_PRICES_7").fill("8");
  await save(page);
  expect(await unitRow(ids.deluxe)).toMatchObject({ type: "day", hour_price: null });
  expect(await promosOf(ids.deluxe)).toEqual({ E2E_PRICES_7: 8 });

  // The list shows the new prices.
  await page.locator(`nav a[href="${LIST}"]`).first().click();
  await page.waitForURL(`**${LIST}`);
  await card(page, ids.featured).locator(EXPAND).click();
  await expect(unitCard(page, ids.deluxe).locator('[data-price-line="day"]')).toHaveText("280 SAR");
  await expect(unitCard(page, ids.deluxe).locator('[data-price-line="week"]')).toHaveText("8%");
  await expect(unitCard(page, ids.deluxe).locator('[data-price-line="deposit"]')).toHaveText("0%");
  await snap(page, "prices-list-after");

  // A unit that is not the owner's (or does not exist) is not found.
  const res = await page.goto("/ar/business/pricing/prices/9d2e313c-0000-4000-8000-000000000000/edit");
  expect(res?.status()).toBe(404);
  await snap(page, "edit-not-found", false);
});
