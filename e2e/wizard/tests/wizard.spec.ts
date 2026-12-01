import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business "add property / unit" wizard against the real backend and web app:
 * 1. a new property with every field of the 18 steps filled (photos, video, weekend prices,
 *    a new extra service, discounts, furnished, deposit percent, day AND hour price);
 * 2. a unit added to that property (address steps skipped, hour price only, saved service).
 * After each confirm the saved rows are read back from the database and the business API.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");
const FIXTURES = path.resolve(__dirname, "..", "fixtures");

const PHONE = `05${String(Date.now()).slice(-8)}`;
const STAMP = String(Date.now()).slice(-5);
const PROPERTY_TITLE = `E2E Villa ${STAMP}`;
const UNIT_TITLE = `E2E Studio ${STAMP}`;
const SERVICE = "Airport pickup";

const file = (name: string, mimeType: string) => ({
  name,
  mimeType,
  buffer: readFileSync(path.join(FIXTURES, name)),
});
const photo = (i: number) => file(`photo-${i}.jpg`, "image/jpeg");

let db: Client;
let token = "";
let ownerId = "";
let propertyId = "";

async function api(method: string, route: string, body?: unknown) {
  const res = await fetch(`${API}/api/v1/${route}`, {
    method,
    headers: {
      "content-type": "application/json",
      lang: "en",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as { data?: unknown } | null;
  return { status: res.status, body: json };
}

async function one<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  const { rows } = await db.query(sql, params);
  expect(rows, sql).toHaveLength(1);
  return rows[0] as T;
}
async function names(sql: string, params: unknown[]) {
  const { rows } = await db.query(sql, params);
  return rows.map((r) => String(r.name)).sort();
}
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** `Y-m-d` of the next Monday at least 2 days ahead (its nights are no weekend nights). */
function nextMonday(): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + 2);
  while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const plusDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/* ---------- page helpers ---------- */

let shot = 0;
async function snap(page: Page, name: string) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: true,
  });
}

async function atStep(page: Page, step: number) {
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", String(step));
}

/** Screenshot of the filled step, then "Next" (enabled only when the step is valid). */
async function next(page: Page, name: string) {
  await snap(page, name);
  const button = page.getByRole("button", { name: "Next", exact: true });
  await expect(button).toBeEnabled();
  await button.click();
}

const radio = (page: Page, name: string | RegExp) =>
  page.getByRole("radio", typeof name === "string" ? { name, exact: true } : { name });
const box = (page: Page, name: string | RegExp) =>
  page.getByRole("checkbox", typeof name === "string" ? { name, exact: true } : { name });

async function login(page: Page, nextPath: string) {
  await page.goto(`/en/login?next=${encodeURIComponent(nextPath)}`);
  await page.getByLabel("Business account").check();
  await page.locator("#phone").fill(PHONE);
  await snap(page, "login");
  await page.getByRole("button", { name: "Send code" }).click();
  await page.locator("#code").fill(OTP);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForURL((url) => url.pathname === nextPath.split("?")[0]);

  // The same account through the API, for the checks after the wizard.
  await api("POST", "business/login", { phone: PHONE, type_message: "sms" });
  const checked = await api("POST", "business/checkCode", { phone: PHONE, code: OTP });
  token = (checked.body?.data as { access_token: string }).access_token;
  expect(token).toBeTruthy();
  expect((await api("GET", "business/info_token")).status).toBe(200);
  // The account id is the `sub` of the token.
  const payload = token.split(".")[1] ?? "";
  ownerId = String((JSON.parse(Buffer.from(payload, "base64url").toString()) as { sub: string }).sub);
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

test("adds a new property with every wizard field and saves all of them", async ({ page }) => {
  await login(page, "/en/business/properties/add");

  // Intro
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Every place has a story");
  await snap(page, "intro");
  await page.getByRole("button", { name: "Start now" }).click();

  // 1 start
  await atStep(page, 1);
  await radio(page, /^Add a new property/).check();
  await next(page, "step01-start");

  // 2 classification: furnished + unit number
  await atStep(page, 2);
  await radio(page, "Furnished home").check();
  await page.locator("#wizard-unit-number").fill("A-12");
  await next(page, "step02-classification");

  // 3 stay type
  await atStep(page, 3);
  await radio(page, /^Apartment/).check();
  await next(page, "step03-stay-type");

  // 4 guests: 1 -> 4
  await atStep(page, 4);
  for (let i = 0; i < 3; i += 1) await page.getByRole("button", { name: "More guests" }).click();
  await expect(page.locator("output")).toHaveText("4");
  await next(page, "step04-guests");

  // 5 amenities and safety
  await atStep(page, 5);
  for (const name of ["Wi-Fi", "Swimming pool", "Parking", "Smoke detector", "Fire extinguisher"]) {
    await box(page, name).check();
  }
  await next(page, "step05-amenities");

  // 6 photos (cover + 5) and the video
  await atStep(page, 6);
  await page.locator("#wizard-cover").setInputFiles(photo(0));
  await page.locator("#wizard-gallery").setInputFiles([1, 2, 3, 4, 5].map(photo));
  await page.locator("#wizard-video").setInputFiles(file("tour.mp4", "video/mp4"));
  await expect(page.locator("[data-previews]")).toHaveAttribute("data-previews", "5");
  await expect(page.getByText("tour.mp4")).toBeVisible();
  await next(page, "step06-photos");

  // 7 title and description
  await atStep(page, 7);
  await page.locator("#wizard-title").fill(PROPERTY_TITLE);
  await page.locator("#wizard-description").fill("A furnished villa with a pool, made by the e2e test.");
  await next(page, "step07-title");

  // 8 location: typed coordinates
  await atStep(page, 8);
  await page.getByRole("searchbox").fill("24.7136, 46.6753");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("Coordinates:")).toBeVisible();
  await next(page, "step08-location");

  // 9 address
  await atStep(page, 9);
  await page.locator("#wizard-street").fill("King Fahd Road");
  await page.locator("#wizard-building").fill("Building 12");
  await page.locator("#wizard-city").fill("Riyadh");
  await page.locator("#wizard-neighborhood").fill("Al Olaya");
  await page.locator("#wizard-zipCode").fill("12211");
  await next(page, "step09-address");

  // 10 vibe and highlights
  await atStep(page, 10);
  await box(page, "Quiet").check();
  await box(page, "Family friendly").check();
  await box(page, "No smoking").check();
  await box(page, "No parties").check();
  await next(page, "step10-vibe");

  // 11 booking mode
  await atStep(page, 11);
  await radio(page, /^Instant booking/).check();
  await next(page, "step11-booking");

  // 12 prices: daily AND hourly, booking limits
  await atStep(page, 12);
  await page.locator("#wizard-daily").fill("450");
  await page.locator("#wizard-hourly-switch").click();
  await page.locator("#wizard-hourly").fill("75");
  await page.locator("#wizard-limit").click();
  await page.locator("#wizard-min").fill("1");
  await page.locator("#wizard-max").fill("30");
  await next(page, "step12-prices");

  // 13 weekend price per day and the deposit percent
  await atStep(page, 13);
  await page.locator("#wizard-weekend").click();
  await page.getByRole("button", { name: "Price per day" }).click();
  await page.locator("#wizard-weekend-thursday").fill("500");
  await page.locator("#wizard-weekend-friday").fill("550");
  await page.locator("#wizard-weekend-saturday").fill("520");
  await page.locator("#wizard-deposit").click();
  await page.locator("#wizard-deposit-percent").fill("25");
  await next(page, "step13-weekend-deposit");

  // 14 special feature and a new extra service
  await atStep(page, 14);
  await box(page, "Barbecue area").check();
  await page.getByRole("button", { name: "Add a service" }).click();
  await page.locator("#wizard-service-name").fill(SERVICE);
  await page.locator("#wizard-service-price").fill("120");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText(SERVICE)).toBeVisible();
  await next(page, "step14-services");

  // 15 discounts
  await atStep(page, 15);
  await box(page, /^Weekly discount/).check();
  await page.getByLabel("Discount percent: Weekly discount").fill("10");
  await box(page, /^Monthly discount/).check();
  await page.getByLabel("Discount percent: Monthly discount").fill("20");
  await next(page, "step15-discounts");

  // 16 entry method
  await atStep(page, 16);
  await radio(page, "Smart lock").check();
  await next(page, "step16-entry");

  // 17 hosting, times and house rules
  await atStep(page, 17);
  await radio(page, "Entire place").check();
  await page.locator("#wizard-checkIn").fill("15:00");
  await page.locator("#wizard-checkOut").fill("12:00");
  await page.locator("#wizard-rules").fill("No smoking inside. Quiet after 11 pm.");
  await next(page, "step17-host");

  // 18 preview, then confirm
  await atStep(page, 18);
  await expect(page.getByText(PROPERTY_TITLE)).toBeVisible();
  await snap(page, "step18-preview");
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.waitForURL(/\/en\/business\/properties\?.*saved=unit_created/, { timeout: 90_000 });
  await snap(page, "saved-list");

  /* ----- what was saved ----- */
  const unit = await one(
    `SELECT u.*, p.name AS p_name, p.description AS p_description, p.is_complete AS p_complete,
            p.user_id, c.name AS category, e.name AS entry_method, h.name AS hosting,
            to_char(u.access_time, 'HH24:MI') AS check_in, to_char(u.leaving_time, 'HH24:MI') AS check_out
       FROM units u JOIN properties p ON p.id = u.property_id
       LEFT JOIN unit_categories c ON c.id = u.unit_category_id
       LEFT JOIN entry_methods e ON e.id = u.entry_method_id
       LEFT JOIN type_hostings h ON h.id = u.type_hosting_id
      WHERE u.title = $1 AND u.deleted_at IS NULL`,
    [PROPERTY_TITLE],
  );
  propertyId = String(unit.property_id);
  expect(unit).toMatchObject({
    p_name: PROPERTY_TITLE,
    p_description: "A furnished villa with a pool, made by the e2e test.",
    p_complete: true,
    user_id: ownerId,
    description: "A furnished villa with a pool, made by the e2e test.",
    num_unit: "A-12",
    category: "Apartment",
    num_person_guest: 4,
    reservation_type: "auto",
    furnished: true,
    less_time_reservation: 1,
    more_time_reservation: 30,
    check_in: "15:00",
    check_out: "12:00",
    house_rules: "No smoking inside. Quiet after 11 pm.",
    entry_method: "Smart lock",
    hosting: "Entire place",
    is_complete: true,
    status: "wait",
  });
  expect(num(unit.deposit)).toBe(25);
  expect(unit["main-image"]).toMatch(/^images\//);
  const unitId = String(unit.id);

  const location = await one(`SELECT * FROM property_locations WHERE property_id = $1`, [propertyId]);
  expect(location).toMatchObject({
    city: "Riyadh",
    neighborhood: "Al Olaya",
    street: "King Fahd Road",
    building: "Building 12",
    zip_code: "12211",
    lat: "24.7136",
    lng: "46.6753",
  });

  const price = await one(`SELECT * FROM prices WHERE unit_id = $1`, [unitId]);
  expect(price.type).toBe("day");
  expect(num(price.price)).toBe(450);
  expect(num(price.hour_price)).toBe(75);

  const weekend = await db.query(
    `SELECT day::text AS day, price FROM price_last_weeks WHERE unit_id = $1 ORDER BY day`,
    [unitId],
  );
  expect(Object.fromEntries(weekend.rows.map((r) => [r.day, Number(r.price)]))).toEqual({
    thursday: 500,
    friday: 550,
    saturday: 520,
  });

  expect(
    await names(
      `SELECT f.name FROM all_feature_unit_pivots x JOIN all_features f ON f.id = x.all_feature_id WHERE x.unit_id = $1`,
      [unitId],
    ),
  ).toEqual(
    ["Barbecue area", "Fire extinguisher", "Parking", "Smoke detector", "Swimming pool", "Wi-Fi"].sort(),
  );
  expect(
    await names(
      `SELECT d.name FROM unit_main_descreption_pivots x JOIN unit_main_descriptions d ON d.id = x.unit_main_description_id WHERE x.unit_id = $1`,
      [unitId],
    ),
  ).toEqual(["Family friendly", "Quiet"]);
  expect(
    await names(
      `SELECT e.title AS name FROM exception_unit_pivots x JOIN exceptions e ON e.id = x.exception_id WHERE x.unit_id = $1`,
      [unitId],
    ),
  ).toEqual(["No parties", "No smoking"]);

  const service = await one(
    `SELECT s.* FROM unit_service_pivots x JOIN services s ON s.id = x.service_id WHERE x.unit_id = $1`,
    [unitId],
  );
  expect(service).toMatchObject({ name: SERVICE, user_id: ownerId, required: false });
  expect(num(service.price)).toBe(120);

  const discounts = await db.query(
    `SELECT l.key, x.price FROM long_price_unit_pivots x JOIN long_prices l ON l.id = x.long_price_id WHERE x.unit_id = $1 ORDER BY l.key`,
    [unitId],
  );
  expect(discounts.rows.map((r) => [r.key, Number(r.price)])).toEqual([
    ["E2E_MONTH", 20],
    ["E2E_WEEK", 10],
  ]);

  const media = await db.query(`SELECT url, video FROM images WHERE imageable_id = $1`, [unitId]);
  expect(media.rows.filter((r) => r.url)).toHaveLength(5);
  // The backend keeps the unit's video on its image rows (old design): one path on all of them.
  expect(new Set(media.rows.map((r) => r.video)).size).toBe(1);
  expect(media.rows[0]?.video).toBeTruthy();

  // The business API returns the three new fields.
  const shown = await api("GET", `business/unit/show/${unitId}`);
  expect(shown.status).toBe(200);
  expect(shown.body?.data).toMatchObject({
    furnished: true,
    deposit: "25",
    price: { price: "450", type: "day", hour_price: "75" },
  });

  // Pricing uses them: 3 hours x 75 and a 25% deposit; 2 nights x 450 by the day.
  const hours = await api("POST", "reservation/CalculateTheReservationPrice", {
    reservation_source: "with_u",
    status: "hour",
    unit_ids: [unitId],
    from: `${ymd(nextMonday())} 10:00:00`,
    to: `${ymd(nextMonday())} 13:00:00`,
  });
  expect(hours.status, JSON.stringify(hours.body)).toBe(200);
  expect(hours.body?.data).toMatchObject({ rent_type: "hour", total_price: 225 });
  const details = (hours.body?.data as { details_unit_prices: Record<string, unknown>[] })
    .details_unit_prices[0];
  expect(details).toMatchObject({ deposit: 25, num_hours: 3 });
  const days = await api("POST", "reservation/CalculateTheReservationPrice", {
    reservation_source: "with_u",
    status: "day",
    unit_ids: [unitId],
    from: ymd(nextMonday()),
    to: ymd(plusDays(nextMonday(), 2)),
  });
  expect(days.status, JSON.stringify(days.body)).toBe(200);
  // Monday and Tuesday nights: the day price, no weekend price.
  expect(days.body?.data).toMatchObject({ rent_type: "day", total_price: 900 });
});

test("adds a unit to the existing property (address steps skipped)", async ({ page }) => {
  expect(propertyId).not.toBe("");
  // The session cookie of the first test is gone (new context): sign in again, same account.
  await login(page, `/en/business/properties/add?property=${propertyId}`);
  await page.getByRole("button", { name: "Start now" }).click();

  await atStep(page, 1);
  await expect(radio(page, /^Add a unit to a property/)).toBeChecked();
  await expect(page.locator("#wizard-property")).toHaveValue(propertyId);
  await next(page, "unit-step01-start");

  await atStep(page, 2);
  await radio(page, "Unfurnished home").check();
  await page.locator("#wizard-unit-number").fill("B-7");
  await next(page, "unit-step02-classification");

  await atStep(page, 3);
  await radio(page, /^Chalet/).check();
  await next(page, "unit-step03-stay-type");

  await atStep(page, 4);
  await page.getByRole("button", { name: "More guests" }).click();
  await next(page, "unit-step04-guests");

  await atStep(page, 5);
  await box(page, "Wi-Fi").check();
  await next(page, "unit-step05-amenities");

  await atStep(page, 6);
  await page.locator("#wizard-cover").setInputFiles(photo(5));
  await page.locator("#wizard-gallery").setInputFiles([0, 1, 2, 3, 4].map(photo));
  await next(page, "unit-step06-photos");

  await atStep(page, 7);
  await page.locator("#wizard-title").fill(UNIT_TITLE);
  await page.locator("#wizard-description").fill("An unfurnished studio rented by the hour.");
  await next(page, "unit-step07-title");

  // 8 and 9 (location, address) belong to the property: skipped.
  await atStep(page, 10);
  await box(page, "Quiet").check();
  await next(page, "unit-step10-vibe");

  await atStep(page, 11);
  await radio(page, /^Approve or decline requests/).check();
  await next(page, "unit-step11-booking");

  // Hourly only.
  await atStep(page, 12);
  await page.locator("#wizard-daily-switch").click();
  await page.locator("#wizard-hourly-switch").click();
  await page.locator("#wizard-hourly").fill("90");
  await next(page, "unit-step12-prices");

  await atStep(page, 13);
  await next(page, "unit-step13-weekend-deposit");

  // The service saved by the first unit is offered again.
  await atStep(page, 14);
  await box(page, new RegExp(`^${SERVICE}`)).check();
  await next(page, "unit-step14-services");

  await atStep(page, 15);
  await box(page, /^Weekly discount/).check();
  await page.getByLabel("Discount percent: Weekly discount").fill("5");
  await next(page, "unit-step15-discounts");

  await atStep(page, 16);
  await radio(page, "Key box").check();
  await next(page, "unit-step16-entry");

  await atStep(page, 17);
  await radio(page, "Private room").check();
  await next(page, "unit-step17-host");

  await atStep(page, 18);
  await snap(page, "unit-step18-preview");
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.waitForURL(/\/en\/business\/properties\?.*saved=unit_created/, { timeout: 90_000 });
  await snap(page, "unit-saved-list");

  const unit = await one(
    `SELECT u.*, c.name AS category FROM units u LEFT JOIN unit_categories c ON c.id = u.unit_category_id
      WHERE u.title = $1 AND u.deleted_at IS NULL`,
    [UNIT_TITLE],
  );
  expect(unit).toMatchObject({
    property_id: propertyId,
    furnished: false,
    num_unit: "B-7",
    category: "Chalet",
    num_person_guest: 2,
    reservation_type: "request",
    is_complete: true,
  });
  expect(num(unit.deposit)).toBe(0);
  const unitId = String(unit.id);
  const price = await one(`SELECT * FROM prices WHERE unit_id = $1`, [unitId]);
  expect(price.type).toBe("hour");
  expect(num(price.price)).toBe(90);
  expect(price.hour_price).toBeNull();
  expect(
    await names(
      `SELECT s.name FROM unit_service_pivots x JOIN services s ON s.id = x.service_id WHERE x.unit_id = $1`,
      [unitId],
    ),
  ).toEqual([SERVICE]);
  // Still one property, now with two units, and no second "Airport pickup" service.
  expect(Number((await one(`SELECT count(*) FROM units WHERE property_id = $1`, [propertyId])).count)).toBe(2);
  expect(
    Number((await one(`SELECT count(*) FROM services WHERE user_id = $1`, [ownerId])).count),
  ).toBe(1);
  const media = await db.query(`SELECT url FROM images WHERE imageable_id = $1`, [unitId]);
  expect(media.rows).toHaveLength(5);

  const shown = await api("GET", `business/unit/show/${unitId}`);
  expect(shown.body?.data).toMatchObject({
    furnished: false,
    deposit: "0",
    price: { price: "90", type: "hour", hour_price: null },
  });
});
