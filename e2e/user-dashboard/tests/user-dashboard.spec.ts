import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The ordinary user's dashboard ("مساحة الافراد") against the real backend and web app, in
 * Arabic (and a little English), desktop 1440 px and phone 390 px:
 * 1. shell: /account opens "حجوزاتي"; sidebar entries in the design's order; top bar;
 * 2. حجوزاتي: cards with status strips, search (number, property), status filter, top bar
 *    search, expanded card, ⋮ menu, details page (printable), cancel now (DB: status cancel),
 *    a confirmed booking asks for a cancellation request with a reason (DB: request row), a past
 *    booking cannot be cancelled; another user's booking is never listed and its page is 404;
 * 3. تقييماتي: the user's reviews only, columns menu, search, pages;
 * 4. معلومات شخصية: view, edit dialog checks, save (DB), an e-mail of another account refused;
 * 5. تسجيل الدخول والامان: password set with the old one left empty (DB), wrong old password,
 *    change with the old one (e-mail + password login works); phone change with a code (wrong
 *    code refused, OTP accepted, DB, the new phone logs in);
 * 6. معلومات الموقع: national address checks and save (DB); اشعارات: read-only text (With U);
 * 7. تعطيل الحساب: cancel, confirm -> logged out (DB deleted_at, the phone cannot log in);
 * 8. another user signed in sees only their own data (UI and API);
 * 9. phone width (390 px) and English.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const WRONG_CODE = OTP === "1111" ? "2222" : "1111";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
// One account per role: the API allows 60 calls a minute per account.
const USER_PHONE = `05${STAMP}11`;
const OTHER_PHONE = `05${STAMP}22`;
const STOP_PHONE = `05${STAMP}33`;
const NEW_PHONE = `05${STAMP}44`;
const LESSOR_PHONE = `05${STAMP}55`;
// The settings pages use their own account (phone changes to NEW_PHONE).
const PROFILE_PHONE = `05${STAMP}66`;
const EMAIL = `salem${STAMP}@example.com`;
const OTHER_EMAIL = `other${STAMP}@example.com`;
const PROPERTY = `فيلا الورود ${STAMP}`;
const UNIT = `شقة سكنية ${STAMP}`;
const UNIT2 = `شقة سكنية كسوة ديلوكس ${STAMP}`;

type Json = Record<string, unknown>;

let db: Client;
const ids = {
  user: "",
  profile: "",
  other: "",
  lessor: "",
  property: "",
  unit: "",
  unit2: "",
};
const bookings: Record<string, { id: string; code: string }> = {};

async function api(method: string, route: string, body?: unknown, bearer = "") {
  const res = await fetch(`${API}/api/v1/${route}`, {
    method,
    headers: {
      "content-type": "application/json",
      lang: "ar",
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as { data?: unknown; message?: string } | null;
  return { status: res.status, body: json };
}

async function ordinaryToken(phone: string): Promise<string> {
  const sent = await api("POST", "ordinaries/login", { phone, type_message: "sms" });
  expect([200, 201], JSON.stringify(sent.body)).toContain(sent.status);
  const checked = await api("POST", "ordinaries/checkCode", { phone, code: OTP });
  const access = (checked.body?.data as { access_token?: string } | undefined)?.access_token;
  expect(access, JSON.stringify(checked.body)).toBeTruthy();
  return String(access);
}

async function businessToken(phone: string): Promise<string> {
  const sent = await api("POST", "business/login", { phone, type_message: "sms" });
  expect([200, 201]).toContain(sent.status);
  const checked = await api("POST", "business/checkCode", { phone, code: OTP });
  const access = (checked.body?.data as { access_token?: string } | undefined)?.access_token;
  expect(access).toBeTruthy();
  return String(access);
}

const subOf = (jwt: string) =>
  String(
    (JSON.parse(Buffer.from(jwt.split(".")[1] ?? "", "base64url").toString()) as { sub: string })
      .sub,
  );

async function rows(sql: string, params: unknown[] = []) {
  return (await db.query(sql, params)).rows as Json[];
}
async function one(sql: string, params: unknown[] = []) {
  const found = await rows(sql, params);
  expect(found, sql).toHaveLength(1);
  return found[0] as Json;
}

/* ---------- page helpers ---------- */

let shot = 0;
async function snap(page: Page, name: string) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: true,
  });
}

const A = "/ar/account";
const nav = (page: Page) => page.getByRole("navigation", { name: "قائمة مساحة الافراد" });
const card = (page: Page, key: string) => page.locator(`li[data-booking="${bookings[key]!.id}"]`);
const cards = (page: Page) => page.locator("li[data-booking]");
const reviewRows = (page: Page) => page.locator("tbody tr[data-review-row]");

async function login(page: Page, phone: string, nextPath = `${A}/bookings`) {
  await page.goto(`/ar/login?next=${encodeURIComponent(nextPath)}`);
  await page.getByLabel("مستخدم").check();
  await page.locator("#phone").fill(phone);
  await page.getByRole("button", { name: "أرسل الرمز" }).click();
  await page.locator("#code").fill(OTP);
  await page.getByRole("button", { name: "تحقق ودخول" }).click();
  await page.waitForURL((url) => url.pathname === nextPath);
}

async function openMenu(page: Page, key: string) {
  await card(page, key).locator("[data-booking-menu]").click();
  return card(page, key).getByRole("menu");
}

async function searchBookings(page: Page, text: string) {
  await page.locator("#my-bookings-search").fill(text);
  await page.locator("#my-bookings-search").press("Enter");
  await page.waitForURL((url) => url.searchParams.get("q") === text);
}

/* ---------- seeds ---------- */

async function seedLessor() {
  const token = await businessToken(LESSOR_PHONE);
  ids.lessor = subOf(token);
  await db.query(
    `UPDATE users SET username = $2, company_name = $3, commercial_registration_no = '1111111111',
       tax_number = '300000000000003' WHERE id = $1`,
    [ids.lessor, "وائل الديري", "وائل الديري"],
  );
  await db.query(
    `INSERT INTO terms_conditions_users (id, user_id, conditions, cancellation_policy, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $3, now())`,
    [
      ids.lessor,
      "<p>الحفاظ على أثاث العقار.</p><p>عدم التسبب بالضجيج في الساعات المسائية.</p>",
      "<p><strong>سياسة الإلغاء للعقارات المؤجرة</strong></p><p>الإلغاء مجاني قبل موعد الحجز.</p>",
    ],
  );
  ids.property = String(
    (
      await one(
        `INSERT INTO properties (id, name, is_complete, user_id, updated_at)
         VALUES (gen_random_uuid(), $1, true, $2, now()) RETURNING id`,
        [PROPERTY, ids.lessor],
      )
    ).id,
  );
  await db.query(
    `INSERT INTO property_locations (id, property_id, street, neighborhood, building, zip_code, lat, lng, updated_at)
     VALUES (gen_random_uuid(), $1, 'شارع العليا', 'العليا', 'الطابق 3', '12251', '24.7136', '46.6753', now())`,
    [ids.property],
  );
  const unit = async (title: string, num: string) =>
    String(
      (
        await one(
          `INSERT INTO units (id, property_id, title, status, reservation_type, is_complete, num_person_guest,
             num_unit, reservation_status, updated_at)
           VALUES (gen_random_uuid(), $1, $2, 'active', 'auto', true, 2, $3, 'available', now()) RETURNING id`,
          [ids.property, title, num],
        )
      ).id,
    );
  ids.unit = await unit(UNIT, "9");
  ids.unit2 = await unit(UNIT2, "10");
}

/** A booking of `tenant` (WithU unless said), `from` / `to` in days from today. */
async function seedBooking(
  key: string,
  tenant: string,
  o: { status: string; from: number; to: number; total: number; source?: string; minutesAgo: number; unit?: string },
) {
  const days = o.to - o.from;
  const tax = Math.round(o.total * 0.15);
  const final = o.total + tax;
  const received = o.status === "accept" ? final : 0;
  const booking = await one(
    `INSERT INTO reservations (id, user_id, user_ordinary_id, property_id, reservation_source, rent_type, num_days,
       status, total_price, state_tax, state_tax_amount, final_price, received_amount, remaining_amount,
       "from", "to", created_at, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, 'day', $5, $6, $7, 15, $8, $9, $10, $11,
       (current_date + $12::int) + time '14:00', (current_date + $13::int) + time '12:00',
       now() - make_interval(mins => $14), now())
     RETURNING id, unique_id`,
    [
      ids.lessor,
      tenant,
      ids.property,
      o.source ?? "with_u",
      days,
      o.status,
      o.total,
      tax,
      final,
      received,
      final - received,
      o.from,
      o.to,
      o.minutesAgo,
    ],
  );
  await db.query(
    `INSERT INTO reserved_units (id, reservation_id, unit_id, "from", "to", updated_at)
     VALUES (gen_random_uuid(), $1, $2, (current_date + $3::int) + time '14:00', (current_date + $4::int) + time '12:00', now())`,
    [booking.id, o.unit ?? ids.unit, o.from, o.to],
  );
  bookings[key] = { id: String(booking.id), code: String(booking.unique_id) };
}

async function seedReview(tenant: string, unitId: string, reason: string, scores: number[], minutesAgo: number) {
  const [cleanliness, accuracy, checkIn, communication, value] = scores as [number, number, number, number, number];
  const rating = (cleanliness + accuracy + checkIn + communication + value) / 5;
  return one(
    `INSERT INTO unit_reviews (id, unit_id, user_ordinary_id, reason, rating, cleanliness, accuracy, check_in,
       communication, value, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, now() - make_interval(mins => $10),
       now() - make_interval(mins => $10)) RETURNING id, unique_id`,
    [unitId, tenant, reason, rating, cleanliness, accuracy, checkIn, communication, value, minutesAgo],
  );
}

const profileRow = () => one(`SELECT * FROM user_ordinaries WHERE id = $1`, [ids.profile]);

/** The API allows 60 calls a minute per account: let the user's budget fill up again. */
const freshBudget = (page: Page) => page.waitForTimeout(61_000);

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
  await db.connect();
  await seedLessor();
  // The other user: their own booking and review, never shown to the first user.
  const otherToken = await ordinaryToken(OTHER_PHONE);
  ids.other = subOf(otherToken);
  await db.query(`UPDATE user_ordinaries SET username = $2, email = $3 WHERE id = $1`, [
    ids.other,
    `مستخدم آخر ${STAMP}`,
    OTHER_EMAIL,
  ]);
  await seedBooking("other", ids.other, { status: "accept", from: 20, to: 22, total: 999, minutesAgo: 1 });
  await seedReview(ids.other, ids.unit, `تقييم مستخدم آخر ${STAMP}`, [1, 1, 1, 1, 1], 1);
});

test.afterAll(async () => {
  await db?.end();
});

test("shell and حجوزاتي: list, search, filter, expand, menu, details, cancel and cancellation request", async ({
  page,
}) => {
  test.setTimeout(600_000);
  // First sign-in creates the account; then its bookings are seeded.
  await login(page, USER_PHONE);
  ids.user = String(
    (await one(`SELECT id FROM user_ordinaries WHERE phone = $1`, [USER_PHONE])).id,
  );
  await db.query(`UPDATE user_ordinaries SET username = $2 WHERE id = $1`, [ids.user, "سالم السالم"]);
  await seedBooking("past", ids.user, { status: "accept", from: -10, to: -8, total: 200, minutesAgo: 50 });
  await seedBooking("paying", ids.user, { status: "payment_pending", from: 50, to: 52, total: 200, minutesAgo: 40, unit: ids.unit2 });
  await seedBooking("confirmed", ids.user, { status: "accept", from: 40, to: 57, total: 200, minutesAgo: 30 });
  await seedBooking("cancelled", ids.user, { status: "cancel", from: 60, to: 61, total: 200, minutesAgo: 20 });
  await seedBooking("pending", ids.user, { status: "pending", from: 30, to: 32, total: 200, minutesAgo: 10, unit: ids.unit2 });

  // /account opens the bookings.
  await page.goto(A);
  await page.waitForURL((url) => url.pathname === `${A}/bookings`);
  await expect(page.getByRole("heading", { level: 1, name: "حجوزاتي" })).toBeVisible();

  // Sidebar (design order) and top bar.
  const sidebar = nav(page);
  await expect(sidebar.locator("a")).toHaveText([
    "حجوزاتي",
    "تقييماتي",
    "معلومات شخصية",
    "تسجيل الدخول والامان",
    "معلومات الموقع",
    "اشعارات",
  ]);
  await expect(sidebar.locator('[data-nav-section]')).toHaveText("اعدادات الحساب");
  await expect(sidebar.getByRole("link", { name: "حجوزاتي" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator('[data-testid="workspace-card"]').first()).toContainText("مساحة الافراد");
  await expect(page.locator('[data-testid="workspace-card"]').first()).toContainText("إدارة الافراد");
  const header = page.locator("header").first();
  await expect(header).toContainText("لوحة التحكم");
  await expect(page.locator("#account-search")).toHaveAttribute("placeholder", "بحث...");
  await expect(header.locator("kbd")).toHaveText("Ctrl K");
  await expect(page.locator('[data-topbar="notifications"]')).toBeVisible();
  await expect(page.locator('[data-topbar="chat"]')).toBeVisible();

  // Five cards, newest first; the other user's booking is not there.
  await expect(cards(page)).toHaveCount(5);
  await expect(page.locator("main")).not.toContainText(bookings.other!.code);
  for (const [key, status] of [
    ["pending", "pending"],
    ["cancelled", "cancel"],
    ["confirmed", "accept"],
    ["paying", "payment_pending"],
    ["past", "accept"],
  ] as const) {
    await expect(card(page, key).locator("[data-status]")).toHaveAttribute("data-status", status);
    await expect(card(page, key)).toContainText(`#${bookings[key]!.code}`);
    await expect(card(page, key)).toContainText("سالم السالم");
  }
  await expect(card(page, "confirmed").locator("[data-amount]")).toHaveText("230 ر.س");
  await expect(card(page, "confirmed")).toContainText(UNIT);
  await snap(page, "design-bookings-list");

  // Search by booking number, by property name; the status filter; the top bar search.
  await searchBookings(page, `#${bookings.confirmed!.code}`);
  await expect(cards(page)).toHaveCount(1);
  await expect(card(page, "confirmed")).toBeVisible();
  await snap(page, "bookings-search-number");
  await searchBookings(page, UNIT2);
  await expect(cards(page)).toHaveCount(2);
  await searchBookings(page, "لا يوجد حجز بهذا الاسم");
  await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد حجوزات مطابقة");
  await page.goto(`${A}/bookings`);
  await page.locator("#my-bookings-status").selectOption("pending");
  await page.waitForURL((url) => url.searchParams.get("status") === "pending");
  await expect(cards(page)).toHaveCount(1);
  await expect(card(page, "pending")).toBeVisible();
  await snap(page, "bookings-status-filter");
  await page.locator("#account-search").fill(bookings.paying!.code);
  await page.locator("#account-search").press("Enter");
  await page.waitForURL((url) => url.searchParams.get("q") === bookings.paying!.code);
  await expect(cards(page)).toHaveCount(1);
  await expect(card(page, "paying")).toBeVisible();

  // Expanded card (design 01): guest, unit, payment and location boxes.
  await page.goto(`${A}/bookings`);
  await card(page, "confirmed").locator("a[aria-expanded]").click();
  await page.waitForURL((url) => url.searchParams.get("booking") === bookings.confirmed!.id);
  const body = card(page, "confirmed").locator("[data-expanded-body]");
  await expect(body).toContainText("معلومات المستأجر");
  await expect(body).toContainText("معلومات الوحدة");
  await expect(body).toContainText("معلومات الدفع");
  await expect(body).toContainText("معلومات موقع العقار");
  await expect(body).toContainText(PROPERTY);
  await expect(body).toContainText("12251");
  await expect(body.locator('[data-field="remaining"]')).toContainText("0 ر.س");
  await snap(page, "design-bookings-expanded");

  // ⋮ menu: details + cancel; a past booking has no cancel.
  let menu = await openMenu(page, "confirmed");
  await expect(menu.locator("[data-action]")).toHaveText(["تفاصيل", "الغاء"]);
  await snap(page, "design-bookings-menu");
  await page.keyboard.press("Escape");
  menu = await openMenu(page, "past");
  await expect(menu.locator("[data-action]")).toHaveText(["تفاصيل"]);
  await page.keyboard.press("Escape");

  // Details page (design 03), printable.
  menu = await openMenu(page, "confirmed");
  await menu.locator('[data-action="details"]').click();
  await page.waitForURL((url) => url.pathname === `${A}/bookings/${bookings.confirmed!.id}`);
  const details = page.locator(`[data-booking-page="${bookings.confirmed!.id}"]`);
  await expect(details.locator("#booking-number")).toHaveText(`#${bookings.confirmed!.code}`);
  await expect(details.locator('[data-party="lessor"]')).toContainText("وائل الديري");
  await expect(details.locator('[data-party="guest"]')).toContainText("سالم السالم");
  await expect(details).toContainText(UNIT);
  await expect(details).toContainText("سياسة الإلغاء للعقارات المؤجرة");
  await expect(page.getByRole("button", { name: "طباعة" })).toBeVisible();
  await expect(page.locator("main nav")).toContainText("تفاصيل الحجز");
  await snap(page, "design-booking-details");

  // Another user's booking: not found.
  const foreign = await page.goto(`${A}/bookings/${bookings.other!.id}`);
  expect(foreign?.status()).toBe(404);
  await snap(page, "bookings-foreign-404");

  // Cancel a waiting booking now (design 02): asks first, then the status is "cancel".
  await page.goto(`${A}/bookings`);
  menu = await openMenu(page, "pending");
  await menu.locator('[data-action="cancel"]').click();
  const dialog = page.locator('dialog[data-confirm="cancel"]');
  await expect(dialog).toHaveAttribute("data-cancel-mode", "now");
  await expect(dialog.getByRole("heading")).toHaveText("هل انت متأكد من الإلغاء ؟");
  await expect(dialog).toContainText("لا يمكنك استعادة هذا الحجز بعد إلغائه!");
  await snap(page, "design-bookings-cancel-dialog");
  await dialog.getByRole("button", { name: "إلغاء", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect((await one(`SELECT status FROM reservations WHERE id = $1`, [bookings.pending!.id])).status).toBe(
    "pending",
  );
  menu = await openMenu(page, "pending");
  await menu.locator('[data-action="cancel"]').click();
  await dialog.locator('[data-confirm-button="cancel"]').click();
  await expect(dialog).toBeHidden();
  await expect(card(page, "pending").locator("[data-status]")).toHaveAttribute("data-status", "cancel");
  expect((await one(`SELECT status FROM reservations WHERE id = $1`, [bookings.pending!.id])).status).toBe(
    "cancel",
  );
  await snap(page, "bookings-cancelled");

  // A confirmed WithU booking: the backend wants a cancellation request with a reason.
  menu = await openMenu(page, "confirmed");
  await menu.locator('[data-action="cancel"]').click();
  await expect(dialog).toHaveAttribute("data-cancel-mode", "request");
  await dialog.locator('[data-confirm-button="cancel"]').click();
  await expect(dialog.getByRole("alert")).toHaveText("اكتب سبب الإلغاء.");
  await dialog.locator("#cancel-reason").fill("تغيرت خطة السفر");
  await snap(page, "bookings-cancel-request");
  await dialog.locator('[data-confirm-button="cancel"]').click();
  await expect(dialog.getByRole("heading")).toHaveText("تم إرسال طلب الإلغاء");
  const request = await one(
    `SELECT reason, status, requester_id FROM cancellation_requests WHERE reservation_id = $1`,
    [bookings.confirmed!.id],
  );
  expect(request).toMatchObject({ reason: "تغيرت خطة السفر", status: "pending", requester_id: ids.user });
  expect((await one(`SELECT status FROM reservations WHERE id = $1`, [bookings.confirmed!.id])).status).toBe(
    "accept",
  );
  await snap(page, "bookings-cancel-request-sent");
  await dialog.getByRole("button", { name: "إغلاق", exact: true }).last().click();
  // Asking twice: the backend's refusal is shown.
  menu = await openMenu(page, "confirmed");
  await menu.locator('[data-action="cancel"]').click();
  await dialog.locator("#cancel-reason").fill("مرة أخرى");
  await dialog.locator('[data-confirm-button="cancel"]').click();
  await expect(dialog.getByRole("alert")).toHaveText("أرسلت طلب إلغاء لهذا الحجز من قبل.");
  await dialog.getByRole("button", { name: "إلغاء", exact: true }).click();
});

test("تقييماتي: own reviews only, columns, search", async ({ page }) => {
  await seedReview(ids.user, ids.unit2, "عقار مميز", [3, 3, 3, 3, 3], 40);
  await seedReview(ids.user, ids.unit2, "إقامة جيدة", [4, 5, 4, 4.5, 4], 30);
  await seedReview(ids.user, ids.unit, "نظيف وهادئ", [5, 5, 5, 5, 5], 20);
  const last = await seedReview(ids.user, ids.unit, "الموقع ممتاز", [2, 3, 4, 5, 1], 10);
  await login(page, USER_PHONE, `${A}/reviews`);
  await expect(page.getByRole("heading", { level: 1, name: "التقييمات" })).toBeVisible();
  await expect(nav(page).getByRole("link", { name: "تقييماتي" })).toHaveAttribute("aria-current", "page");
  await expect(reviewRows(page)).toHaveCount(4);
  await expect(page.locator("[data-list-total]")).toHaveText("4 تقييمات");
  await expect(page.locator("[data-list-shown]")).toHaveText("عرض 4 من أصل 4 تقييمات");
  await expect(page.locator("tbody")).not.toContainText(`تقييم مستخدم آخر ${STAMP}`);
  await expect(page.locator("thead th")).toHaveText([
    "المعرف",
    "الوحدة",
    "الوصف",
    "التاريخ",
    "التقييم",
    "النظافة",
    "الدقة",
    "تسجيل الوصول",
    "التواصل",
    "القيمة",
  ]);
  const newest = page.locator(`tr[data-review-row="${last.id}"]`);
  await expect(newest.locator('[data-col="unit"]')).toHaveText(UNIT);
  await expect(newest.locator('[data-col="text"]')).toHaveText("الموقع ممتاز");
  await expect(newest.locator('[data-col="cleanliness"]')).toHaveText("2");
  await expect(newest.locator('[data-col="value"]')).toHaveText("1");
  await expect(newest.locator('[data-col="rating"]')).toHaveText("3");
  await snap(page, "design-reviews");

  // Columns: hide "القيمة" and "الوحدة".
  for (const column of ["value", "unit"]) {
    await page.locator('[data-dropdown="columns"] > summary').click();
    await page.locator(`[data-dropdown="columns"] [data-column="${column}"]`).click();
    await page.waitForURL((url) => (url.searchParams.get("hide") ?? "").includes(column));
  }
  await expect(page.locator('thead th[data-col="value"]')).toHaveCount(0);
  await expect(page.locator('thead th[data-col="unit"]')).toHaveCount(0);
  await page.locator('[data-dropdown="columns"] > summary').click();
  await snap(page, "reviews-columns");
  await page.locator('[data-dropdown="columns"] > summary').click();

  // Search (unit title / text), the hidden columns stay hidden.
  await page.locator("#my-reviews-search").fill("نظيف");
  await page.locator("#my-reviews-search").press("Enter");
  await page.waitForURL((url) => url.searchParams.get("search") === "نظيف");
  await expect(reviewRows(page)).toHaveCount(1);
  await expect(page.locator('thead th[data-col="value"]')).toHaveCount(0);
  await page.goto(`${A}/reviews?search=${encodeURIComponent(UNIT2)}`);
  await expect(reviewRows(page)).toHaveCount(2);
  await page.goto(`${A}/reviews?search=${encodeURIComponent(`تقييم مستخدم آخر ${STAMP}`)}`);
  await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد تقييمات مطابقة");
  await snap(page, "reviews-search-empty");
});

test("معلومات شخصية: view, edit checks, save, a taken e-mail", async ({ page }) => {
  await login(page, PROFILE_PHONE, `${A}/settings/personal`);
  ids.profile = String(
    (await one(`SELECT id FROM user_ordinaries WHERE phone = $1`, [PROFILE_PHONE])).id,
  );
  await expect(page.locator('[data-personal-info] [data-field="name"]')).toHaveText("-");
  await db.query(`UPDATE user_ordinaries SET username = $2 WHERE id = $1`, [ids.profile, "سالم السالم"]);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "معلومات شخصية" })).toBeVisible();
  await expect(page.locator('[data-personal-info] [data-field="name"]')).toHaveText("سالم السالم");
  await expect(page.locator('[data-personal-info] [data-field="phone"]')).toContainText(PROFILE_PHONE);

  await page.locator('[data-action="edit-profile"]').click();
  const dialog = page.locator('[data-dialog="edit-profile"]');
  await expect(dialog.getByRole("heading", { name: "تعديل المعلومات" })).toBeVisible();
  await expect(dialog).toContainText("تعديل بيانات الملف الشخصي");
  await expect(dialog.locator("#profile-name")).toHaveValue("سالم السالم");
  await expect(dialog.locator("#profile-phone")).toBeDisabled();
  await expect(dialog.locator("#profile-phone")).toHaveValue(PROFILE_PHONE);
  await snap(page, "design-personal-edit");

  // Checks: the name is needed; e-mail format.
  await dialog.locator("#profile-name").fill("");
  await dialog.locator("#profile-email").fill("not-an-email");
  await dialog.locator("[data-save-profile]").click();
  await expect(dialog.locator("#profile-name-error")).toHaveText("هذا الحقل مطلوب.");
  await expect(dialog.locator("#profile-email-error")).toHaveText("أدخل بريدًا إلكترونيًا صحيحًا.");
  await snap(page, "personal-edit-errors");

  // Another account's e-mail: the backend refuses it and says why.
  await dialog.locator("#profile-name").fill("سالم السالم");
  await dialog.locator("#profile-email").fill(OTHER_EMAIL);
  await dialog.locator("[data-save-profile]").click();
  await expect(dialog.locator('[data-form-error="backend"]')).toContainText(
    "قيمة البريد الالكتروني مُستخدمة من قبل",
  );
  await expect(dialog.locator("#profile-email")).toHaveValue(OTHER_EMAIL);
  await snap(page, "personal-edit-email-taken");
  expect((await profileRow()).email).toBeNull();

  // Save everything.
  await dialog.locator("#profile-name").fill("سالم عبدالله السالم");
  await dialog.locator("#profile-email").fill(EMAIL);
  await dialog.locator("#profile-type").selectOption("individual");
  await dialog.locator("#profile-identityType").selectOption("identity");
  await dialog.locator("#profile-identityNumber").fill(`11${STAMP}`);
  await dialog.locator("#profile-birthDate").fill("1995-05-10");
  await dialog.locator("#profile-nationality").fill("سعودي");
  await dialog.locator("[data-save-profile]").click();
  await page.waitForURL((url) => url.searchParams.get("notice") === "saved");
  await expect(page.locator('[data-notice="saved"]')).toHaveText("تم حفظ التغييرات.");
  const info = page.locator("[data-personal-info]");
  await expect(info.locator('[data-field="name"]')).toHaveText("سالم عبدالله السالم");
  await expect(info.locator('[data-field="type"]')).toContainText("فرد");
  await expect(info.locator('[data-field="email"]')).toContainText(EMAIL);
  await expect(info.locator('[data-field="identityType"]')).toContainText("هوية");
  await expect(info.locator('[data-field="identityNumber"]')).toContainText(`11${STAMP}`);
  await expect(info.locator('[data-field="birthDate"]')).toContainText("10/05/1995");
  await expect(info.locator('[data-field="nationality"]')).toContainText("سعودي");
  const saved = await profileRow();
  expect(saved).toMatchObject({
    username: "سالم عبدالله السالم",
    email: EMAIL,
    type: "individual",
    identity_type: "identity",
    identity_residence: `11${STAMP}`,
    nationality: "سعودي",
    phone: PROFILE_PHONE,
  });
  expect(new Date(saved.date_of_birth as string).toISOString().slice(0, 10)).toMatch(/1995-05-(09|10)/);
  await snap(page, "design-personal-info");
});

test("تسجيل الدخول والامان: password (old empty, wrong, right) and phone change with a code", async ({ page }) => {
  test.setTimeout(400_000);
  await login(page, PROFILE_PHONE, `${A}/settings/security`);
  await expect(page.getByRole("heading", { level: 1, name: "تسجيل الدخول والامان" })).toBeVisible();
  await expect(page.locator('[data-security="password"]')).toContainText("لم تُعيَّن كلمة مرور بعد");
  await expect(page.locator("[data-current-phone]")).toHaveAttribute("data-current-phone", PROFILE_PHONE);
  await snap(page, "security-before");

  // Password dialog (design 00): checks, then set with the old one left empty.
  await page.locator('[data-action="update-password"]').click();
  const pw = page.locator('[data-dialog="password"]');
  await expect(pw.getByRole("heading", { name: "تعديل كلمة المرور" })).toBeVisible();
  await expect(pw).toContainText("إذا لم تكن لديك كلمة مرور من قبل، اتركها فارغة");
  await snap(page, "design-security-password-dialog");
  await pw.locator("#password-newPassword").fill("short");
  await pw.locator("#password-confirmPassword").fill("other");
  await pw.locator("[data-save-password]").click();
  await expect(pw.locator("#password-newPassword-error")).toHaveText("كلمة المرور 8 أحرف على الأقل.");
  await expect(pw.locator("#password-confirmPassword-error")).toHaveText("كلمتا المرور غير متطابقتين.");
  await pw.locator("#password-newPassword").fill("first-pass-1");
  await pw.locator("#password-confirmPassword").fill("first-pass-1");
  await pw.getByRole("button", { name: "إظهار كلمة المرور" }).nth(1).click();
  await expect(pw.locator("#password-newPassword")).toHaveAttribute("type", "text");
  await pw.locator("[data-save-password]").click();
  await page.waitForURL((url) => url.searchParams.get("notice") === "password_updated");
  await expect(page.locator('[data-notice="password_updated"]')).toHaveText("تم تحديث كلمة المرور.");
  let row = await profileRow();
  expect(row.password).toBeTruthy();
  expect(row.last_update_password).not.toBeNull();
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date());
  await expect(page.locator('[data-security="password"]')).toContainText(`اخر تحديث منذ : ${day}`);
  await snap(page, "design-security");

  // Now it has a password: a wrong old one is refused, the right one works.
  await page.locator('[data-action="update-password"]').click();
  await pw.locator("#password-oldPassword").fill("wrong-pass-9");
  await pw.locator("#password-newPassword").fill("second-pass-2");
  await pw.locator("#password-confirmPassword").fill("second-pass-2");
  await pw.locator("[data-save-password]").click();
  await expect(pw.locator("#password-oldPassword-error")).toHaveText("كلمة المرور القديمة غير صحيحة.");
  await snap(page, "security-password-wrong-old");
  await pw.locator("#password-oldPassword").fill("first-pass-1");
  await pw.locator("#password-newPassword").fill("second-pass-2");
  await pw.locator("#password-confirmPassword").fill("second-pass-2");
  await pw.locator("[data-save-password]").click();
  await page.waitForURL((url) => url.searchParams.get("notice") === "password_updated");
  // The e-mail (saved on the personal page) and the new password log in.
  const byEmail = await api("POST", "ordinaries/loginOldEmail", { email: EMAIL, password: "second-pass-2" });
  expect(byEmail.status, JSON.stringify(byEmail.body)).toBe(202);
  const oldOne = await api("POST", "ordinaries/loginOldEmail", { email: EMAIL, password: "first-pass-1" });
  expect(oldOne.status).toBe(401);

  // Phone change (designs 01-02): checks, a code to the new phone, wrong code, OTP.
  await page.locator('[data-action="update-phone"]').click();
  const ph = page.locator('[data-dialog="phone"]');
  await expect(ph.getByRole("heading", { name: "تعديل رقم الجوال" })).toBeVisible();
  await expect(ph).toContainText(PROFILE_PHONE);
  await snap(page, "design-security-phone-dialog");
  await ph.locator("#settings-phone").fill("12");
  await ph.locator('[data-phone-submit="phone"]').click();
  await expect(ph.locator("#settings-phone-error")).toHaveText("أدخل رقم جوال صحيح (من 9 إلى 15 رقمًا).");
  await ph.locator("#settings-phone").fill(PROFILE_PHONE);
  await ph.locator('[data-phone-submit="phone"]').click();
  await expect(ph.locator("#settings-phone-error")).toHaveText("هذا هو رقمك الحالي.");
  await ph.locator("#settings-phone").fill(NEW_PHONE);
  await ph.locator('[data-phone-submit="phone"]').click();
  await expect(ph.locator(`[data-code-sent="${NEW_PHONE}"]`)).toBeVisible();
  const pending = await one(
    `SELECT new_phone FROM phone_confirmations WHERE user_id = $1`,
    [ids.profile],
  );
  expect(pending.new_phone).toBe(NEW_PHONE);
  await snap(page, "security-phone-code");
  await ph.locator("#settings-code").fill(WRONG_CODE);
  await ph.locator('[data-phone-submit="code"]').click();
  await expect(ph.locator("#settings-code-error")).toHaveText("رمز التحقق غير صحيح أو منتهي الصلاحية.");
  expect((await profileRow()).phone).toBe(PROFILE_PHONE);
  await ph.locator("#settings-code").fill(OTP);
  await ph.locator('[data-phone-submit="code"]').click();
  await page.waitForURL((url) => url.searchParams.get("notice") === "phone_updated");
  await expect(page.locator('[data-notice="phone_updated"]')).toContainText("تم تحديث رقم الجوال");
  await expect(page.locator("[data-current-phone]")).toHaveAttribute("data-current-phone", NEW_PHONE);
  row = await profileRow();
  expect(row.phone).toBe(NEW_PHONE);
  expect(row.last_update_phone).not.toBeNull();
  await snap(page, "security-phone-updated");
  // The new phone logs in to the same account.
  expect(subOf(await ordinaryToken(NEW_PHONE))).toBe(ids.profile);
});

test("معلومات الموقع and اشعارات", async ({ page }) => {
  await login(page, NEW_PHONE, `${A}/settings/location`);
  await expect(page.getByRole("heading", { level: 1, name: "معلومات الموقع" })).toBeVisible();
  await expect(page.locator('img[src="/business/national-address.webp"]')).toBeVisible();
  await snap(page, "design-location-empty");
  const values: Record<string, string> = {
    country: "السعودية",
    neighborhood: "الورود",
    street: "الرياض، حي الورود",
    buildingNum: "12",
    postalCode: "12121",
    subNumber: "0550",
  };
  for (const [name, value] of Object.entries(values)) await page.locator(`#location-${name}`).fill(value);
  await page.locator("[data-save-location]").click();
  await expect(page.locator("#location-buildingNum-error")).toHaveText("رقم المبنى 4 أرقام بالضبط.");
  expect((await profileRow()).national_address_country).toBeNull();
  await page.locator("#location-buildingNum").fill("1234");
  await page.locator("[data-save-location]").click();
  await page.waitForURL((url) => url.searchParams.get("notice") === "saved");
  await expect(page.locator('[data-notice="saved"]')).toBeVisible();
  await expect(page.locator("#location-street")).toHaveValue("الرياض، حي الورود");
  expect(await profileRow()).toMatchObject({
    national_address_country: "السعودية",
    national_address_neighborhood: "الورود",
    national_address_street: "الرياض، حي الورود",
    national_address_building_num: "1234",
    national_address_postal_code: "12121",
    national_address_sub_number: "0550",
  });
  await snap(page, "design-location");

  await nav(page).getByRole("link", { name: "اشعارات" }).click();
  await page.waitForURL((url) => url.pathname === `${A}/settings/notifications`);
  await expect(page.getByRole("heading", { level: 1, name: "اشعارات" })).toBeVisible();
  await expect(page.locator("[data-notification-group]")).toHaveCount(4);
  await expect(page.locator("[data-sms-note]")).toContainText("With U");
  await expect(page.locator("main")).not.toContainText("Airbnb");
  await expect(page.locator("[data-sms-note]")).toContainText(NEW_PHONE.slice(-4));
  await snap(page, "design-notifications");
  // The bell of the top bar opens the same page.
  await page.goto(`${A}/bookings`);
  await page.locator('[data-topbar="notifications"]').click();
  await page.waitForURL((url) => url.pathname === `${A}/settings/notifications`);
});

test("another user signed in sees only their own bookings and reviews", async ({ page }) => {
  await login(page, OTHER_PHONE);
  await expect(cards(page)).toHaveCount(1);
  await expect(card(page, "other")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(bookings.confirmed!.code);
  const foreign = await page.goto(`${A}/bookings/${bookings.confirmed!.id}`);
  expect(foreign?.status()).toBe(404);
  await page.goto(`${A}/reviews`);
  await expect(reviewRows(page)).toHaveCount(1);
  await expect(page.locator("tbody")).toContainText(`تقييم مستخدم آخر ${STAMP}`);
  await snap(page, "other-user-own-data");
  // The API agrees.
  const token = await ordinaryToken(OTHER_PHONE);
  const list = await api("GET", "ordinaries/reservation?per_page=50", undefined, token);
  const listed = ((list.body?.data as { data: Json[] }).data ?? []).map((b) => b.id);
  expect(listed).toEqual([bookings.other!.id]);
  expect((await api("GET", `ordinaries/reservation/${bookings.confirmed!.id}`, undefined, token)).status).toBe(404);
  const searched = await api("GET", `ordinaries/reservation?search=${encodeURIComponent(PROPERTY)}`, undefined, token);
  expect(((searched.body?.data as { data: Json[] }).data ?? []).map((b) => b.id)).toEqual([bookings.other!.id]);
  const reviews = await api("GET", "ordinaries/review?per_page=50", undefined, token);
  expect((reviews.body?.data as { total: number }).total).toBe(1);
});

test("تعطيل الحساب: cancel, confirm, logged out and the phone cannot log in", async ({ page }) => {
  await login(page, STOP_PHONE, `${A}/settings/security`);
  const stopId = String((await one(`SELECT id FROM user_ordinaries WHERE phone = $1`, [STOP_PHONE])).id);
  await page.locator('[data-action="deactivate"]').click();
  const dialog = page.locator('[data-dialog="deactivate"]');
  await expect(dialog.getByRole("heading")).toHaveText("هل أنت متأكد من تعطيل الحساب؟");
  await snap(page, "security-deactivate-dialog");
  await dialog.locator("#deactivate-cancel").click();
  await expect(dialog).toBeHidden();
  expect((await one(`SELECT deleted_at FROM user_ordinaries WHERE id = $1`, [stopId])).deleted_at).toBeNull();
  await page.locator('[data-action="deactivate"]').click();
  await dialog.locator("[data-confirm-deactivate]").click();
  await page.waitForURL((url) => url.pathname === "/ar/login");
  expect((await one(`SELECT deleted_at FROM user_ordinaries WHERE id = $1`, [stopId])).deleted_at).not.toBeNull();
  const again = await api("POST", "ordinaries/login", { phone: STOP_PHONE, type_message: "sms" });
  expect(again.status).toBe(403);
  await page.goto(`${A}/bookings`);
  await page.waitForURL((url) => url.pathname === "/ar/login");
  await snap(page, "security-deactivated-login");
});

test.describe("phone width (390 px)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("bookings, menu drawer, details, reviews and settings pages", async ({ page }) => {
    test.setTimeout(400_000);
    await freshBudget(page);
    await login(page, USER_PHONE);
    await expect(cards(page)).toHaveCount(5);
    await snap(page, "mobile-bookings");
    await page.getByRole("button", { name: "فتح القائمة" }).click();
    const drawer = page.locator("#account-drawer");
    await expect(drawer.getByRole("link", { name: "معلومات شخصية" })).toBeVisible();
    await snap(page, "mobile-menu");
    await drawer.getByRole("link", { name: "حجوزاتي" }).click();
    await expect(drawer).toBeHidden();
    await card(page, "confirmed").locator("a[aria-expanded]").click();
    await expect(card(page, "confirmed").locator("[data-expanded-body]")).toBeVisible();
    await snap(page, "mobile-booking-expanded");
    await page.goto(`${A}/bookings/${bookings.confirmed!.id}`);
    await expect(page.locator("#booking-number")).toBeVisible();
    await snap(page, "mobile-booking-details");
    for (const [route, name] of [
      ["reviews", "mobile-reviews"],
      ["settings/personal", "mobile-personal"],
      ["settings/security", "mobile-security"],
      ["settings/location", "mobile-location"],
      ["settings/notifications", "mobile-notifications"],
    ] as const) {
      await page.goto(`${A}/${route}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // Nothing wider than the phone.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, route).toBeLessThanOrEqual(1);
      await snap(page, name);
    }
    await page.goto(`${A}/settings/personal?dialog=edit`);
    await expect(page.locator('[data-dialog="edit-profile"]')).toBeVisible();
    await snap(page, "mobile-personal-edit");
  });
});

test("English", async ({ page }) => {
  await login(page, USER_PHONE);
  await page.goto("/en/account/bookings");
  await expect(page.getByRole("heading", { level: 1, name: "My bookings" })).toBeVisible();
  await expect(page.locator("header").first()).toContainText("Dashboard");
  await snap(page, "en-bookings");
  await page.goto("/en/account/settings/security");
  await expect(page.getByRole("heading", { level: 1, name: "Login and security" })).toBeVisible();
  await snap(page, "en-security");
});
