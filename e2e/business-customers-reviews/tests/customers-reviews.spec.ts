import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business customers ("العملاء") and reviews ("التقييمات") pages against the real backend
 * and web app, in Arabic:
 * 1. sidebar: the "التقييمات" group (تقييم العقارات, تقييم التجارب) and "العملاء";
 *    customers: empty list, add dialog (required fields, the "تحقق" phone check against a
 *    WithU account that fills the empty fields, the tax-number switch, national address),
 *    a phone already listed, a brand-new phone (its tenant account is created), 12 customers:
 *    pages, search (name, phone, identity, #number), columns, another owner's customer never
 *    shown, edit (only the owner's record changes, not the account), details (totals, the
 *    owner's record, the account's email, bookings with a link to each), delete (cancel,
 *    confirm);
 * 2. reviews: /business/reviews opens the unit reviews, 12 reviews of the owner's units (and one
 *    of another owner's unit never shown): pages, unit filter, search (guest, #number), columns,
 *    the scores dialog; experience reviews: empty state;
 * 3. phone width and English.
 * Every write is checked in the database and every list against the business API.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
// One account per scenario: the API allows 60 calls a minute per account.
const PHONE = `05${STAMP}31`;
const OTHER_PHONE = `05${STAMP}42`;
const REVIEWS_PHONE = `05${STAMP}53`;
const EN_PHONE = `05${STAMP}64`;
/** Tenant accounts (stored as `9665` + 8 digits). */
const ACCOUNT_PHONE = `9665${STAMP}71`;
const NEW_PHONE_LOCAL = `5${STAMP}72`;
const NEW_PHONE = `9665${STAMP}72`;

let db: Client;
let token = "";
let ownerId = "";

type Json = Record<string, unknown>;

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

async function businessToken(phone: string): Promise<string> {
  const sent = await api("POST", "business/login", { phone, type_message: "sms" }, "");
  expect([200, 201]).toContain(sent.status);
  const checked = await api("POST", "business/checkCode", { phone, code: OTP }, "");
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

/** Lets the account's rate limit window (60 calls a minute) start again. */
const cooldown = (page: Page) => page.waitForTimeout(61_000);

async function login(page: Page, nextPath: string, phone: string) {
  await page.goto(`/ar/login?next=${encodeURIComponent(nextPath)}`);
  await page.getByLabel("حساب أعمال").check();
  await page.locator("#phone").fill(phone);
  await page.getByRole("button", { name: "أرسل الرمز" }).click();
  await page.locator("#code").fill(OTP);
  await page.getByRole("button", { name: "تحقق ودخول" }).click();
  await page.waitForURL((url) => url.pathname === nextPath);
  token = await businessToken(phone);
  ownerId = subOf(token);
}

const customerRow = (page: Page, accountId: string) =>
  page.locator(`tbody tr[data-customer-row="${accountId}"]`);
const customerRows = (page: Page) => page.locator("tbody tr[data-customer-row]");
const reviewRows = (page: Page) => page.locator("tbody tr[data-review-row]");
const formDialog = (page: Page) => page.locator('[data-dialog="customer-form"]');
const field = (scope: Locator, name: string) => scope.locator(`#customer-${name}`);
const errorOf = (scope: Locator, name: string) => scope.locator(`#customer-${name}-error`);

async function openMenu(page: Page, accountId: string, action: "details" | "edit" | "delete") {
  await page.locator(`[data-dropdown="customer-${accountId}"] > summary`).click();
  await page.locator(`[data-dropdown="customer-${accountId}"] [data-action="${action}"]`).click();
}

async function toggleColumn(page: Page, column: string) {
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator(`[data-dropdown="columns"] [data-column="${column}"]`).click();
}

async function searchFor(page: Page, id: string, name: string, text: string) {
  await page.locator(`#${id}`).fill(text);
  await page.locator(`#${id}`).press("Enter");
  await page.waitForURL((url) => url.searchParams.get(name) === text.trim());
}

/* ---------- seeds ---------- */

/** A WithU tenant account (as the app creates them). */
async function seedAccount(phone: string | null, extra: Json = {}) {
  const data: Json = {
    username: `حساب ${STAMP}`,
    email: phone ? `tenant${STAMP}${phone.slice(-2)}@example.com` : null,
    phone,
    ...extra,
  };
  const keys = Object.keys(data);
  return String(
    (
      await one(
        `INSERT INTO user_ordinaries (id, ${keys.join(", ")}, updated_at)
         VALUES (gen_random_uuid(), ${keys.map((_, i) => `$${i + 1}`).join(", ")}, now()) RETURNING id`,
        Object.values(data),
      )
    ).id,
  );
}

/** A record of an owner's customer list. */
async function seedCustomer(lessorId: string, accountId: string, extra: Json = {}) {
  const data: Json = {
    user_id: lessorId,
    user_ordinary_id: accountId,
    type: "individual",
    identity_type: "identity",
    ...extra,
  };
  const keys = Object.keys(data);
  return one(
    `INSERT INTO business_tenants (id, ${keys.join(", ")}, updated_at)
     VALUES (gen_random_uuid(), ${keys.map((_, i) => `$${i + 1}`).join(", ")}, now()) RETURNING *`,
    Object.values(data),
  );
}

async function seedProperty(lessorId: string, name: string) {
  return String(
    (
      await one(
        `INSERT INTO properties (id, name, is_complete, user_id, updated_at)
         VALUES (gen_random_uuid(), $1, true, $2, now()) RETURNING id`,
        [name, lessorId],
      )
    ).id,
  );
}

async function seedUnit(propertyId: string, title: string, numUnit: string) {
  const id = String(
    (
      await one(
        `INSERT INTO units (id, property_id, title, status, reservation_type, is_complete, num_person_guest, num_unit,
           reservation_status, updated_at)
         VALUES (gen_random_uuid(), $1, $2, 'active', 'auto', true, 2, $3, 'available', now()) RETURNING id`,
        [propertyId, title, numUnit],
      )
    ).id,
  );
  await db.query(
    `INSERT INTO prices (id, price, type, unit_id, updated_at) VALUES (gen_random_uuid(), 300, 'day', $1, now())`,
    [id],
  );
  return id;
}

/** A confirmed reservation of `accountId` with `lessorId`, of one unit. */
async function seedBooking(lessorId: string, accountId: string, propertyId: string, unitId: string, total: number, createdAt: string) {
  const booking = await one(
    `INSERT INTO reservations (id, user_id, user_ordinary_id, property_id, total_price, final_price, status,
       created_at, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $4, 'accept', $5, now()) RETURNING id, unique_id`,
    [lessorId, accountId, propertyId, total, createdAt],
  );
  await db.query(
    `INSERT INTO reserved_units (id, reservation_id, unit_id, "from", "to", updated_at)
     VALUES (gen_random_uuid(), $1, $2, now() + interval '30 days', now() + interval '32 days', now())`,
    [booking.id, unitId],
  );
  return booking;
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

test("customers: sidebar, add with the phone check, list tools, edit, details and delete", async ({ page }) => {
  test.setTimeout(600_000);
  await login(page, "/ar/business/customers", PHONE);

  // Sidebar: "التقييمات" group with its two pages, then "العملاء" (current page).
  const nav = page.getByRole("navigation", { name: "قائمة مساحة المالك" });
  const group = nav.locator('[data-nav-group="reviews"]');
  await expect(group.locator("summary")).toContainText("التقييمات");
  await expect(group.locator("ul a")).toHaveText(["تقييم العقارات", "تقييم التجارب"]);
  await expect(nav.getByRole("link", { name: "العملاء" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1, name: "العملاء" })).toBeVisible();
  await expect(page.getByText("لا يوجد عملاء بعد")).toBeVisible();
  await snap(page, "customers-empty");

  // Add dialog (design 01): empty save -> every required field says so.
  await page.locator('[data-add="customer"]').click();
  const dialog = formDialog(page);
  await expect(dialog.getByRole("heading", { name: "اضافة عميل" })).toBeVisible();
  await expect(field(dialog, "username")).toBeFocused();
  await expect(dialog.getByText("سيتم تطبيق التعديلات على هذا السجل فقط.")).toBeVisible();
  await expect(dialog.locator('img[src="/business/national-address.webp"]')).toBeVisible();
  // Company fields stay hidden until "has a tax number" is on.
  await expect(field(dialog, "company")).toBeHidden();
  await snap(page, "customers-add-empty");
  await dialog.locator("[data-save-customer]").click();
  for (const name of ["username", "phone", "identity", "nationality", "country", "city"]) {
    await expect(errorOf(dialog, name)).toHaveText("هذا الحقل مطلوب.");
  }
  await snap(page, "customers-add-required");

  // "تحقق": a WithU account with this phone fills the empty fields (the typed name stays).
  const accountId = await seedAccount(ACCOUNT_PHONE, {
    nationality: "سعودي",
    country: "سعودية",
    city: "جدة",
    identity_residence: `10${STAMP}01`,
    identity_type: "identity",
    date_of_birth: "1993-01-22",
  });
  await field(dialog, "username").fill("سالم السالم");
  await expect(errorOf(dialog, "username")).toHaveCount(0);
  await field(dialog, "phone").fill(`0${ACCOUNT_PHONE.slice(3)}`);
  await dialog.locator("[data-phone-check-button]").click();
  await expect(dialog.locator('[data-phone-check="account"]')).toBeVisible();
  await expect(field(dialog, "username")).toHaveValue("سالم السالم");
  await expect(field(dialog, "nationality")).toHaveValue("سعودي");
  await expect(field(dialog, "city")).toHaveValue("جدة");
  await expect(field(dialog, "identity")).toHaveValue(`10${STAMP}01`);
  await expect(field(dialog, "birthDate")).toHaveValue("1993-01-22");
  await snap(page, "customers-add-checked-account");

  // The tax switch shows the company fields; national address.
  await field(dialog, "hasTax").check();
  await expect(field(dialog, "company")).toBeVisible();
  await field(dialog, "company").fill(`شركة السالم ${STAMP}`);
  await field(dialog, "taxNumber").fill(`3${STAMP}0003`);
  await field(dialog, "address").fill("4524");
  await field(dialog, "neighborhood").fill("الروضة");
  await field(dialog, "street").fill("شارع الأمير");
  await field(dialog, "buildingNum").fill("7788");
  await field(dialog, "postalCode").fill("23435");
  await field(dialog, "subNumber").fill("1234");
  await snap(page, "customers-add-filled");
  await dialog.locator("[data-save-customer]").click();
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة العميل.");
  await expect(dialog).toHaveCount(0);

  const first = await one(`SELECT * FROM business_tenants WHERE user_id = $1`, [ownerId]);
  expect(first).toMatchObject({
    user_ordinary_id: accountId,
    username: "سالم السالم",
    phone: ACCOUNT_PHONE,
    identity_residence: `10${STAMP}01`,
    identity_type: "identity",
    nationality: "سعودي",
    country: "سعودية",
    city: "جدة",
    full_address: "4524",
    type: "company",
    company_name: `شركة السالم ${STAMP}`,
    tax_number: `3${STAMP}0003`,
    national_address_neighborhood: "الروضة",
    national_address_street: "شارع الأمير",
    national_address_building_num: "7788",
    national_address_postal_code: "23435",
    national_address_sub_number: "1234",
    deleted_at: null,
  });
  // The existing account was linked, not copied.
  expect((await one(`SELECT count(*)::int AS n FROM user_ordinaries WHERE phone = $1`, [ACCOUNT_PHONE])).n).toBe(1);
  const firstRow = customerRow(page, accountId);
  await expect(firstRow).toContainText(`#${String(first.unique_id)}`);
  await expect(firstRow).toContainText("سالم السالم");
  await expect(firstRow).toContainText("هوية");
  await expect(firstRow).toContainText(`10${STAMP}01`);
  await expect(firstRow).toContainText(ACCOUNT_PHONE);
  await expect(firstRow).toContainText(`شركة السالم ${STAMP}`);
  await snap(page, "customers-one");

  // The same phone again: "تحقق" says it is already a customer; saving is refused.
  await page.locator('[data-add="customer"]').click();
  await field(dialog, "phone").fill(ACCOUNT_PHONE.slice(3));
  await dialog.locator("[data-phone-check-button]").click();
  await expect(dialog.locator('[data-phone-check="listed"]')).toBeVisible();
  await expect(dialog.locator('[data-phone-check="listed"] a')).toHaveAttribute(
    "href",
    `/ar/business/customers/${accountId}`,
  );
  await field(dialog, "username").fill("نسخة");
  await field(dialog, "identity").fill("99");
  await field(dialog, "nationality").fill("سعودي");
  await field(dialog, "country").fill("سعودية");
  await field(dialog, "city").fill("جدة");
  await dialog.locator("[data-save-customer]").click();
  await expect(dialog.locator('[data-form-error="backend"]')).toBeVisible();
  await snap(page, "customers-add-duplicate");

  // A brand-new phone: "تحقق" says so; saving creates the tenant account.
  await field(dialog, "phone").fill(NEW_PHONE_LOCAL);
  await dialog.locator("[data-phone-check-button]").click();
  await expect(dialog.locator('[data-phone-check="new"]')).toBeVisible();
  await field(dialog, "username").fill(`عميل جديد ${STAMP}`);
  await field(dialog, "identityType").selectOption("residence");
  await field(dialog, "identity").fill(`20${STAMP}02`);
  await field(dialog, "birthDate").fill("1990-05-10");
  await dialog.locator("[data-save-customer]").click();
  await expect(page.locator('[data-notice="created"]')).toBeVisible();
  const created = await one(
    `SELECT t.*, o.phone AS account_phone FROM business_tenants t JOIN user_ordinaries o ON o.id = t.user_ordinary_id
     WHERE t.user_id = $1 AND t.phone = $2`,
    [ownerId, NEW_PHONE],
  );
  expect(created).toMatchObject({
    username: `عميل جديد ${STAMP}`,
    identity_type: "residence",
    type: "individual",
    company_name: null,
    tax_number: null,
    account_phone: NEW_PHONE,
  });
  expect((created.date_of_birth as Date).getFullYear()).toBe(1990);
  const newAccountId = String(created.user_ordinary_id);

  // Ten more (12 in all) and another owner's customer.
  const otherToken = await businessToken(OTHER_PHONE);
  const otherId = subOf(otherToken);
  for (let i = 1; i <= 10; i += 1) {
    const id = await seedAccount(`9665${STAMP.slice(0, 5)}${String(i + 10).padStart(3, "0")}`, {
      username: `ضيف ${i} ${STAMP}`,
    });
    await seedCustomer(ownerId, id, {
      username: `ضيف ${i} ${STAMP}`,
      phone: `9665${STAMP.slice(0, 5)}${String(i + 10).padStart(3, "0")}`,
      identity_residence: `30${STAMP}${String(i).padStart(2, "0")}`,
      nationality: "مصري",
    });
  }
  const strangerId = await seedAccount(`9665${STAMP}99`, { username: `عميل مالك آخر ${STAMP}` });
  await seedCustomer(otherId, strangerId, { username: `عميل مالك آخر ${STAMP}` });

  await cooldown(page);
  await page.goto("/ar/business/customers");
  await expect(page.locator("[data-list-total]")).toHaveText("12 عميلاً");
  await expect(customerRows(page)).toHaveCount(10);
  await expect(page.locator("[data-list-shown]")).toHaveText("عرض 10 من أصل 12 عملاء");
  await expect(page.locator("tbody")).not.toContainText("عميل مالك آخر");
  const listed = await api("GET", "business/CustomerList/FiltersAndSearch?per_page=100");
  expect((listed.body?.data as { total: number }).total).toBe(12);
  await snap(page, "customers-list");
  await page.getByRole("link", { name: "الصفحة 2" }).click();
  await expect(customerRows(page)).toHaveCount(2);
  // Newest first: the two added in the dialog are on page 2.
  await expect(customerRow(page, accountId)).toBeVisible();
  await expect(customerRow(page, newAccountId)).toBeVisible();
  await snap(page, "customers-page-2");

  // Search: name, part of the phone, identity number, #number; another owner's never.
  await searchFor(page, "customers-search", "q", "سالم");
  await expect(customerRows(page)).toHaveCount(1);
  await expect(customerRow(page, accountId)).toBeVisible();
  await snap(page, "customers-search-name");
  await searchFor(page, "customers-search", "q", NEW_PHONE.slice(-6));
  await expect(customerRows(page)).toHaveCount(1);
  await expect(customerRow(page, newAccountId)).toBeVisible();
  await searchFor(page, "customers-search", "q", `30${STAMP}`);
  await expect(customerRows(page)).toHaveCount(10);
  // `#number` is a "contains" search (a short number also matches others): the list holds
  // what the API finds, and the customer is among them.
  await searchFor(page, "customers-search", "q", `#${String(first.unique_id)}`);
  const byNumber = await api(
    "GET",
    `business/CustomerList/FiltersAndSearch?per_page=100&q=${encodeURIComponent(String(first.unique_id))}`,
  );
  const found = byNumber.body?.data as { total: number; data: Json[] };
  expect(found.data.map((r) => r.user_ordinary_id)).toContain(accountId);
  await expect(customerRows(page)).toHaveCount(Math.min(found.total, 10));
  await searchFor(page, "customers-search", "q", "عميل مالك آخر");
  await expect(page.getByText("لا يوجد عملاء مطابقون")).toBeVisible();
  await snap(page, "customers-search-none");
  await page.getByRole("link", { name: "مسح البحث" }).click();
  await expect(customerRows(page)).toHaveCount(10);

  // Columns: hide and show the phone.
  await toggleColumn(page, "phone");
  await page.waitForURL((url) => url.searchParams.get("hide") === "phone");
  await expect(page.locator('thead [data-col="phone"]')).toHaveCount(0);
  await expect(page.locator("thead")).not.toContainText("رقم الجوال");
  await snap(page, "customers-columns");
  await toggleColumn(page, "phone");
  await page.waitForURL((url) => !url.searchParams.has("hide"));
  await expect(page.locator('thead [data-col="phone"]')).toHaveCount(1);

  await cooldown(page);
  // Edit (design 00): the dialog holds the record; only the record changes, not the account.
  await page.goto("/ar/business/customers?page=2");
  await openMenu(page, accountId, "edit");
  await expect(dialog.getByRole("heading", { name: "تعديل العميل" })).toBeVisible();
  await expect(dialog.locator("[data-phone-check-button]")).toHaveCount(0);
  await expect(field(dialog, "username")).toHaveValue("سالم السالم");
  await expect(field(dialog, "phone")).toHaveValue(ACCOUNT_PHONE.slice(3));
  await expect(field(dialog, "hasTax")).toBeChecked();
  await expect(field(dialog, "company")).toHaveValue(`شركة السالم ${STAMP}`);
  await expect(field(dialog, "street")).toHaveValue("شارع الأمير");
  await snap(page, "customers-edit");
  await field(dialog, "city").fill("");
  await dialog.locator("[data-save-customer]").click();
  await expect(errorOf(dialog, "city")).toHaveText("هذا الحقل مطلوب.");
  await field(dialog, "city").fill("صقلية");
  await field(dialog, "username").fill("سالم السالم المعدل");
  await field(dialog, "street").fill("");
  await dialog.locator("[data-save-customer]").click();
  await expect(page.locator('[data-notice="updated"]')).toHaveText("تم حفظ بيانات العميل.");
  const edited = await one(`SELECT * FROM business_tenants WHERE id = $1`, [first.id]);
  expect(edited).toMatchObject({
    username: "سالم السالم المعدل",
    city: "صقلية",
    national_address_street: null,
    national_address_neighborhood: "الروضة",
    company_name: `شركة السالم ${STAMP}`,
    phone: ACCOUNT_PHONE,
  });
  const account = await one(`SELECT username, city FROM user_ordinaries WHERE id = $1`, [accountId]);
  expect(account).toEqual({ username: `حساب ${STAMP}`, city: "جدة" });
  await expect(customerRow(page, accountId)).toContainText("سالم السالم المعدل");

  // Details (design 03): totals, the owner's record, the account's email, the bookings.
  const propertyId = await seedProperty(ownerId, `شقة سكنية ${STAMP}`);
  const unitId = await seedUnit(propertyId, `شقة سكنية كسوة ديلوكس ${STAMP}`, "1");
  const b1 = await seedBooking(ownerId, accountId, propertyId, unitId, 100, "2026-04-26T10:22:00Z");
  const b2 = await seedBooking(ownerId, accountId, propertyId, unitId, 27_700, "2026-11-24T09:00:00Z");
  await openMenu(page, accountId, "details");
  await page.waitForURL((url) => url.pathname === `/ar/business/customers/${accountId}`);
  await expect(page.getByRole("heading", { level: 1, name: "تفاصيل العميل" })).toBeVisible();
  await expect(page.locator('[data-stat="total"]')).toContainText("27,800");
  await expect(page.locator('[data-stat="count"]')).toContainText("2");
  await expect(page.locator('[data-stat="last"]')).toContainText("2026-11-24");
  await expect(page.locator("[data-customer-name]")).toHaveText("سالم السالم المعدل");
  await expect(page.locator("[data-customer-card]")).toContainText("شركة");
  await expect(page.locator('[data-info="email"]')).toContainText(`tenant${STAMP}71@example.com`);
  await expect(page.locator('[data-info="birthDate"]')).toContainText("1993-01-22");
  await expect(page.locator('[data-info="address"]')).toContainText("سعودية - صقلية");
  await expect(page.locator("tr[data-booking-row]")).toHaveCount(2);
  await expect(page.locator(`tr[data-booking-row="${b1.id}"]`)).toContainText(`#${String(b1.unique_id)}`);
  await expect(page.locator(`tr[data-booking-row="${b1.id}"]`)).toContainText("100 SAR");
  await expect(page.locator(`tr[data-booking-row="${b2.id}"]`)).toContainText(`شقة سكنية كسوة ديلوكس ${STAMP}`);
  const shown = await api("GET", `business/CustomerList/show/${accountId}`);
  expect(shown.body?.data).toMatchObject({ num_reservations: 2, The_total_amount: "27800.00" });
  await snap(page, "customer-details");
  await page.locator(`[data-view-booking="${b2.id}"]`).click();
  await page.waitForURL((url) => url.pathname === `/ar/business/bookings/${b2.id}`);
  await page.goBack();
  // Another owner's customer page does not open.
  const stranger = await page.goto(`/ar/business/customers/${strangerId}`);
  expect(stranger?.status()).toBe(404);

  // Delete (design 02): cancel keeps it; confirm removes it from the list (soft delete).
  await page.goto("/ar/business/customers?page=2");
  await openMenu(page, newAccountId, "delete");
  const confirm = page.locator('[data-dialog="delete"]');
  await expect(confirm.getByRole("heading", { name: "هل أنت متأكد من حذف العميل؟" })).toBeVisible();
  await expect(confirm.getByText("لا يمكنك استعادة هذا العميل بعد حذفه!")).toBeVisible();
  await snap(page, "customers-delete");
  await page.locator("#customer-delete-cancel").click();
  await expect(confirm).toHaveCount(0);
  await expect(customerRow(page, newAccountId)).toBeVisible();
  await openMenu(page, newAccountId, "delete");
  await confirm.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toHaveText("تم حذف العميل.");
  await expect(customerRow(page, newAccountId)).toHaveCount(0);
  await expect(page.locator("[data-list-total]")).toHaveText("11 عميلاً");
  const removed = await one(`SELECT deleted_at FROM business_tenants WHERE id = $1`, [created.id]);
  expect(removed.deleted_at).not.toBeNull();
  await snap(page, "customers-deleted");
});

test("reviews: unit reviews list, unit filter, search, columns, scores dialog; experience reviews", async ({ page }) => {
  test.setTimeout(420_000);
  await login(page, "/ar/business/reviews/units", REVIEWS_PHONE);
  const nav = page.getByRole("navigation", { name: "قائمة مساحة المالك" });
  await expect(nav.locator('[data-nav-group="reviews"]')).toHaveAttribute("open", "");
  await expect(nav.getByRole("link", { name: "تقييم العقارات" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("لا توجد تقييمات بعد")).toBeVisible();
  await snap(page, "reviews-empty");

  // The owner's two units with 12 reviews, and one review of another owner's unit.
  const propertyId = await seedProperty(ownerId, `فيلا ${STAMP}`);
  const unitA = await seedUnit(propertyId, `شقة سكنية كسوة ديلوكس ${STAMP}`, "1");
  const unitB = await seedUnit(propertyId, `جناح ديلوكس ${STAMP}`, "2");
  const otherToken = await businessToken(OTHER_PHONE);
  const otherProperty = await seedProperty(subOf(otherToken), `عقار آخر ${STAMP}`);
  const otherUnit = await seedUnit(otherProperty, `وحدة مالك آخر ${STAMP}`, "1");
  const review = async (unitId: string, guest: string, scores: number[], reason: string, minutesAgo: number) => {
    const tenant = await seedAccount(null, { username: guest, city: "صقلية" });
    const [cleanliness, accuracy, checkIn, communication, value] = scores as [number, number, number, number, number];
    const rating = (cleanliness + accuracy + checkIn + communication + value) / 5;
    return one(
      `INSERT INTO unit_reviews (id, unit_id, user_ordinary_id, reason, rating, cleanliness, accuracy, check_in,
         communication, value, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, now() - make_interval(mins => $10),
         now() - make_interval(mins => $10)) RETURNING id, unique_id`,
      [unitId, tenant, reason, rating, cleanliness, accuracy, checkIn, communication, value, minutesAgo],
    );
  };
  const star = await review(unitA, `سالم السالم ${STAMP}`, [4, 5, 4, 5, 4.5], "عقار مميز وأنصح بالتعامل مع مالك العقار", 1);
  for (let i = 1; i <= 8; i += 1) {
    await review(unitA, `ضيف أ${i} ${STAMP}`, [3, 4, 4, 3, 4], `إقامة جيدة ${i}`, 10 + i);
  }
  for (let i = 1; i <= 3; i += 1) {
    await review(unitB, `ضيف ب${i} ${STAMP}`, [5, 5, 5, 5, 5], `ممتاز ${i}`, 30 + i);
  }
  await review(otherUnit, `ضيف مالك آخر ${STAMP}`, [1, 1, 1, 1, 1], "لا يظهر", 2);

  // /business/reviews opens the unit reviews.
  await page.goto("/ar/business/reviews");
  await page.waitForURL((url) => url.pathname === "/ar/business/reviews/units");
  await expect(page.getByRole("heading", { level: 1, name: "تقييم العقارات" })).toBeVisible();
  await expect(page.locator("[data-list-total]")).toHaveText("12 تقييماً");
  await expect(reviewRows(page)).toHaveCount(10);
  await expect(page.locator("tbody")).not.toContainText("ضيف مالك آخر");
  const listed = await api("GET", "business/review/unitWithFiltersAndSearch?per_page=100");
  expect((listed.body?.data as { total: number }).total).toBe(12);
  const starRow = page.locator(`tr[data-review-row="${star.id}"]`);
  await expect(starRow).toContainText(`#${String(star.unique_id)}`);
  await expect(starRow).toContainText(`سالم السالم ${STAMP}`);
  await expect(starRow).toContainText("صقلية");
  await expect(starRow).toContainText("عقار مميز وأنصح بالتعامل مع مالك العقار");
  await expect(starRow.getByRole("link", { name: `شقة سكنية كسوة ديلوكس ${STAMP}` })).toHaveAttribute(
    "href",
    `/ar/business/properties/${propertyId}`,
  );
  await snap(page, "reviews-list");
  await page.getByRole("link", { name: "الصفحة 2" }).click();
  await expect(reviewRows(page)).toHaveCount(2);

  // Unit filter.
  await page.locator('[data-dropdown="unit-filter"] > summary').click();
  await page.locator(`[data-dropdown="unit-filter"] [data-unit="${unitB}"]`).click();
  await page.waitForURL((url) => url.searchParams.get("unit") === unitB);
  await expect(reviewRows(page)).toHaveCount(3);
  await expect(page.locator('[data-dropdown="unit-filter"] > summary')).toContainText(`جناح ديلوكس ${STAMP}`);
  await snap(page, "reviews-unit-filter");
  await page.locator('[data-dropdown="unit-filter"] > summary').click();
  await page.locator('[data-dropdown="unit-filter"] [data-unit="all"]').click();
  await page.waitForURL((url) => !url.searchParams.has("unit"));
  await expect(reviewRows(page)).toHaveCount(10);

  // Search: guest name and #number.
  await searchFor(page, "reviews-search", "search", `سالم السالم ${STAMP}`);
  await expect(reviewRows(page)).toHaveCount(1);
  await snap(page, "reviews-search");
  await searchFor(page, "reviews-search", "search", `#${String(star.unique_id)}`);
  await expect(starRow).toBeVisible();
  await searchFor(page, "reviews-search", "search", "لا يظهر");
  await expect(page.getByText("لا توجد تقييمات مطابقة")).toBeVisible();
  await page.getByRole("link", { name: "مسح البحث" }).click();

  // Columns: hide the description.
  await toggleColumn(page, "text");
  await page.waitForURL((url) => url.searchParams.get("hide") === "text");
  await expect(page.locator("thead")).not.toContainText("الوصف");
  await toggleColumn(page, "text");
  await page.waitForURL((url) => !url.searchParams.has("hide"));

  // Scores dialog (design 00).
  await starRow.locator(`[data-view-review="${star.id}"]`).click();
  const scores = page.locator('[data-dialog="review"]');
  await expect(scores.locator("[data-score]")).toHaveCount(5);
  await expect(scores.locator('[data-score="rating"]')).toContainText("التقييم");
  await expect(scores.locator('[data-score="rating"]')).toContainText("4.5");
  await expect(scores.locator('[data-score="rating"] [data-star="half"]')).toHaveCount(1);
  await expect(scores.locator('[data-score="cleanliness"]')).toContainText("النظافة");
  await expect(scores.locator('[data-score="cleanliness"] [data-star="full"]')).toHaveCount(4);
  await expect(scores.locator('[data-score="accuracy"] [data-star="full"]')).toHaveCount(5);
  await expect(scores.locator('[data-score="checkIn"]')).toContainText("تسجيل الوصول");
  await expect(scores.locator('[data-score="communication"]')).toContainText("التواصل");
  await snap(page, "reviews-scores");
  await page.keyboard.press("Escape");
  await expect(scores).toHaveCount(0);

  // Experience reviews: the backend has none yet.
  await nav.getByRole("link", { name: "تقييم التجارب" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/business/reviews/experiences");
  await expect(page.getByRole("heading", { level: 1, name: "تقييم التجارب" })).toBeVisible();
  await expect(page.getByText("لا توجد تقييمات للتجارب بعد")).toBeVisible();
  await snap(page, "reviews-experiences");
});

test("phone width and English", async ({ page }) => {
  test.setTimeout(300_000);
  await login(page, "/ar/business/customers", EN_PHONE);
  const accountId = await seedAccount(`9665${STAMP}81`, { username: `Phone guest ${STAMP}` });
  await seedCustomer(ownerId, accountId, {
    username: `Phone guest ${STAMP}`,
    phone: `9665${STAMP}81`,
    identity_residence: "1234",
    nationality: "Saudi",
    country: "Saudi Arabia",
    city: "Jeddah",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ar/business/customers");
  await expect(customerRow(page, accountId)).toBeVisible();
  await snap(page, "customers-phone");
  await page.goto("/ar/business/customers?add=1");
  await expect(formDialog(page)).toBeVisible();
  await snap(page, "customers-add-phone");
  await page.goto(`/ar/business/customers/${accountId}`);
  await expect(page.locator("[data-customer-name]")).toHaveText(`Phone guest ${STAMP}`);
  await snap(page, "customer-details-phone");
  await page.goto("/ar/business/reviews/units");
  await snap(page, "reviews-phone");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/business/customers");
  await expect(page.getByRole("heading", { level: 1, name: "Customers" })).toBeVisible();
  await expect(page.locator("thead")).toContainText("Customer name");
  await expect(customerRow(page, accountId)).toContainText("National ID");
  await snap(page, "customers-en");
  await page.goto(`/en/business/customers/${accountId}`);
  await expect(page.getByText("Customer information")).toBeVisible();
  await snap(page, "customer-details-en");
  await page.goto("/en/business/reviews/units");
  await expect(page.getByRole("heading", { level: 1, name: "Property reviews" })).toBeVisible();
  await snap(page, "reviews-en");
});
