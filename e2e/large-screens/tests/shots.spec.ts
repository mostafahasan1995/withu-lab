import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * Large screens: the same pages, with the same seeded data, screenshot at 1366, 1440, 1920 and
 * 2560 wide (16:9 viewport, full page), in Arabic. The workflow runs this once on the front tree
 * before the change (TREE=before) and once after it (TREE=after); compare.mjs then checks
 * that 1440 looks the same and that the content grows on wider screens.
 *
 * Each page is loaded once and the viewport is resized for every width, so the account stays
 * under the backend's 60 calls a minute and every width shows exactly the same data.
 * Per page and width, metrics.json keeps the horizontal overflow, the root font-size and the
 * width of the main content block (first block inside <main> with a max-width).
 */

const TREE = process.env.TREE ?? "after";
const API = process.env.API_URL ?? "http://localhost:4000";
const ADMIN_URL = process.env.ADMIN_URL ?? "http://localhost:3001";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@withu.test";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Admin@12345";
const WIDTHS = [1366, 1440, 1920, 2560];
const OUT = path.resolve(__dirname, "..", "shots", TREE);

// Fixed values (each job has a fresh database), so both trees show the same data.
const PHONE = "0551234501";
const GUEST_PHONE = "0551234502";
const GUEST = "سالم السالم";
const PROPERTY = "عقار سكني الورود";
const UNIT_DAY = "شقة سكنية";
const UNIT_DELUXE = "شقة سكنية كسوة ديلوكس";
const UNIT_HOUR = "شقة مميزة بالساعة";
const CONTRACT = "عقد الإيجار القياسي";
const COUPON_CODE = "WITHU10";
const OFFER = "عرض نهاية الأسبوع";

type Metric = {
  scrollWidth: number;
  clientWidth: number;
  rootFontSize: number;
  contentWidth: number;
  contentMaxWidth: string;
  /** Content-box width of the block's parent: the room the block could take without its cap. */
  availableWidth: number;
  height: number;
};
const metrics: Record<string, Record<number, Metric>> = {};

let db: Client;
let token = "";
let ownerId = "";
const ids = { property: "", unitDay: "", unitDeluxe: "", unitHour: "", contract: "", booking: "" };

/* ---------- api and db ---------- */

async function api(method: string, route: string, body?: unknown, bearer = token) {
  const res = await fetch(`${API}/api/v1/${route}`, {
    method,
    headers: {
      "content-type": "application/json",
      lang: "ar",
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as { data?: unknown } | null;
  return { status: res.status, body: json };
}

async function one<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T> {
  const found = (await db.query(sql, params)).rows;
  expect(found, sql).toHaveLength(1);
  return found[0] as T;
}

/** Today plus `days` in app time (Asia/Riyadh, UTC+3), `YYYY-MM-DD`. */
const day = (days: number) =>
  new Date(Date.now() + 3 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);

/* ---------- screenshots ---------- */

/** Fonts loaded, images decoded, layout settled after a resize. */
async function settle(page: Page) {
  await page.waitForTimeout(700);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page
    .waitForFunction(() => Array.from(document.images).every((i) => i.complete), undefined, {
      timeout: 10_000,
    })
    .catch(() => undefined);
}

function measure(page: Page): Promise<Metric> {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const root = document.querySelector("main") ?? document.body;
    let content: Element = root;
    const queue = Array.from(root.children);
    while (queue.length) {
      const el = queue.shift() as Element;
      if (getComputedStyle(el).maxWidth !== "none" && el.getBoundingClientRect().width >= 320) {
        content = el;
        break;
      }
      queue.push(...Array.from(el.children));
    }
    const parent = content.parentElement ?? doc;
    const ps = getComputedStyle(parent);
    const available =
      parent.getBoundingClientRect().width -
      parseFloat(ps.paddingLeft) -
      parseFloat(ps.paddingRight) -
      parseFloat(ps.borderLeftWidth) -
      parseFloat(ps.borderRightWidth);
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      rootFontSize: parseFloat(getComputedStyle(doc).fontSize),
      contentWidth: Math.round(content.getBoundingClientRect().width),
      contentMaxWidth: getComputedStyle(content).maxWidth,
      availableWidth: Math.round(available),
      height: doc.scrollHeight,
    };
  });
}

async function shoot(page: Page, name: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
    await settle(page);
    (metrics[name] ??= {})[width] = await measure(page);
    await page.screenshot({
      path: path.join(OUT, String(width), `${name}.png`),
      fullPage: true,
      animations: "disabled",
      caret: "hide",
    });
  }
  // Back to the design width for the next page load.
  await page.setViewportSize({ width: 1440, height: 810 });
}

/**
 * Loads a page and checks the seeded data is on it. A page that comes back without it is
 * retried once after a fresh rate-limit minute.
 */
async function open(page: Page, url: string, text?: string) {
  await page.goto(url);
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await expect(page.locator("body")).not.toContainText("Application error");
  if (!text) return;
  try {
    await expect(page.locator("body")).toContainText(text, { timeout: 15_000 });
  } catch {
    await page.waitForTimeout(61_000);
    await page.reload();
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await expect(page.locator("body")).toContainText(text);
  }
}

/* ---------- seed ---------- */

async function businessLogin(page: Page) {
  await page.goto(`/ar/login?next=${encodeURIComponent("/ar/business")}`);
  await page.getByLabel("حساب أعمال").check();
  await page.locator("#phone").fill(PHONE);
  await page.getByRole("button", { name: "أرسل الرمز" }).click();
  await page.locator("#code").fill(OTP);
  await page.getByRole("button", { name: "تحقق ودخول" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/business");

  expect([200, 201]).toContain(
    (await api("POST", "business/login", { phone: PHONE, type_message: "sms" }, "")).status,
  );
  const checked = await api("POST", "business/checkCode", { phone: PHONE, code: OTP }, "");
  token = String((checked.body?.data as { access_token?: string } | undefined)?.access_token ?? "");
  expect(token).toBeTruthy();
  ownerId = String(
    (JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()) as { sub: string })
      .sub,
  );
}

/** Property, units, contracts, terms, coupons, offers, a deal, a customer and two bookings. */
async function seedOwner() {
  await db.query(
    `UPDATE users SET username = 'وائل الديري', commercial_registration_no = '11111111', tax_number = '741',
       national_address_street = 'الورود', national_address_country = 'السعودية' WHERE id = $1`,
    [ownerId],
  );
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
    await db.query(
      `INSERT INTO prices (id, price, type, unit_id, updated_at) VALUES (gen_random_uuid(), $1, $2, $3, now())`,
      [price, rent, id],
    );
    return id;
  };
  ids.unitDay = await unit(UNIT_DAY, "day", 300, 4, "1");
  ids.unitDeluxe = await unit(UNIT_DELUXE, "day", 400, 2, "2");
  ids.unitHour = await unit(UNIT_HOUR, "hour", 90, 2, "3");

  ids.contract = (
    await one<{ id: string }>(
      `INSERT INTO contracts (id, name, description, active, content, user_id, updated_at)
       VALUES (gen_random_uuid(), $1, 'العقد المعتمد للحجوزات اليومية', true,
         '<p>عقد إيجار وحدة سكنية مفروشة.</p><p>البند الثاني: الالتزام بالأنظمة.</p>', $2, now()) RETURNING id`,
      [CONTRACT, ownerId],
    )
  ).id;
  await db.query(
    `INSERT INTO contracts (id, name, description, active, content, user_id, updated_at)
     VALUES (gen_random_uuid(), 'عقد الإيجار الشهري', 'للإقامات الطويلة', false, '<p>عقد شهري.</p>', $1, now())`,
    [ownerId],
  );
  await db.query(
    `INSERT INTO terms_conditions_users (id, conditions, cancellation_policy, user_id, updated_at)
     VALUES (gen_random_uuid(), '<p>الحفاظ على أثاث العقار.</p><p>يمنع التدخين داخل الوحدات.</p>',
       '<p><strong>سياسة الإلغاء</strong>: إلغاء مجاني قبل 48 ساعة من الوصول.</p>', $1, now())`,
    [ownerId],
  );

  const coupon = (name: string, code: string, type: string, value: number, uses: number, status: string) =>
    db.query(
      `INSERT INTO coupons (id, name, code, num_usage, remaining_usage, status, type_coupon, value_coupon, "from", "to", user_id, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $3, $4::"ActiveStatus", $5::"DiscountType", $6, $7, $8, $9, now())`,
      [name, code, uses, status, type, value, day(-2), day(30), ownerId],
    );
  await coupon("خصم الافتتاح", COUPON_CODE, "percent", 10, 50, "active");
  await coupon("خصم العائلات", "FAMILY50", "fixed", 50, 20, "active");
  await coupon("خصم الشتاء", "WINTER", "percent", 15, 10, "inactive");

  const offer = (name: string, unitId: string, type: string, value: number) =>
    db.query(
      `INSERT INTO offers (id, name, num_usage, remaining_usage, status, type_offer, value_offer, "from", "to", unit_id, updated_at)
       VALUES (gen_random_uuid(), $1, 30, 30, 'active', $2::"DiscountType", $3, $4, $5, $6, now())`,
      [name, type, value, day(1), day(20), unitId],
    );
  await offer(OFFER, ids.unitDay, "percent", 20);
  await offer("عرض الإقامة الطويلة", ids.unitDeluxe, "fixed", 60);

  await db.query(
    `INSERT INTO deals (id, status, price, user_id, unit_id, expire_at, updated_at)
     VALUES (gen_random_uuid(), 'active', 250, $1, $2, now() + interval '2 days', now())`,
    [ownerId, ids.unitDeluxe],
  );

  // A customer and two bookings, through the business API like the dashboard does.
  const added = await api("POST", "business/CustomerList/add", {
    username: GUEST,
    identity_residence: "1012345678",
    identity_type: "identity",
    nationality: "السعودية",
    phone: GUEST_PHONE,
    city: "الرياض",
    country: "السعودية",
    type: "individual",
  });
  expect([200, 201], JSON.stringify(added.body)).toContain(added.status);
  const customer = await one<{ user_ordinary_id: string }>(
    "SELECT user_ordinary_id FROM business_tenants WHERE user_id = $1 AND username = $2",
    [ownerId, GUEST],
  );
  const book = async (unitId: string, from: string, to: string) => {
    const quote = await api("POST", "business/reservation/CalculateTheReservationPrice", {
      reservation_source: "reception",
      status: "day",
      unit_ids: [unitId],
      from,
      to,
    });
    expect(quote.status, JSON.stringify(quote.body)).toBe(200);
    const res = await api("POST", "business/reservation/add", {
      reservationPrice_id: (quote.body?.data as { reservation_price_id: string }).reservation_price_id,
      user_ordinary_id: customer.user_ordinary_id,
      escorts: 1,
      escorts_child: 0,
      contract: "عقد إيجار وحدة سكنية مفروشة.\nالبند الثاني: الالتزام بالأنظمة.",
      payment_method: [],
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return (res.body?.data as { id: string }).id;
  };
  ids.booking = await book(ids.unitDay, day(3), day(6));
  await book(ids.unitDeluxe, day(10), day(12));
}

/* ---------- tests ---------- */

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  for (const width of WIDTHS) mkdirSync(path.join(OUT, String(width)), { recursive: true });
  db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
  await db.connect();
});

test.afterAll(async () => {
  writeFileSync(path.join(OUT, "metrics.json"), JSON.stringify({ tree: TREE, metrics }, null, 2));
  await db?.end();
});

test("public site: home and stays", async ({ page }) => {
  await open(page, "/ar");
  await shoot(page, "web-home");
  await open(page, "/ar/stays");
  await shoot(page, "web-stays");
});

test("business dashboard pages", async ({ page }) => {
  await businessLogin(page);
  await seedOwner();
  // The seed used the account's calls; start the pages in a fresh minute.
  await page.waitForTimeout(61_000);

  const pages: Array<[string, string, string?]> = [
    ["business-overview", "/ar/business"],
    ["business-bookings", "/ar/business/bookings", GUEST],
    ["business-booking", `/ar/business/bookings/${ids.booking}`, GUEST],
    ["business-properties", "/ar/business/properties", PROPERTY],
    ["business-add-wizard", "/ar/business/properties/add"],
    ["business-terms", "/ar/business/terms", "يمنع التدخين"],
    ["business-contracts", "/ar/business/contracts", CONTRACT],
    ["business-prices", "/ar/business/pricing/prices", UNIT_DAY],
    ["business-price-edit", `/ar/business/pricing/prices/${ids.unitDay}/edit`, UNIT_DAY],
    ["business-coupons", "/ar/business/pricing/coupons", COUPON_CODE],
    ["business-offers", "/ar/business/pricing/offers", OFFER],
    ["business-deals", "/ar/business/pricing/deals", UNIT_DELUXE],
  ];
  let last = 0;
  for (const [name, url, text] of pages) {
    // At most one page load every 9 seconds: each load makes several API calls for the account.
    const wait = last + 9_000 - Date.now();
    if (wait > 0) await page.waitForTimeout(wait);
    last = Date.now();
    await open(page, url, text);
    await shoot(page, name);
  }
});

test("admin: dashboard and bookings", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: ADMIN_URL,
    viewport: { width: 1440, height: 810 },
    deviceScaleFactor: 1,
    locale: "ar-SA",
    timezoneId: "Asia/Riyadh",
  });
  const page = await context.newPage();
  await page.goto("/ar/login");
  await page.locator("#identifier").fill(ADMIN_EMAIL);
  await page.locator("#password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "دخول" }).click();
  await page.waitForURL((url) => !url.pathname.includes("/login"));
  await open(page, "/ar");
  await shoot(page, "admin-dashboard");
  await open(page, "/ar/bookings");
  await shoot(page, "admin-bookings");
  await context.close();
});
