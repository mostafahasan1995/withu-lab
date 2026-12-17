import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business warehouses and account settings pages against the real backend and web app,
 * in Arabic:
 * 1. المستودعات: empty list, add dialog (field checks, backend unique phone), second warehouse,
 *    columns, search, row menu, details page with products and the e-invoices that sold them,
 *    edit, delete (cancel + confirm), another owner's warehouse never shown or editable;
 * 2. pages of the list (12 warehouses);
 * 3. تسجيل الدخول والامان: phone change with OTP (checks, wrong code, 0000), the new phone logs in;
 * 4. معلومات الموقع: national address saved; ختم وشعار المنشأة: stamp and logo uploaded and shown
 *    through /media (a non-image refused); اشعارات: channels and the masked phone;
 * 5. تعطيل الحساب: cancel, confirm -> logged out, the phone cannot log in again;
 * 6. phone width and English.
 * Every write is checked in the database (and the API where useful).
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");
const E_INVOICE = "App\\Models\\ERP\\Accounting\\ElectronicInvoices\\ElectronicInvoices";

const STAMP = String(Date.now()).slice(-6);
// One account per scenario: the API allows 60 calls a minute per account.
const PHONE = `05${STAMP}11`;
const OTHER_PHONE = `05${STAMP}22`;
const PAGES_PHONE = `05${STAMP}33`;
const SETTINGS_PHONE = `05${STAMP}44`;
const NEW_PHONE = `05${STAMP}45`;
const STOP_PHONE = `05${STAMP}55`;
const EN_PHONE = `05${STAMP}66`;
const stored = (phone: string) => `966${phone.slice(1)}`;
const local = (phone: string) => phone.slice(1);

// Solid-colour images big enough to be seen in the screenshots (stamp 96x96, logo 128x64).
const SEAL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAIAAABt+uBvAAAACXBIWXMAAAABAAAAAQBPJcTWAAAA2ElEQVR4nO3QQRHAIADAMMDYhGAOqVOw65M9EgW9zv2cwbd1O+DvDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFB4AQWZAfqNxDGlAAAAAElFTkSuQmCC",
  "base64",
);
const LOGO_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAIAAAABACAIAAABdtOgoAAAACXBIWXMAAAABAAAAAQBPJcTWAAAAjUlEQVR4nO3RMQ0AMAzAsHIZ9zHcPxg9YikAInnePVps1g/iAQDQDgCAdgAAtAMAoB0AAO0AAGgHAEA7AADaAQDQDgCAdgAAtAMAoB0AAO0AAGgHAEA7AADaAQDQDgCAdgAAtAMAoB0AAO0AAGgHAEA7AADaAQDQDgCAdgAAtAMAoB0AAO0AAGgHAEC7D9+BwzovQ5pOAAAAAElFTkSuQmCC",
  "base64",
);

let db: Client;
let token = "";
let ownerId = "";
const seeded = { cityId: "", city2Id: "" };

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

const W = "/ar/business/inventory/warehouses";
const S = "/ar/business/settings";
const tableRows = (page: Page) => page.locator("tbody tr[data-warehouse-row]");
const rowOf = (page: Page, id: string) => page.locator(`tbody tr[data-warehouse-row="${id}"]`);
const dialogOf = (page: Page) => page.locator('[data-dialog="warehouse-form"]');
const field = (scope: Locator, name: string) => scope.locator(`#warehouse-${name}`);
const errorOf = (scope: Locator, name: string) => scope.locator(`#warehouse-${name}-error`);

async function openMenu(page: Page, id: string, action: "details" | "edit" | "delete") {
  await page.locator(`[data-dropdown="warehouse-${id}"] > summary`).click();
  await page.locator(`[data-dropdown="warehouse-${id}"] [data-action="${action}"]`).click();
}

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

async function fillWarehouse(dialog: Locator, values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) {
    const input = field(dialog, name);
    if (name === "cityId") await input.selectOption(value);
    else await input.fill(value);
  }
}

/** A city to choose (a fresh database has none). */
async function seedCities() {
  for (const [key, name, en] of [
    ["cityId", "الرياض", "Riyadh"],
    ["city2Id", "جدة", "Jeddah"],
  ] as const) {
    const found =
      (await rows(`SELECT id FROM cities WHERE name = $1 AND deleted_at IS NULL LIMIT 1`, [name]))[0] ??
      (await one(
        `INSERT INTO cities (id, name, name_en, updated_at) VALUES (gen_random_uuid(), $1, $2, now()) RETURNING id`,
        [name, en],
      ));
    seeded[key] = String(found.id);
  }
  // The cached translated city list (if any) must not hide the new cities.
  await db.query(`DELETE FROM temp_data WHERE key LIKE 'Cities.%'`);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
  await db.connect();
  await seedCities();
});

test.afterAll(async () => {
  await db?.end();
});

test("warehouses: add, checks, columns, search, details with products and invoices, edit, delete", async ({
  page,
}) => {
  // Another owner's warehouse: never listed, never editable.
  const otherToken = await businessToken(OTHER_PHONE);
  const foreign = await api(
    "POST",
    "business/ERP/Inventory/wareHouse",
    {
      name: "مستودع مالك آخر",
      phone: "0551110000",
      country: "السعودية",
      city_id: seeded.cityId,
      street: "شارع",
      email: `other${STAMP}@example.com`,
    },
    otherToken,
  );
  expect(foreign.status).toBe(200);
  const foreignId = String((foreign.body?.data as Json).id);

  await login(page, W, PHONE);
  await expect(page.getByRole("heading", { level: 1, name: "المستودعات" })).toBeVisible();
  await expect(page.locator('[data-list="warehouses"] [data-state="empty"]')).toContainText(
    "لا توجد مستودعات بعد",
  );
  await expect(page.locator('[data-list="warehouses"] [data-list-total]')).toHaveText(
    "لا توجد مستودعات",
  );
  await snap(page, "warehouses-empty");

  // Add (design 01): the checks of every field, then a valid warehouse.
  await page.locator('[data-add="warehouse"]').click();
  const dialog = dialogOf(page);
  await expect(dialog.getByRole("heading", { name: "اضافة مستودع" })).toBeVisible();
  await expect(dialog).toContainText("يرجى تعبئة المعلومات التالية لإضافة مستودع إلى النظام.");
  await expect(dialog.locator('select[name="dialCode"]')).toHaveValue("966");
  await expect(dialog.locator('select[name="dialCode"] option')).toHaveText(["+966"]);
  await expect(field(dialog, "phone")).toHaveAttribute("placeholder", "000 000 0000");
  await expect(field(dialog, "cityId").locator("option")).toContainText(["اختر المدينة", "الرياض", "جدة"]);
  await snap(page, "design01-add-dialog");
  await dialog.locator("[data-save-warehouse]").click();
  for (const name of ["name", "phone", "country", "cityId", "street", "email"]) {
    await expect(errorOf(dialog, name)).toHaveText("هذا الحقل مطلوب.");
  }
  await fillWarehouse(dialog, {
    name: "مستودع حي الملك",
    phone: "12345",
    country: "السعودية",
    cityId: seeded.cityId,
    street: "طريق الملك فهد",
    email: "not-an-email",
  });
  await dialog.locator("[data-save-warehouse]").click();
  await expect(errorOf(dialog, "phone")).toHaveText("أدخل رقم جوال سعودي صحيح (5XXXXXXXX).");
  await expect(errorOf(dialog, "email")).toHaveText("أدخل بريداً إلكترونياً صحيحاً.");
  await expect(errorOf(dialog, "name")).toHaveCount(0);
  await snap(page, "add-field-errors");
  await fillWarehouse(dialog, { phone: "55 061 0408", email: `king${STAMP}@example.com` });
  await dialog.locator("[data-save-warehouse]").click();
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة المستودع.");
  await expect(dialogOf(page)).toHaveCount(0);
  const first = await one(
    `SELECT id, unique_id, name, phone, country, city_id, street, email, user_id, deleted_at FROM ware_houses WHERE user_id = $1`,
    [ownerId],
  );
  expect(first).toMatchObject({
    name: "مستودع حي الملك",
    phone: "966550610408",
    country: "السعودية",
    city_id: seeded.cityId,
    street: "طريق الملك فهد",
    email: `king${STAMP}@example.com`,
    deleted_at: null,
  });
  const firstId = String(first.id);
  await expect(tableRows(page)).toHaveCount(1);
  const firstRow = rowOf(page, firstId);
  await expect(firstRow).toContainText(`#${first.unique_id}`);
  await expect(firstRow).toContainText("مستودع حي الملك");
  await expect(firstRow).toContainText("966550610408");
  await expect(firstRow).toContainText("الرياض");
  await expect(firstRow.locator('[data-col="productsCount"]')).toHaveText("0");

  // A second warehouse: the backend refuses the same phone for this owner (shown as it says).
  await page.locator('[data-add="warehouse"]').click();
  await fillWarehouse(dialogOf(page), {
    name: "مستودع الورود",
    phone: "0550610408",
    country: "السعودية",
    cityId: seeded.city2Id,
    street: "حي الورود",
    email: `roses${STAMP}@example.com`,
  });
  await dialogOf(page).locator("[data-save-warehouse]").click();
  await expect(dialogOf(page).locator('[data-form-error="backend"]')).toBeVisible();
  await snap(page, "add-backend-unique-phone");
  await expect(field(dialogOf(page), "name")).toHaveValue("مستودع الورود");
  await fillWarehouse(dialogOf(page), { phone: "0550610409" });
  await dialogOf(page).locator("[data-save-warehouse]").click();
  await expect(page.locator('[data-notice="created"]')).toBeVisible();
  const second = await one(
    `SELECT id, city_id, phone FROM ware_houses WHERE user_id = $1 AND name = 'مستودع الورود'`,
    [ownerId],
  );
  expect(second).toMatchObject({ city_id: seeded.city2Id, phone: "966550610409" });
  const secondId = String(second.id);
  await expect(tableRows(page)).toHaveCount(2);
  await expect(page.locator("body")).not.toContainText("مستودع مالك آخر");
  await expect(page.locator('[data-list="warehouses"] [data-list-total]')).toHaveText("مستودعان");
  await expect(page.locator("[data-list-shown]")).toHaveText("عرض 2 من أصل 2 المستودعات");

  // Columns: hide the email column, then show it again.
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator('[data-column="email"]').click();
  await expect(page).toHaveURL(/hide=email/);
  await expect(page.locator('th[data-col="email"]')).toHaveCount(0);
  await expect(page.locator("tbody")).not.toContainText(`king${STAMP}@example.com`);
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator('[data-column="email"]').click();
  await expect(page.locator('th[data-col="email"]')).toHaveCount(1);

  // Search by name.
  await page.locator("#warehouses-search").fill("الورود");
  await page.locator("#warehouses-search").press("Enter");
  await expect(page).toHaveURL(/q=/);
  await expect(tableRows(page)).toHaveCount(1);
  await expect(rowOf(page, secondId)).toBeVisible();
  await page.locator("#warehouses-search").fill("لا يوجد");
  await page.locator("#warehouses-search").press("Enter");
  await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد نتائج");
  await page.getByRole("link", { name: "مسح البحث" }).click();
  await expect(tableRows(page)).toHaveCount(2);

  // Products and a sales e-invoice of the first warehouse (seeded like the inventory pages make them).
  const unit = await one(
    `INSERT INTO product_units (id, user_id, name, symbol, updated_at) VALUES (gen_random_uuid(), $1, 'حبة', 'pc', now()) RETURNING id`,
    [ownerId],
  );
  const category = await one(
    `INSERT INTO product_categories (id, user_id, name, updated_at) VALUES (gen_random_uuid(), $1, 'مشروبات', now()) RETURNING id`,
    [ownerId],
  );
  const tea = await one(
    `INSERT INTO products (id, user_id, ware_house_id, name, code, count, purchase_price, selling_price, for_sale, product_unit_id, purchase_unit_id, product_category_id, updated_at)
     VALUES (gen_random_uuid(), $1, $2, 'شاي أخضر', 'T-1', 7, 2.5, 4, true, $3, $3, $4, now()) RETURNING id`,
    [ownerId, firstId, unit.id, category.id],
  );
  const sugar = await one(
    `INSERT INTO products (id, user_id, ware_house_id, name, code, updated_at)
     VALUES (gen_random_uuid(), $1, $2, 'سكر', 'S-1', now()) RETURNING id`,
    [ownerId, secondId],
  );
  const invoice = await one(
    `INSERT INTO electronic_invoices (id, invoice_type, supply_date, date, status, client_name, "from", payment_methods, "total_including_VAT", updated_at)
     VALUES (gen_random_uuid(), 'simplified', '2026-12-01', '2026-12-01', 'paid', 'سالم العتيبي', $1, '[]', 23, now()) RETURNING id, unique_id`,
    [ownerId],
  );
  for (const [item, name, qty] of [
    [tea.id, "شاي أخضر", 2],
    [sugar.id, "سكر", 1],
  ] as const) {
    await db.query(
      `INSERT INTO electronic_invoice_products (id, item_id, item_name, category_name, quantity, invoiceable_type, invoiceable_id, updated_at)
       VALUES (gen_random_uuid(), $1, $2, 'مشروبات', $3, $4, $5, now())`,
      [item, name, qty, E_INVOICE, invoice.id],
    );
  }
  // A purchase invoice that bought tea (and sugar for the other warehouse).
  const purchase = await one(
    `INSERT INTO accounting_invoices (id, invoice_number, user_id, supplier_name, release_date, status, type, total_balance, updated_at)
     VALUES (gen_random_uuid(), $2, $1, 'مورد الشاي', '2026-11-20', 'approved', 'purchase', 57.5, now()) RETURNING id, unique_id`,
    [ownerId, `SUP-${STAMP}`],
  );
  for (const [product, count, total] of [
    [tea.id, 20, 50],
    [sugar.id, 3, 7.5],
  ] as const) {
    await db.query(
      `INSERT INTO product_invoices (id, user_id, product_id, invoice_id, count, total, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, now())`,
      [ownerId, product, purchase.id, count, total],
    );
  }
  await page.reload();
  await expect(rowOf(page, firstId).locator('[data-col="productsCount"]')).toHaveText("1");

  // Row menu (design 00): details, edit, delete.
  await page.locator(`[data-dropdown="warehouse-${firstId}"] > summary`).click();
  const menu = page.locator(`[data-dropdown="warehouse-${firstId}"]`);
  await expect(menu.locator("[data-action]")).toHaveText(["تفاصيل", "تعديل", "حذف"]);
  await snap(page, "design00-list-row-menu");
  await menu.locator('[data-action="details"]').click();
  await page.waitForURL(`**${W}/${firstId}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("مستودع حي الملك");
  await expect(page.locator(`[data-warehouse="${firstId}"]`)).toContainText(`king${STAMP}@example.com`);
  await expect(page.locator(`[data-warehouse="${firstId}"]`)).toContainText("السعودية - الرياض - طريق الملك فهد");
  const products = page.locator("tbody tr[data-product-row]");
  await expect(products).toHaveCount(1);
  for (const text of ["T-1", "شاي أخضر", "مشروبات", "حبة", "7", "2.5", "4"]) {
    await expect(products.first()).toContainText(text);
  }
  await snap(page, "details-products");

  // "الفواتير": sales and purchase invoices, labelled, with only this warehouse's lines.
  await page.locator('[data-tab="invoices"]').click();
  await page.waitForURL(/tab=invoices/);
  await expect(page.locator('[data-list="warehouse-sales"] h2')).toHaveText("فواتير المبيعات");
  await expect(page.locator('[data-list="warehouse-purchases"] h2')).toHaveText("فواتير المشتريات");
  const invoices = page.locator('tbody tr[data-invoice-kind="sales"]');
  await expect(invoices).toHaveCount(1);
  await expect(invoices.first()).toContainText(`#${invoice.unique_id}`);
  await expect(invoices.first()).toContainText("01/12/2026");
  await expect(invoices.first()).toContainText("مبسطة");
  await expect(invoices.first()).toContainText("سالم العتيبي");
  await expect(invoices.first()).toContainText("شاي أخضر × 2");
  await expect(invoices.first()).not.toContainText("سكر");
  await expect(invoices.first()).toContainText("مدفوعة");
  await expect(invoices.first()).toContainText("23");
  const bought = page.locator('tbody tr[data-invoice-kind="purchases"]');
  await expect(bought).toHaveCount(1);
  for (const text of [`#${purchase.unique_id}`, `SUP-${STAMP}`, "20/11/2026", "مورد الشاي", "شاي أخضر × 20", "معتمدة", "57.5"]) {
    await expect(bought.first()).toContainText(text);
  }
  await expect(bought.first()).not.toContainText("سكر");
  const fromApi = await api("GET", `business/ERP/Inventory/wareHouse/${firstId}/invoices`);
  expect(fromApi.status).toBe(200);
  expect((fromApi.body?.data as { total: number }).total).toBe(1);
  const purchasesApi = await api("GET", `business/ERP/Inventory/wareHouse/${firstId}/invoices?type=purchases`);
  expect(purchasesApi.status).toBe(200);
  expect((purchasesApi.body?.data as { data: Json[] }).data.map((row) => row.id)).toEqual([purchase.id]);
  await snap(page, "details-invoices");

  // The list's row buttons open the same tabs.
  await page.goto(W);
  await rowOf(page, secondId).locator('[data-row-link="invoices"]').click();
  await page.waitForURL(`**${W}/${secondId}?tab=invoices`);
  await expect(page.locator('tbody tr[data-invoice-kind="sales"]')).toContainText("سكر × 1");
  await expect(page.locator('tbody tr[data-invoice-kind="purchases"]')).toContainText("سكر × 3");
  await page.goto(W);
  await rowOf(page, secondId).locator('[data-row-link="products"]').click();
  await page.waitForURL(`**${W}/${secondId}`);
  await expect(page.locator("tbody tr[data-product-row]")).toContainText("سكر");

  // Another owner's warehouse: its details are a 404, its edit dialog does not open.
  const missing = await page.goto(`${W}/${foreignId}`);
  expect(missing?.status()).toBe(404);
  await page.goto(`${W}?edit=${foreignId}`);
  await expect(page.locator('[data-notice="not_found"]')).toBeVisible();
  await expect(dialogOf(page)).toHaveCount(0);

  // Edit (design 02).
  await page.goto(W);
  await openMenu(page, firstId, "edit");
  const edit = dialogOf(page);
  await expect(edit.getByRole("heading", { name: "تعديل مستودع" })).toBeVisible();
  await expect(field(edit, "name")).toHaveValue("مستودع حي الملك");
  await expect(field(edit, "phone")).toHaveValue("550610408");
  await expect(field(edit, "cityId")).toHaveValue(seeded.cityId);
  await snap(page, "design02-edit-dialog");
  await fillWarehouse(edit, { name: "مستودع حي الملك الرئيسي", cityId: seeded.city2Id, street: "طريق العليا" });
  await edit.locator("[data-save-warehouse]").click();
  await expect(page.locator('[data-notice="updated"]')).toHaveText("تم حفظ تعديلات المستودع.");
  expect(
    await one(`SELECT name, city_id, street, phone FROM ware_houses WHERE id = $1`, [firstId]),
  ).toEqual({
    name: "مستودع حي الملك الرئيسي",
    city_id: seeded.city2Id,
    street: "طريق العليا",
    phone: "966550610408",
  });
  await expect(rowOf(page, firstId)).toContainText("جدة");
  // The other owner's warehouse is untouched by our session.
  expect((await one(`SELECT name FROM ware_houses WHERE id = $1`, [foreignId])).name).toBe("مستودع مالك آخر");

  // Delete (design 03): cancel keeps it, confirm soft-deletes it.
  await openMenu(page, secondId, "delete");
  const confirm = page.locator('[data-dialog="delete"]');
  await expect(confirm).toContainText("هل أنت متأكد من حذف المستودع؟");
  await expect(confirm).toContainText("لا يمكنك استعادة المستودع بعد حذفه!");
  await snap(page, "design03-delete-dialog");
  await page.locator("#warehouse-delete-cancel").click();
  await expect(confirm).toHaveCount(0);
  expect((await one(`SELECT deleted_at FROM ware_houses WHERE id = $1`, [secondId])).deleted_at).toBeNull();
  await openMenu(page, secondId, "delete");
  await page.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toHaveText("تم حذف المستودع.");
  expect((await one(`SELECT deleted_at FROM ware_houses WHERE id = $1`, [secondId])).deleted_at).not.toBeNull();
  await expect(tableRows(page)).toHaveCount(1);
  await snap(page, "warehouses-after-delete");

  // The deleted warehouse's phone and email can be used again.
  await page.locator('[data-add="warehouse"]').click();
  await fillWarehouse(dialogOf(page), {
    name: "مستودع الورود الجديد",
    phone: "0550610409",
    country: "السعودية",
    cityId: seeded.city2Id,
    street: "حي الورود",
    email: `roses${STAMP}@example.com`,
  });
  await dialogOf(page).locator("[data-save-warehouse]").click();
  await expect(page.locator('[data-notice="created"]')).toBeVisible();
  expect(
    await one(
      `SELECT phone, email FROM ware_houses WHERE user_id = $1 AND name = 'مستودع الورود الجديد' AND deleted_at IS NULL`,
      [ownerId],
    ),
  ).toEqual({ phone: "966550610409", email: `roses${STAMP}@example.com` });
  await expect(tableRows(page)).toHaveCount(2);
});

test("warehouses: pages of the list", async ({ page }) => {
  await login(page, W, PAGES_PHONE);
  for (let i = 1; i <= 12; i++) {
    await db.query(
      `INSERT INTO ware_houses (id, user_id, name, phone, country, city_id, street, email, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, 'السعودية', $4, 'شارع', $5, now() - ($6 || ' minutes')::interval, now())`,
      [ownerId, `مستودع ${i}`, `96655000${String(i).padStart(4, "0")}`, seeded.cityId, `w${i}-${STAMP}@example.com`, String(i)],
    );
  }
  await page.reload();
  await expect(tableRows(page)).toHaveCount(10);
  await expect(page.locator("[data-list-shown]")).toHaveText("عرض 10 من أصل 12 المستودعات");
  await page.getByRole("link", { name: "الصفحة 2" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(tableRows(page)).toHaveCount(2);
  await expect(page.locator("tbody")).toContainText("مستودع 12");
  await snap(page, "warehouses-page-2");
});

test("settings: phone change with OTP, national address, stamp and logo, notifications", async ({
  page,
}) => {
  await login(page, `${S}/security`, SETTINGS_PHONE);

  // تسجيل الدخول والامان (design 00).
  await expect(page.getByRole("heading", { level: 1, name: "تسجيل الدخول والامان" })).toBeVisible();
  await expect(page.locator("[data-current-phone]")).toContainText(stored(SETTINGS_PHONE));
  await expect(page.locator('[data-action="deactivate"]')).toHaveText("تعطيل الحساب");
  await snap(page, "design-account00-security");

  await page.locator('[data-action="update-phone"]').click();
  const phoneDialog = page.locator('[data-dialog="phone"]');
  await expect(phoneDialog.getByRole("heading", { name: "تحديث رقم الجوال" })).toBeVisible();
  await snap(page, "security-phone-dialog");
  await page.locator("#settings-phone").fill("0612345678");
  await page.locator('[data-phone-submit="phone"]').click();
  await expect(page.locator("#settings-phone-error")).toHaveText("أدخل رقم جوال سعودي صحيح (5XXXXXXXX).");
  await page.locator("#settings-phone").fill(local(SETTINGS_PHONE));
  await page.locator('[data-phone-submit="phone"]').click();
  await expect(page.locator("#settings-phone-error")).toHaveText("هذا هو رقمك الحالي.");
  await page.locator("#settings-phone").fill(local(NEW_PHONE));
  await page.locator('[data-phone-submit="phone"]').click();
  await expect(page.locator("[data-code-sent]")).toContainText(stored(NEW_PHONE));
  const pending = await one(
    `SELECT new_phone FROM phone_confirmations WHERE user_id = $1`,
    [ownerId],
  );
  expect(pending.new_phone).toBe(stored(NEW_PHONE));
  await page.locator("#settings-code").fill(OTP === "1111" ? "2222" : "1111");
  await page.locator('[data-phone-submit="code"]').click();
  await expect(page.locator("#settings-code-error")).toHaveText("رمز التحقق غير صحيح أو منتهي الصلاحية.");
  await snap(page, "security-phone-wrong-code");
  await page.locator("#settings-code").fill(OTP);
  await page.locator('[data-phone-submit="code"]').click();
  await expect(page.locator('[data-notice="phone_updated"]')).toBeVisible();
  await expect(page.locator("[data-current-phone]")).toContainText(stored(NEW_PHONE));
  expect((await one(`SELECT phone FROM users WHERE id = $1`, [ownerId])).phone).toBe(stored(NEW_PHONE));
  // The new phone logs in to the same account; the old one would make a new account.
  const again = await businessToken(NEW_PHONE);
  expect(subOf(again)).toBe(ownerId);
  token = again;
  await snap(page, "security-phone-updated");

  // معلومات الموقع (design 01).
  await page.goto(`${S}/location`);
  await expect(page.getByRole("heading", { level: 1, name: "معلومات الموقع" })).toBeVisible();
  await expect(page.locator('img[src="/business/national-address.webp"]')).toBeVisible();
  const address = {
    country: "السعودية",
    neighborhood: "الورود",
    street: "الرياض، حي الورود",
    buildingNum: "1234",
    postalCode: "12251",
    subNumber: "5678",
  };
  // Building number exactly 4 digits, postal code exactly 5 (checked before saving).
  await page.locator("#location-buildingNum").fill("12");
  await page.locator("#location-postalCode").fill("1234");
  await page.locator("[data-save-location]").click();
  await expect(page.locator("#location-buildingNum-error")).toHaveText("رقم المبنى 4 أرقام بالضبط.");
  await expect(page.locator("#location-postalCode-error")).toHaveText("الرمز البريدي 5 أرقام بالضبط.");
  expect((await one(`SELECT national_address_building_num FROM users WHERE id = $1`, [ownerId])).national_address_building_num).toBeNull();
  await snap(page, "location-digit-errors");
  // The backend refuses it too.
  const refused = await api("POST", "business/updateProfileBusiness", { national_address_postal_code: "1234" });
  expect(refused.status).toBe(400);
  for (const [name, value] of Object.entries(address)) {
    await page.locator(`#location-${name}`).fill(value);
  }
  await snap(page, "design-account01-location");
  await page.locator("[data-save-location]").click();
  await expect(page.locator('[data-notice="saved"]')).toHaveText("تم حفظ التغييرات.");
  expect(
    await one(
      `SELECT national_address_country, national_address_neighborhood, national_address_street,
              national_address_building_num, national_address_postal_code, national_address_sub_number
       FROM users WHERE id = $1`,
      [ownerId],
    ),
  ).toEqual({
    national_address_country: "السعودية",
    national_address_neighborhood: "الورود",
    national_address_street: "الرياض، حي الورود",
    national_address_building_num: "1234",
    national_address_postal_code: "12251",
    national_address_sub_number: "5678",
  });
  // Opened again without the notice, so the next save's notice is a new one.
  await page.goto(`${S}/location`);
  await expect(page.locator('[data-notice="saved"]')).toHaveCount(0);
  await expect(page.locator("#location-street")).toHaveValue("الرياض، حي الورود");
  // An emptied field is cleared.
  await page.locator("#location-subNumber").fill("");
  await page.locator("[data-save-location]").click();
  await expect(page.locator('[data-notice="saved"]')).toBeVisible();
  expect((await one(`SELECT national_address_sub_number FROM users WHERE id = $1`, [ownerId])).national_address_sub_number).toBe("");

  // ختم وشعار المنشأة (design 02).
  await page.goto(`${S}/branding`);
  await expect(page.getByRole("heading", { level: 1, name: "ختم وشعار المنشأة" })).toBeVisible();
  await expect(page.locator('[data-branding="seal"]')).toContainText("اختر الملف من جهازك");
  await expect(page.locator('[data-branding="logo"]')).toContainText("استعراض الملفات");
  await snap(page, "design-account02-branding");
  await page.locator("#branding-logo").setInputFiles({ name: "logo.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
  await expect(page.locator("#branding-logo-error")).toHaveText("اختر صورة JPG أو PNG أو WebP.");
  await expect(page.locator("[data-save-branding]")).toBeDisabled();
  await page.locator("#branding-seal").setInputFiles({ name: "seal.png", mimeType: "image/png", buffer: SEAL_PNG });
  await page.locator("#branding-logo").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: LOGO_PNG });
  await expect(page.locator('[data-branding="seal"] img[data-branding-preview="new"]')).toBeVisible();
  await expect(page.locator('[data-branding="logo"] img[data-branding-preview="new"]')).toBeVisible();
  await snap(page, "branding-picked");
  await page.locator("[data-save-branding]").click();
  await expect(page.locator('[data-notice="saved"]')).toBeVisible();
  const images = await one(`SELECT seal, logo FROM users WHERE id = $1`, [ownerId]);
  expect(String(images.seal)).toMatch(/^images\/Business\/Seal\/.+\.png$/);
  expect(String(images.logo)).toMatch(/^images\/Business\/Logo\/.+\.png$/);
  for (const name of ["seal", "logo"]) {
    const img = page.locator(`[data-branding="${name}"] img[data-branding-preview="saved"]`);
    await expect(img).toHaveAttribute("src", `/media/${images[name]}`);
    await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
  await snap(page, "branding-saved");

  // اشعارات (design 03).
  await page.goto(`${S}/notifications`);
  await expect(page.getByRole("heading", { level: 1, name: "اشعارات" })).toBeVisible();
  await expect(page.locator("[data-notification-group]")).toHaveCount(4);
  await expect(page.locator("[data-sms-note]")).toContainText(`+966 ** *** ${NEW_PHONE.slice(-4)}`);
  await expect(page.locator("body")).not.toContainText("Airbnb");
  await expect(page.locator("[data-sms-note]")).toContainText("من With U على");
  await expect(page.locator("[data-sms-note]")).toContainText("حدّث إعدادات رقم هاتفك في صفحة المعلومات الشخصية.");
  await expect(page.locator('[data-notification-group="reminders"] > *')).toHaveText([
    "التذكيرات",
    "احصل على تذكيرات مهمة حول حجوزاتك ومساكنك ونشاط حسابك.",
    "التذكيرات",
    "على: البريد الإلكتروني",
  ]);
  await snap(page, "design-account03-notifications");
});

test("settings: deactivate the account", async ({ page }) => {
  await login(page, `${S}/security`, STOP_PHONE);
  await page.locator('[data-action="deactivate"]').click();
  const confirm = page.locator('[data-dialog="deactivate"]');
  await expect(confirm).toContainText("هل أنت متأكد من تعطيل الحساب؟");
  await snap(page, "security-deactivate-dialog");
  await page.locator("#deactivate-cancel").click();
  await expect(confirm).toHaveCount(0);
  expect((await one(`SELECT deleted_at FROM users WHERE id = $1`, [ownerId])).deleted_at).toBeNull();

  await page.locator('[data-action="deactivate"]').click();
  await page.locator("[data-confirm-deactivate]").click();
  await page.waitForURL((url) => url.pathname === "/ar/login");
  expect((await one(`SELECT deleted_at FROM users WHERE id = $1`, [ownerId])).deleted_at).not.toBeNull();
  // Logged out: the business area sends back to the login page; the phone cannot log in.
  await page.goto(`${S}/security`);
  await page.waitForURL((url) => url.pathname === "/ar/login");
  const blocked = await api("POST", "business/login", { phone: STOP_PHONE, type_message: "sms" }, "");
  expect(blocked.status).toBe(403);
  await snap(page, "security-deactivated-login");
});

test("phone width and English", async ({ page }) => {
  await login(page, W, EN_PHONE);
  await db.query(
    `INSERT INTO ware_houses (id, user_id, name, phone, country, city_id, street, email, updated_at)
     VALUES (gen_random_uuid(), $1, 'Main store', '966551119999', 'Saudi Arabia', $2, 'King Fahd Rd', $3, now())`,
    [ownerId, seeded.cityId, `en${STAMP}@example.com`],
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(tableRows(page)).toHaveCount(1);
  await snap(page, "phone-warehouses");
  await page.goto(`${S}/security`);
  await expect(page.locator("[data-current-phone]")).toBeVisible();
  await snap(page, "phone-security");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/business/inventory/warehouses");
  await expect(page.getByRole("heading", { level: 1, name: "Warehouses" })).toBeVisible();
  await expect(page.locator("thead")).toContainText("Products count");
  await expect(rowOf(page, String((await one(`SELECT id FROM ware_houses WHERE user_id = $1`, [ownerId])).id))).toContainText("Riyadh");
  await snap(page, "en-warehouses");
  await page.goto("/en/business/settings/branding");
  await expect(page.getByRole("heading", { level: 1, name: "Stamp and logo" })).toBeVisible();
  await snap(page, "en-branding");
});
