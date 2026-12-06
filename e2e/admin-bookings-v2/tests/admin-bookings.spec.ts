import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The admin bookings pages (design admin-bookings-v2) against the real backend and admin app, in
 * Arabic, signed in as the seeded ADMIN (admin@withu.test):
 * 1. the list: cards with the status strip, total or "not shown", search by booking number and by
 *    tenant name, newest/oldest order (each checked against GET /admin/reservation), a card
 *    expanded with its four boxes and the map ("enlarge map");
 * 2. the ⋮ menu: cancel (dialog -2) and delete (dialog -1) of a booking, each confirmed and
 *    checked in the database and the admin API;
 * 3. the booking page /bookings/[id] (header + QR, lessor and tenant, unit, period, features,
 *    rent table, money, terms) and its print (print media screenshot, PDF, the print button).
 * Seed: a lessor (business OTP 0000) with a property, a unit, features and terms, three tenants
 * in the lessor's customer list and three reception bookings paid in cash at the desk.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@withu.test";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "Admin@12345";
const SHOTS = path.resolve(__dirname, "..", "shots");

const OWNER_PHONE = `05${String(Date.now()).slice(-8)}`;
const PROPERTY = "عقار العليا";
const UNIT = "شقة غير مفروشة";
const GUESTS = [
  { key: "first", name: "سالم السالم", identity: "12345678", nationality: "سعودي", phone: "0550610408" },
  { key: "second", name: "نورة الحربي", identity: "23456789", nationality: "سعودية", phone: "0550610409" },
  { key: "third", name: "خالد العمري", identity: "34567890", nationality: "سعودي", phone: "0550610410" },
] as const;
type Key = (typeof GUESTS)[number]["key"];

let db: Client;
let ownerToken = "";
let adminToken = "";
let ownerId = "";
let cashId = "";
let unitId = "";
const bookings = {} as Record<Key, { id: string; code: string; final: number; tenantId: string }>;

type Json = Record<string, unknown>;

async function api(method: string, route: string, token: string, body?: unknown) {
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

async function one<T = Json>(sql: string, params: unknown[] = []) {
  const { rows } = await db.query(sql, params);
  expect(rows, sql).toHaveLength(1);
  return rows[0] as T;
}
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const plusDays = (n: number) => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() + n * 86_400_000).toISOString().slice(0, 10);
};
const amount = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);

let shot = 0;
async function snap(page: Page, name: string, fullPage = true) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage,
  });
}

/**
 * Ids of this run's bookings only, in their order: a failed test restarts the worker and
 * `beforeAll` seeds another lessor, whose bookings must not change the checks.
 */
const ours = (ids: (string | null)[]) => {
  const seeded = new Set(Object.values(bookings).map((b) => b.id));
  return ids.filter((id): id is string => id !== null && seeded.has(id));
};
const card = (page: Page, id: string) => page.locator(`li[data-booking="${id}"]`);
const cardIds = async (page: Page) =>
  ours(
    await page
      .locator("li[data-booking]")
      .evaluateAll((items) => items.map((li) => li.getAttribute("data-booking"))),
  );

/** The admin list through the API, for the checks. */
async function adminList(query: string) {
  const res = await api("GET", `admin/reservation?per_page=100&${query}`, adminToken);
  expect(res.status).toBe(200);
  const page = res.body?.data as { total: number; data: Json[] };
  return { total: page.total, ids: ours(page.data.map((row) => String(row.id))) };
}

async function login(page: Page, nextPath: string) {
  await page.goto(`/ar/login?next=${encodeURIComponent(nextPath)}`);
  await page.locator("#identifier").fill(ADMIN_EMAIL);
  await page.locator("#password").fill(ADMIN_PASSWORD);
  if (shot === 0) await snap(page, "admin-login", false);
  await page.getByRole("button", { name: "دخول" }).click();
  await page.waitForURL((url) => url.pathname === nextPath.split("?")[0]);
}

/** The lessor, their property and unit, features, terms, customers and three desk bookings. */
async function seed() {
  // The lessor signs up with the OTP; their chart of accounts is made after it (an event).
  await api("POST", "business/login", "", { phone: OWNER_PHONE, type_message: "sms" });
  const checked = await api("POST", "business/checkCode", "", { phone: OWNER_PHONE, code: OTP });
  ownerToken = (checked.body?.data as { access_token: string }).access_token;
  expect(ownerToken).toBeTruthy();
  ownerId = String(
    (JSON.parse(Buffer.from(ownerToken.split(".")[1] ?? "", "base64url").toString()) as { sub: string }).sub,
  );
  await expect
    .poll(async () => num((await one("SELECT count(*) AS n FROM account_trees WHERE user_id = $1", [ownerId])).n), {
      timeout: 30_000,
    })
    .toBeGreaterThan(1);
  await db.query(
    `UPDATE users SET username = 'وائل الديري', commercial_registration_no = '11111111', tax_number = '741',
       national_address_street = 'الورود', national_address_neighborhood = 'حي الورود',
       national_address_country = 'السعودية' WHERE id = $1`,
    [ownerId],
  );
  // Desk payment methods use the old names (the seed creates other ones).
  await db.query(
    `INSERT INTO payment_methods (id, name, updated_at)
     SELECT gen_random_uuid(), v.name, now() FROM (VALUES ('Cash'), ('Bank'), ('Network'), ('DeferredPayment')) AS v(name)
     WHERE NOT EXISTS (SELECT 1 FROM payment_methods p WHERE p.name = v.name)`,
  );
  cashId = (await one<{ id: string }>("SELECT id FROM payment_methods WHERE name = 'Cash'")).id;
  const property = (
    await one<{ id: string }>(
      `INSERT INTO properties (id, name, is_complete, user_id, updated_at) VALUES (gen_random_uuid(), $1, true, $2, now()) RETURNING id`,
      [PROPERTY, ownerId],
    )
  ).id;
  await db.query(
    `INSERT INTO property_locations (id, lat, lng, city, street, building, neighborhood, zip_code, property_id, updated_at)
     VALUES (gen_random_uuid(), '24.7136', '46.6753', 'الرياض', 'شارع العليا', 'الطابق 3', 'العليا', '12251', $1, now())`,
    [property],
  );
  const apartment = (await one<{ id: string }>("SELECT id FROM unit_categories WHERE name = 'Apartment'")).id;
  unitId = (
    await one<{ id: string }>(
      `INSERT INTO units (id, property_id, title, status, reservation_type, is_complete, num_person_guest, num_unit,
         reservation_status, unit_category_id, updated_at)
       VALUES (gen_random_uuid(), $1, $2, 'active', 'auto', true, 4, '9', 'available', $3, now()) RETURNING id`,
      [property, UNIT, apartment],
    )
  ).id;
  await db.query(`INSERT INTO prices (id, price, type, unit_id, updated_at) VALUES (gen_random_uuid(), 250, 'day', $1, now())`, [
    unitId,
  ]);
  await db.query(
    `INSERT INTO all_feature_unit_pivots (id, all_feature_id, unit_id, updated_at)
     SELECT gen_random_uuid(), id, $1, now() FROM all_features WHERE name IN ('Wi-Fi', 'Parking')`,
    [unitId],
  );
  await db.query(
    `INSERT INTO terms_conditions_users (id, conditions, cancellation_policy, user_id, updated_at)
     VALUES (gen_random_uuid(), '<p>الحفاظ على أثاث العقار.</p><p>عدم التسبب بالضجيج في الساعات المسائية.</p>',
       '<p><strong>سياسة الإلغاء للعقارات المؤجرة</strong></p><p><strong>المنصة:</strong> الجهة المشغلة لخدمة تأجير العقارات.</p>', $1, now())`,
    [ownerId],
  );

  // Customers and bookings through the lessor's API, oldest first: first, second, third.
  let day = 10;
  for (const guest of GUESTS) {
    const customer = await api("POST", "business/CustomerList/add", ownerToken, {
      username: guest.name,
      identity_residence: guest.identity,
      identity_type: "identity",
      nationality: guest.nationality,
      phone: guest.phone,
      city: "صقلية",
      country: "سعودية",
      type: "individual",
    });
    expect(customer.status, JSON.stringify(customer.body)).toBe(201);
    const tenantId = String((customer.body?.data as Json).user_ordinary_id);
    const quote = await api("POST", "business/reservation/CalculateTheReservationPrice", ownerToken, {
      reservation_source: "reception",
      status: "day",
      unit_ids: [unitId],
      from: plusDays(day),
      to: plusDays(day + 3),
      tax_rate: true,
    });
    expect(quote.status, JSON.stringify(quote.body)).toBe(200);
    const added = await api("POST", "business/reservation/add", ownerToken, {
      reservationPrice_id: (quote.body?.data as Json).reservation_price_id,
      user_ordinary_id: tenantId,
      escorts: 1,
      escorts_child: 0,
      payment_method: [{ id: cashId, amount: 200 }],
    });
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    const data = added.body?.data as Json;
    bookings[guest.key] = {
      id: String(data.id),
      code: String(data.unique_id),
      final: Number(data.final_price),
      tenantId,
    };
    day += 10;
    // Distinct creation times for the order checks.
    await new Promise((resolve) => setTimeout(resolve, 1100));
  }
  // A booking without a price shows "not shown" (as rows of the old system with a 0 price).
  await db.query("UPDATE reservations SET final_price = 0 WHERE id = $1", [bookings.third.id]);
  bookings.third.final = 0;

  const admin = await api("POST", "admin/login", "", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  adminToken = (admin.body?.data as { access_token: string }).access_token;
  expect(adminToken).toBeTruthy();
}

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  await seed();
});

test.afterAll(async () => {
  await db?.end();
});

test("list: cards, search by number and tenant, order, an expanded card", async ({ page }) => {
  await login(page, "/ar/bookings");
  const { first, second, third } = bookings;

  await test.step("cards with the status strip and the total or 'not shown'", async () => {
    await expect(page.getByRole("heading", { level: 1, name: "الحجوزات" })).toBeVisible();
    await expect(page.getByPlaceholder("البحث برقم الحجز أو اسم المستأجر")).toBeVisible();
    await expect.poll(() => cardIds(page)).toEqual([third.id, second.id, first.id]);
    const firstCard = card(page, first.id);
    await expect(firstCard).toContainText(`#${first.code}`);
    await expect(firstCard).toContainText("المستأجر: سالم السالم");
    await expect(firstCard.locator('[data-field="kind"]')).toHaveText("شقة");
    await expect(firstCard.locator("[data-status]")).toHaveText("مقبول");
    await expect(firstCard.locator('[data-amount="true"]')).toHaveText(`${amount(first.final)}SAR`);
    await expect(card(page, third.id).locator('[data-amount="none"]')).toHaveText("غير معروض");
    await snap(page, "bookings-list");
  });

  await test.step("search by booking number", async () => {
    const search = page.getByPlaceholder("البحث برقم الحجز أو اسم المستأجر");
    await search.fill(`#${second.code}`);
    await search.press("Enter");
    await page.waitForURL((url) => url.searchParams.get("q") === `#${second.code}`);
    await expect.poll(() => cardIds(page)).toEqual([second.id]);
    expect((await adminList(`search=${encodeURIComponent(`#${second.code}`)}`)).ids).toEqual([second.id]);
    await snap(page, "bookings-search-number");
  });

  await test.step("search by tenant name (the name the lessor saved)", async () => {
    const search = page.getByPlaceholder("البحث برقم الحجز أو اسم المستأجر");
    await search.fill("سالم");
    await search.press("Enter");
    await page.waitForURL((url) => url.searchParams.get("q") === "سالم");
    await expect.poll(() => cardIds(page)).toEqual([first.id]);
    expect((await adminList(`search=${encodeURIComponent("سالم")}`)).ids).toEqual([first.id]);
    await snap(page, "bookings-search-tenant");
  });

  await test.step("order: oldest first, then newest first again", async () => {
    await page.goto("/ar/bookings");
    await page.locator("select[data-sort]").selectOption("oldest");
    await page.waitForURL((url) => url.searchParams.get("sort") === "oldest");
    await expect.poll(() => cardIds(page)).toEqual([first.id, second.id, third.id]);
    expect((await adminList("sort=oldest")).ids).toEqual([first.id, second.id, third.id]);
    await snap(page, "bookings-sort-oldest");
    await page.locator("select[data-sort]").selectOption("latest");
    // The GET form sends every field: `?q=&sort=latest`.
    await page.waitForURL((url) => url.searchParams.get("sort") === "latest");
    await expect.poll(() => cardIds(page)).toEqual([third.id, second.id, first.id]);
    expect((await adminList("")).ids).toEqual([third.id, second.id, first.id]);
  });

  await test.step("expand a card: tenant, unit, payment and location boxes, the map", async () => {
    await freshMinute(page);
    const firstCard = card(page, first.id);
    await firstCard.locator(`a[data-expand="${first.id}"]`).click();
    await page.waitForURL((url) => url.searchParams.get("booking") === first.id);
    const body = firstCard.locator(`[data-expanded-body="${first.id}"]`);
    await expect(body).toBeVisible();
    for (const title of ["معلومات المستأجر", "معلومات الوحدة", "معلومات الدفع", "معلومات موقع العقار"]) {
      await expect(body.getByRole("heading", { name: title })).toBeVisible();
    }
    await expect(body.locator('[data-field="guest-name"]')).toContainText("سالم السالم");
    await expect(body.locator('[data-field="identity"]')).toContainText("12345678");
    await expect(body.locator('[data-field="nationality"]')).toContainText("سعودي");
    await expect(body.locator('[data-field="duration"]')).toContainText("3 أيام");
    await expect(body.locator('[data-field="check-in"]')).toContainText(plusDays(10));
    await expect(body.locator('[data-field="method"]')).toContainText("كاش");
    await expect(body.locator('[data-field="received"]')).toContainText("200");
    await expect(body.locator('[data-field="address"]')).toContainText("الرياض-شارع العليا-العليا");
    await expect(body).toContainText("الطابق 3");
    await expect(body).toContainText("12251");
    const map = body.locator('[data-map="true"]');
    await expect(map.locator("canvas")).toBeVisible();
    await page.waitForTimeout(1500); // tiles
    await firstCard.scrollIntoViewIfNeeded();
    await snap(page, "bookings-card-expanded");
    await map.locator("[data-enlarge-map]").click();
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
    await page.waitForTimeout(800);
    await snap(page, "bookings-map-enlarged", false);
    await page.evaluate(() => document.exitFullscreen());
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
  });
});

/**
 * The backend allows 60 requests a minute per account (ThrottlerModule). Every admin page render
 * makes about 7 (the sidebar badge counts, the list, the lookups) and these checks use the same
 * admin account, so a busy test is followed by a fresh minute.
 */
async function freshMinute(page: Page) {
  await page.waitForTimeout(61_000);
}

/** Opens the ⋮ menu of a card. */
async function openMenu(page: Page, id: string): Promise<Locator> {
  await card(page, id).locator('button[aria-haspopup="menu"]').click();
  const menu = card(page, id).getByRole("menu");
  await expect(menu).toBeVisible();
  return menu;
}

test("the ⋮ menu: cancel and delete a booking, checked in the database and the API", async ({ page }) => {
  await freshMinute(page);
  await login(page, "/ar/bookings");
  const { second } = bookings;
  const invoiceId = (await one<{ invoice_id: string }>("SELECT invoice_id FROM reservations WHERE id = $1", [second.id]))
    .invoice_id;
  expect(invoiceId).toBeTruthy();

  await test.step("the menu: details, cancel and delete (delete waits for a cancel)", async () => {
    const menu = await openMenu(page, second.id);
    await expect(menu.locator('[data-menu-item="details"]')).toHaveText("تفاصيل");
    await expect(menu.locator('[data-menu-item="details"]')).toHaveAttribute("href", `/ar/bookings/${second.id}`);
    await expect(menu.locator('[data-menu-item="cancel"]')).toContainText("إلغاء");
    await expect(menu.locator('[data-menu-item="cancel"]')).not.toHaveAttribute("aria-disabled", "true");
    await expect(menu.locator('[data-menu-item="delete"]')).toContainText("حذف");
    await expect(menu.locator('[data-menu-item="delete"]')).toHaveAttribute("aria-disabled", "true");
    await snap(page, "bookings-menu", false);
  });

  await test.step("cancel: the dialog, then the booking is cancelled", async () => {
    await card(page, second.id).locator('[data-menu-item="cancel"]').click();
    const dialog = page.locator('dialog[data-confirm="cancel"]');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("هل انت متأكد من الإلغاء ؟");
    await expect(dialog).toContainText("لا يمكنك استعادة هذا الحجز بعد إلغائه!");
    await snap(page, "bookings-cancel-dialog", false);
    await dialog.locator('[data-confirm-button="cancel"]').click();
    await expect(dialog).toBeHidden();
    await expect(card(page, second.id).locator("[data-status]")).toHaveText("ملغي");
    await snap(page, "bookings-cancelled");

    const row = await one<{ status: string; deleted_at: Date | null }>(
      "SELECT status, deleted_at FROM reservations WHERE id = $1",
      [second.id],
    );
    expect(row).toEqual({ status: "cancel", deleted_at: null });
    expect(num((await one("SELECT count(*) AS n FROM reserved_units WHERE reservation_id = $1", [second.id])).n)).toBe(0);
    // The booking's invoice is returned with a credit note (no refund lines: the admin path).
    expect(
      num((await one("SELECT count(*) AS n FROM creditor_e_invoices WHERE electronic_invoice_id = $1", [invoiceId])).n),
    ).toBe(1);
    expect(
      (await one<{ have_returned: boolean }>("SELECT have_returned FROM electronic_invoices WHERE id = $1", [invoiceId]))
        .have_returned,
    ).toBe(true);
    expect(
      num((await one("SELECT count(*) AS n FROM notifications WHERE user_id = $1", [second.tenantId])).n),
    ).toBeGreaterThan(0);
    const shown = await api("GET", `admin/reservation/${second.id}`, adminToken);
    expect((shown.body?.data as Json).status).toBe("cancel");
    // The other bookings are untouched.
    expect((await one<{ status: string }>("SELECT status FROM reservations WHERE id = $1", [bookings.first.id])).status).toBe(
      "accept",
    );
  });

  await test.step("delete: the dialog, then the cancelled booking is gone (soft delete)", async () => {
    const menu = await openMenu(page, second.id);
    await expect(menu.locator('[data-menu-item="cancel"]')).toHaveAttribute("aria-disabled", "true");
    await expect(menu.locator('[data-menu-item="delete"]')).not.toHaveAttribute("aria-disabled", "true");
    await menu.locator('[data-menu-item="delete"]').click();
    const dialog = page.locator('dialog[data-confirm="delete"]');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("هل أنت متأكد من الحذف؟");
    await expect(dialog).toContainText("لا يمكنك استعادة هذا الحجز بعد حذفه!");
    await snap(page, "bookings-delete-dialog", false);
    await dialog.locator('[data-confirm-button="delete"]').click();
    await expect(dialog).toBeHidden();
    await expect(card(page, second.id)).toHaveCount(0);
    await expect.poll(() => cardIds(page)).toEqual([bookings.third.id, bookings.first.id]);
    await snap(page, "bookings-after-delete");

    const row = await one<{ status: string; deleted_at: Date | null }>(
      "SELECT status, deleted_at FROM reservations WHERE id = $1",
      [second.id],
    );
    expect(row.status).toBe("cancel");
    expect(row.deleted_at).not.toBeNull();
    expect((await api("GET", `admin/reservation/${second.id}`, adminToken)).status).toBe(404);
    expect((await adminList("")).ids).toEqual([bookings.third.id, bookings.first.id]);
  });
});

test("the booking page and its print", async ({ page }) => {
  const { first } = bookings;
  await freshMinute(page);
  await login(page, "/ar/bookings");

  await test.step("open it from the ⋮ menu", async () => {
    const menu = await openMenu(page, first.id);
    await menu.locator('[data-menu-item="details"]').click();
    await page.waitForURL((url) => url.pathname === `/ar/bookings/${first.id}`);
  });

  const article = page.locator(`[data-booking-page="${first.id}"]`);
  await test.step("header, parties, unit, period, features, rent table, money, terms", async () => {
    await expect(page.getByRole("heading", { level: 1, name: "الحجوزات" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "الحجوزات", exact: true })).toContainText("تفاصيل الحجز");
    await expect(page.getByRole("button", { name: "طباعة" })).toBeVisible();
    await expect(article.locator("#booking-number")).toHaveText(`#${first.code}`);
    await expect(article.locator(`svg[data-qr="${first.code}"]`)).toBeVisible();
    const lessor = article.locator('[data-party="lessor"]');
    await expect(lessor).toContainText("وائل الديري");
    await expect(lessor.locator('[data-field="commercial-register"]')).toContainText("11111111");
    await expect(lessor.locator('[data-field="tax-number"]')).toContainText("741");
    const tenant = article.locator('[data-party="guest"]');
    await expect(tenant).toContainText("سالم السالم");
    await expect(tenant.locator('[data-field="identity"]')).toContainText("12345678");
    await expect(tenant.locator('[data-field="nationality"]')).toContainText("سعودي");
    await expect(article.locator('[data-field="unit-number"]')).toContainText("9");
    await expect(article.locator('[data-field="check-in"]')).toHaveText(plusDays(10));
    await expect(article.locator('[data-field="check-out"]')).toHaveText(plusDays(13));
    await expect(article.locator('[data-field="days"]')).toHaveText("3 أيام");
    await expect(article.locator("[data-features]")).toContainText("واي فاي");
    await expect(article.locator("[data-features]")).toContainText("موقف سيارات");
    await expect(article.locator("[data-rent-line]").first()).toBeVisible();
    await expect(article.locator('[data-field="final"]')).toHaveText(amount(first.final));
    await expect(article.locator('[data-field="received"]')).toContainText("200");
    await expect(article).toContainText("الضريبة 15%");
    await expect(article).toContainText("سياسة الإلغاء للعقارات المؤجرة");
    await expect(article).toContainText("الحفاظ على أثاث العقار.");
    // Same booking through the admin API.
    const shown = (await api("GET", `admin/reservation/${first.id}`, adminToken)).body?.data as Json;
    expect(Number(shown.final_price)).toBe(first.final);
    expect((shown.customer as Json).identity_residence).toBe("12345678");
    await snap(page, "booking-page");
  });

  await test.step("print: only the booking card, on a clean page", async () => {
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("main header").first()).toBeHidden();
    await expect(page.getByRole("button", { name: "طباعة" })).toBeHidden();
    await expect(page.locator("header.sticky")).toBeHidden();
    await expect(article).toBeVisible();
    await expect(article.locator(`svg[data-qr="${first.code}"]`)).toBeVisible();
    await snap(page, "booking-print-media");
    await page.pdf({ path: path.join(SHOTS, "booking-print.pdf"), format: "A4", printBackground: true });
    await page.emulateMedia({ media: "screen" });
    // The button prints the page.
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => {
        (window as unknown as { printed: number }).printed += 1;
      };
    });
    await page.getByRole("button", { name: "طباعة" }).click();
    expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
  });

  await test.step("English list", async () => {
    await page.goto("/en/bookings");
    await expect(page.getByRole("heading", { level: 1, name: "Bookings" })).toBeVisible();
    await expect(card(page, first.id).locator("[data-status]")).toHaveText("Accepted");
    await snap(page, "bookings-list-en");
  });
});
