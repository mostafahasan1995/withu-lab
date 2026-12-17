import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business e-invoices and bank accounts pages against the real backend and web app, in
 * Arabic:
 * 1. الحسابات البنكية: empty list, add dialog (required fields, IBAN format, chart accounts),
 *    a second account, search, IBAN column, edit (account cleared), delete (cancel, confirm),
 *    another owner's account never shown nor readable;
 * 2. الفواتير الالكترونية: empty list, the add page (checks; a tax invoice with two lines, a
 *    fixed-price product, fold / add / remove lines, discount, insurance, coupon, live summary;
 *    a second invoice without VAT), search, columns, details page, record a payment (more than
 *    the balance refused, part, then the rest), another owner never sees them, ZATCA not called
 *    (the owner is not onboarded: the document stays "not_onboarded");
 * 3. phone width and English.
 * Every write is checked in the database (and the API where useful).
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
// One account per scenario: the API allows 60 calls a minute per account.
const BANK_PHONE = `05${STAMP}61`;
const INVOICE_PHONE = `05${STAMP}62`;
const OTHER_PHONE = `05${STAMP}63`;
const SMALL_PHONE = `05${STAMP}65`;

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
const money = (v: unknown) => Number(v).toFixed(2);
/** `YYYY-MM-DD` in app time (Asia/Riyadh), `days` from today. */
const riyadhDay = (days = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(
    new Date(Date.now() + days * 86_400_000),
  );
const TODAY = riyadhDay();
const INVOICE_DAY = riyadhDay(3);
const dateOf = (v: unknown) => {
  const d = v as Date;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

let shot = 0;
async function snap(page: Page, name: string) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: true,
  });
}

const tableRows = (page: Page) => page.locator("tbody tr[data-row]");
const row = (page: Page, id: string) => page.locator(`tbody tr[data-row="${id}"]`);

async function openMenu(page: Page, prefix: string, id: string, action: string) {
  await page.locator(`[data-dropdown="${prefix}-${id}"] > summary`).click();
  await page.locator(`[data-dropdown="${prefix}-${id}"] [data-action="${action}"]`).click();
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
  // The owner's chart of accounts (seeded on first use when the sign-up event did not).
  expect((await api("GET", "business/ERP/Accounting/COA/account-tree/index")).status).toBe(200);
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

/* ------------------------------------------------------------------ bank accounts */

test("bank accounts: add, checks, search, columns, edit, delete, other owner", async ({ page }) => {
  await login(page, "/ar/business/bank-accounts", BANK_PHONE);
  await expect(page.getByRole("heading", { level: 1, name: "الحسابات البنكية" })).toBeVisible();
  await expect(page.getByText("لا توجد حسابات بنكية بعد")).toBeVisible();
  await snap(page, "banks-empty");

  // The chart account the design shows: "01.02.02.01 – …" (a bank account of the owner's chart).
  const chart = await one(
    `SELECT id, code, name_ar FROM account_trees WHERE user_id = $1 AND code = '01.02.02.01' AND deleted_at IS NULL`,
    [ownerId],
  );
  const chartLabel = `${chart.code} – ${chart.name_ar}`;
  // "(شبكة)": the card / mada settlement account of the chart (01.02.01.03), not a bank account.
  const network = await one(
    `SELECT id, code, name_ar FROM account_trees WHERE user_id = $1 AND code = '01.02.01.03' AND deleted_at IS NULL`,
    [ownerId],
  );
  const networkLabel = `${network.code} – ${network.name_ar}`;

  // Add: every required field, then a bad IBAN.
  await page.locator('[data-add="bank-account"]').first().click();
  const dialog = page.locator('[data-dialog="bank-form"]');
  await expect(dialog.getByRole("heading", { name: "إنشاء حساب بنكي" })).toBeVisible();
  await expect(dialog.locator("#bank-transferAccount option", { hasText: chartLabel })).toHaveCount(1);
  await expect(dialog.locator("#bank-transferAccount option", { hasText: networkLabel })).toHaveCount(0);
  await expect(dialog.locator("#bank-networkAccount option", { hasText: networkLabel })).toHaveCount(1);
  await expect(dialog.locator("#bank-networkAccount option", { hasText: chartLabel })).toHaveCount(0);
  // The design's labels, without "*".
  await expect(dialog.locator('label[for="bank-iban"]')).toHaveText("رقم الأيبان");
  await expect(dialog.locator('label[for="bank-bankName"]')).toHaveText("اسم البنك");
  await dialog.locator("[data-save-bank]").click();
  for (const name of ["bankName", "accountName", "accountNumber", "iban"]) {
    await expect(dialog.locator(`#bank-${name}-error`)).toHaveText("هذا الحقل مطلوب.");
  }
  await dialog.locator("#bank-bankName").fill("بنك الرياض");
  await dialog.locator("#bank-accountName").fill("شركة معكم لبيوت العطلات");
  await dialog.locator("#bank-accountNumber").fill("900375842030004");
  await dialog.locator("#bank-iban").fill("12345");
  await dialog.locator("[data-save-bank]").click();
  await expect(dialog.locator("#bank-iban-error")).toContainText("رقم الأيبان غير صحيح");
  await expect(dialog.locator("#bank-bankName-error")).toHaveCount(0);
  await dialog.locator("#bank-iban").fill("sa90 0375 8420 3000 4000 0000");
  await dialog.locator("#bank-transferAccount").selectOption(String(chart.id));
  await dialog.locator("#bank-networkAccount").selectOption(String(network.id));
  // The fixed IBAN drops its error.
  await expect(dialog.locator("#bank-iban-error")).toHaveCount(0);
  await expect(dialog.locator("[data-field-error]")).toHaveCount(0);
  await snap(page, "banks-add-dialog");
  await dialog.locator("[data-save-bank]").click();
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة الحساب البنكي.");
  const first = await one(`SELECT * FROM bank_accounts WHERE user_id = $1`, [ownerId]);
  expect(first).toMatchObject({
    bank_name: "بنك الرياض",
    account_name: "شركة معكم لبيوت العطلات",
    account_number: "900375842030004",
    iban_number: "SA9003758420300040000000",
    account_tree_bank: chart.id,
    account_tree_network: network.id,
    deleted_at: null,
  });
  const firstId = String(first.id);
  await expect(row(page, firstId)).toContainText("بنك الرياض");
  await expect(row(page, firstId)).toContainText(`#${first.unique_id}`);

  // A second account (from the empty-free list's add button), no chart accounts.
  await page.locator('[data-add="bank-account"]').first().click();
  await dialog.locator("#bank-bankName").fill("مصرف الراجحي");
  await dialog.locator("#bank-accountName").fill("حساب التشغيل");
  await dialog.locator("#bank-accountNumber").fill("608010167519");
  await dialog.locator("#bank-iban").fill("SA0380000000608010167519");
  await dialog.locator("[data-save-bank]").click();
  await expect(page.locator('[data-notice="created"]')).toBeVisible();
  const second = await one(`SELECT * FROM bank_accounts WHERE user_id = $1 AND bank_name = 'مصرف الراجحي'`, [ownerId]);
  expect(second.account_tree_bank).toBeNull();
  await expect(tableRows(page)).toHaveCount(2);
  await expect(page.locator("[data-list-total]")).toHaveText("حسابان بنكيان");

  // Another owner's account: never listed, and not readable by id.
  const otherToken = await businessToken(OTHER_PHONE);
  const foreign = await api(
    "POST",
    "business/ERP/bankAccounts",
    { bank_name: "بنك آخر", account_name: "مالك آخر", account_number: "111", iban_number: "SA0380000000608010167000" },
    otherToken,
  );
  expect(foreign.status).toBe(201);
  const foreignId = String((foreign.body?.data as Json).id);
  expect((await api("GET", `business/ERP/bankAccounts/${foreignId}`)).body?.data).toBeNull();
  const edited = await api("PUT", `business/ERP/bankAccounts/${foreignId}`, { account_name: "x" });
  expect(edited.status).toBe(400);
  await page.reload();
  await expect(row(page, foreignId)).toHaveCount(0);
  await expect(page.getByText("بنك آخر")).toHaveCount(0);

  // Search, then the IBAN column.
  await page.locator("#bank-search").fill("الراجحي");
  await page.locator("#bank-search").press("Enter");
  await expect(tableRows(page)).toHaveCount(1);
  await expect(row(page, String(second.id))).toBeVisible();
  await page.locator("#bank-search").fill("لا يوجد بنك بهذا الاسم");
  await page.locator("#bank-search").press("Enter");
  await expect(page.getByText("لا توجد حسابات مطابقة")).toBeVisible();
  await page.getByRole("link", { name: "مسح البحث" }).click();
  await expect(tableRows(page)).toHaveCount(2);
  // The box shows what the table is filtered by: nothing.
  await expect(page.locator("#bank-search")).toHaveValue("");
  await expect(page.locator('th[data-col="iban"]')).toHaveCount(0);
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator('[data-column="iban"]').click();
  await expect(page.locator('th[data-col="iban"]')).toHaveText("رقم الأيبان");
  await expect(row(page, firstId).locator('td[data-col="iban"]')).toHaveText("SA9003758420300040000000");
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator('[data-column="iban"]').click();
  await expect(page.locator('th[data-col="iban"]')).toHaveCount(0);

  // Row menu (design 0) and edit (design 2): rename, clear the network account.
  await page.locator(`[data-dropdown="bank-${firstId}"] > summary`).click();
  await expect(page.locator(`[data-dropdown="bank-${firstId}"] [data-action="edit"]`)).toHaveText("تعديل");
  await expect(page.locator(`[data-dropdown="bank-${firstId}"] [data-action="delete"]`)).toHaveText("حذف");
  await snap(page, "banks-list-menu");
  await page.locator(`[data-dropdown="bank-${firstId}"] [data-action="edit"]`).click();
  await expect(dialog.getByRole("heading", { name: "تعديل حساب بنكي" })).toBeVisible();
  await expect(dialog.locator("#bank-iban")).toHaveValue("SA9003758420300040000000");
  await expect(dialog.locator("#bank-transferAccount")).toHaveValue(String(chart.id));
  await snap(page, "banks-edit-dialog");
  await dialog.locator("#bank-accountName").fill("شركة معكم - الحساب الرئيسي");
  await dialog.locator("#bank-networkAccount").selectOption("");
  await dialog.locator("[data-save-bank]").click();
  await expect(page.locator('[data-notice="updated"]')).toHaveText("تم حفظ الحساب البنكي.");
  const updated = await one(`SELECT * FROM bank_accounts WHERE id = $1`, [firstId]);
  expect(updated).toMatchObject({
    account_name: "شركة معكم - الحساب الرئيسي",
    account_tree_bank: chart.id,
    account_tree_network: null,
    iban_number: "SA9003758420300040000000",
  });

  // Delete (design 3): cancel keeps it, confirm removes it.
  await openMenu(page, "bank", String(second.id), "delete");
  const del = page.locator('[data-dialog="delete"]');
  await expect(del.getByRole("heading", { name: "هل أنت متأكد من حذف الحساب البنكي؟" })).toBeVisible();
  await snap(page, "banks-delete-dialog");
  await del.getByRole("link", { name: "إلغاء" }).click();
  await expect(del).toHaveCount(0);
  expect((await one(`SELECT deleted_at FROM bank_accounts WHERE id = $1`, [second.id])).deleted_at).toBeNull();
  await openMenu(page, "bank", String(second.id), "delete");
  await del.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toHaveText("تم حذف الحساب البنكي.");
  expect((await one(`SELECT deleted_at FROM bank_accounts WHERE id = $1`, [second.id])).deleted_at).not.toBeNull();
  await expect(tableRows(page)).toHaveCount(1);
  await expect(page.locator("#bank-search")).toHaveValue("");
  await snap(page, "banks-list");
});

/* ------------------------------------------------------------------ e-invoices */

test("e-invoices: add page, two invoices, search, columns, details, payments, other owner", async ({ page }) => {
  await login(page, "/ar/business/e-invoices", INVOICE_PHONE);
  await expect(page.getByRole("heading", { level: 1, name: "الفواتير الالكترونية" })).toBeVisible();
  await expect(page.getByText("لا توجد فواتير بعد")).toBeVisible();
  await snap(page, "invoices-empty");

  // What the form offers: a tax rate (admin reference data), two products, one customer.
  const tax = await one(
    `INSERT INTO taxes (id, name, value, updated_at) VALUES (gen_random_uuid(), $1, 15, now()) RETURNING id, name`,
    [`ضريبة القيمة المضافة ${STAMP}`],
  );
  const room = await one(
    `INSERT INTO products (id, user_id, name, code, count, for_sale, selling_price, updated_at)
     VALUES (gen_random_uuid(), $1, 'غرفة ديلوكس', $2, 5, true, 100, now()) RETURNING id`,
    [ownerId, `R${STAMP}`],
  );
  const service = await one(
    `INSERT INTO products (id, user_id, name, code, count, for_sale, selling_price, updated_at)
     VALUES (gen_random_uuid(), $1, 'خدمة تنظيف', $2, 10, false, 0, now()) RETURNING id`,
    [ownerId, `S${STAMP}`],
  );
  // The owner's coupon (pricing coupons): fixed 50, active, in its period, 3 uses.
  const COUPON = `INV${STAMP}`;
  const coupon = await one(
    `INSERT INTO coupons (id, name, code, num_usage, remaining_usage, status, type_coupon, value_coupon, "from", "to", user_id, updated_at)
     VALUES (gen_random_uuid(), 'كوبون الفواتير', $1, 3, 0, 'active', 'fixed', 50, $2::date, $3::date, $4, now()) RETURNING id`,
    [COUPON, riyadhDay(-1), riyadhDay(10), ownerId],
  );
  const added = await api("POST", "business/CustomerList/add", {
    username: "تعميد",
    phone: `9665${STAMP}64`,
    identity_residence: "1012345678",
    identity_type: "identity",
    nationality: "سعودي",
    country: "السعودية",
    city: "الرياض",
    type: "company",
    company_name: "تعميد",
    tax_number: "355555555555553",
  });
  expect([200, 201]).toContain(added.status);
  const tenant = await one(`SELECT id FROM business_tenants WHERE user_id = $1 AND username = 'تعميد'`, [ownerId]);

  // The add page (design 1).
  await page.locator('[data-add="invoice"]').first().click();
  await page.waitForURL("**/ar/business/e-invoices/new");
  await expect(page.getByRole("heading", { level: 1, name: "اضافة فاتورة" })).toBeVisible();
  const form = page.locator("[data-invoice-form]");
  await expect(form.getByText("المعلومات", { exact: true })).toBeVisible();
  await expect(form.getByText("بنود الفاتورة", { exact: true })).toBeVisible();
  await expect(form.getByText("خيارات اضافية", { exact: true })).toBeVisible();
  await expect(form.locator('[data-sum="total"]')).toHaveText("0.00 SAR");

  // Nothing filled: the checks.
  await form.locator("[data-create-invoice]").click();
  await expect(form.locator('[data-form-error="invalid"]')).toBeVisible();
  for (const id of ["type", "customer", "line.0.name", "line.0.product", "line.0.unit", "line.0.price", "line.0.tax", "line.0.category"]) {
    await expect(form.locator(`[id="${id}-error"]`)).toHaveText("هذا الحقل مطلوب.");
  }

  // Information and customer: the card fills from the customer.
  await form.locator("#type").selectOption("tax");
  await form.locator("#supplyDate").fill("2026-11-23");
  // The invoice date: not before today.
  await form.locator("#date").fill(riyadhDay(-2));
  await form.locator("[data-create-invoice]").click();
  await expect(form.locator('[id="date-error"]')).toHaveText("تاريخ الفاتورة اليوم أو بعده.");
  await expect(form.locator("#date")).toHaveAttribute("min", TODAY);
  await form.locator("#date").fill(INVOICE_DAY);
  await form.locator("#customer").selectOption(String(tenant.id));
  await expect(form.locator("#phone")).toHaveValue(`5${STAMP}64`);
  await expect(form.locator("#taxNumber")).toHaveValue("355555555555553");
  const clientCard = page.locator("[data-client-card]");
  await expect(clientCard.locator('[data-card="name"]')).toHaveText("تعميد");
  await expect(clientCard.locator('[data-card="phone"]')).toHaveText(`+9665${STAMP}64`);
  await expect(clientCard.locator('[data-card="taxNumber"]')).toHaveText("355555555555553");

  // Line 1: the room (for sale: its selling price, read-only).
  const line = (i: number, f: string) => form.locator(`[id="line.${i}.${f}"]`);
  await line(0, "product").selectOption(String(room.id));
  await expect(line(0, "name")).toHaveValue("غرفة ديلوكس");
  await expect(line(0, "price")).toHaveValue("100");
  await expect(line(0, "price")).toHaveAttribute("readonly", "");
  await line(0, "quantity").fill("2");
  await line(0, "unit").fill("ليلة");
  await line(0, "tax").selectOption(String(tax.id));
  await line(0, "category").fill("غرف");
  await expect(form.locator('[data-sum="total"]')).toHaveText("230.00 SAR");

  // Line 2: a service (its own price); line 3 added then removed; line 1 folded and opened.
  await form.locator("[data-add-line]").click();
  await line(1, "product").selectOption(String(service.id));
  await line(1, "name").fill("تنظيف الغرفة");
  await line(1, "price").fill("50");
  await line(1, "unit").fill("خدمة");
  await line(1, "tax").selectOption(String(tax.id));
  await line(1, "category").fill("خدمات");
  await form.locator("[data-add-line]").click();
  await expect(form.locator("li[data-line]")).toHaveCount(3);
  await form.locator('[data-remove-line="2"]').click();
  await expect(form.locator("li[data-line]")).toHaveCount(2);
  await form.locator('[data-fold-line="0"]').click();
  await expect(line(0, "name")).toBeHidden();
  await expect(form.locator('li[data-line="0"] h3')).toContainText("غرفة ديلوكس");
  await form.locator('[data-fold-line="0"]').click();
  await expect(line(0, "name")).toBeVisible();
  await expect(form.locator('[data-sum="taxable"]')).toHaveText("250.00 SAR");
  await expect(form.locator('[data-sum="vat"]')).toHaveText("37.50 SAR");

  // Extra options: discount 10%, insurance, coupon (VAT stays on).
  await form.locator("#hasDiscount").check();
  await form.locator("#discountType").selectOption("percent");
  await form.locator("#discount").fill("10");
  await form.locator("#hasInsurance").check();
  await form.locator("#insurance").fill("75.5");
  // Before the coupon: 10% of 250.
  await expect(form.locator('[data-sum="discount"]')).toHaveText("25.00 SAR");
  await expect(form.locator('[data-sum="total"]')).toHaveText("258.75 SAR");
  // The owner's coupon (pricing coupons): an unknown code is refused, a usable one is applied
  // before the invoice discount and VAT (a fixed 50 is split over the two lines).
  await form.locator("#hasCoupon").check();
  await form.locator("#coupon").fill("NOPE-COUPON");
  await form.locator("#coupon").blur();
  await expect(form.locator('[data-coupon="invalid"]')).toBeVisible();
  await form.locator("#coupon").fill(COUPON);
  await form.locator("#coupon").blur();
  await expect(form.locator('[data-coupon="ok"]')).toHaveText("تم تطبيق الكوبون: خصم 50.00 SAR.");
  await expect(form.locator('[data-sum="discount"]')).toHaveText("70.00 SAR");
  await expect(form.locator('[data-sum="taxable"]')).toHaveText("180.00 SAR");
  await expect(form.locator('[data-sum="vat"]')).toHaveText("27.00 SAR");
  await expect(form.locator('[data-sum="total"]')).toHaveText("207.00 SAR");
  // A wrong tax number is caught before sending.
  // Every field the first submit flagged is fixed: no note, no field error left.
  await expect(form.locator('[data-form-error="invalid"]')).toHaveCount(0);
  await expect(form.locator("[data-field-error]")).toHaveCount(0);
  await form.locator("#taxNumber").fill("123");
  await form.locator("[data-create-invoice]").click();
  await expect(form.locator('[id="taxNumber-error"]')).toHaveText("الرقم الضريبي 15 رقماً يبدأ وينتهي بالرقم 3.");
  await expect(form.locator('[data-form-error="invalid"]')).toBeVisible();
  await form.locator("#taxNumber").fill("355555555555553");
  await expect(form.locator('[id="taxNumber-error"]')).toHaveCount(0);
  await expect(form.locator('[data-form-error="invalid"]')).toHaveCount(0);
  await snap(page, "invoices-add-filled");
  await form.locator("[data-create-invoice]").click();
  await page.waitForURL("**/ar/business/e-invoices?notice=created");
  await expect(page.locator('[data-notice="created"]')).toHaveText("تم إنشاء الفاتورة.");

  const invoice = await one(`SELECT * FROM electronic_invoices WHERE "from" = $1`, [ownerId]);
  expect(invoice).toMatchObject({
    invoice_type: "tax",
    status: "unpaid",
    to: tenant.id,
    client_name: "تعميد",
    client_phone: `9665${STAMP}64`,
    client_tax_number: "355555555555553",
    discount_type: "percent",
    coupon_code: COUPON,
    is_draft: false,
  });
  expect(dateOf(invoice.date)).toBe(INVOICE_DAY);
  expect(dateOf(invoice.supply_date)).toBe("2026-11-23");
  expect(money(invoice.total_taxable)).toBe("180.00");
  expect(money(invoice.total_VAT)).toBe("27.00");
  expect(money(invoice.total_including_VAT)).toBe("207.00");
  expect(money(invoice.total_discount)).toBe("70.00");
  expect(money(invoice.partial_payment)).toBe("0.00");
  expect(money(invoice.remaining_balance)).toBe("207.00");
  // One use of the coupon was taken.
  expect((await one(`SELECT remaining_usage FROM coupons WHERE id = $1`, [coupon.id])).remaining_usage).toBe(1);
  expect(money(invoice.insurance_amount)).toBe("75.50");
  const lines = await rows(
    `SELECT item_id, item_name, category_name, quantity, unit, price, tax_percent, tax_id FROM electronic_invoice_products WHERE invoiceable_id = $1 ORDER BY item_name`,
    [invoice.id],
  );
  expect(lines.map((l) => [l.item_name, l.category_name, money(l.quantity), l.unit, money(l.price), money(l.tax_percent), l.tax_id])).toEqual([
    ["تنظيف الغرفة", "خدمات", "1.00", "خدمة", "50.00", "15.00", tax.id],
    ["غرفة ديلوكس", "غرف", "2.00", "ليلة", "100.00", "15.00", tax.id],
  ]);
  expect((await one(`SELECT count FROM products WHERE id = $1`, [room.id])).count).toBe(3);
  // ZATCA: a document is made but nothing is signed or sent (the owner is not onboarded).
  const zatca = await one(`SELECT status, signed_xml FROM zatca_documents WHERE electronic_invoice_id = $1`, [invoice.id]);
  expect(zatca).toMatchObject({ status: "not_onboarded", signed_xml: null });

  // The list row (design 0).
  const invoiceId = String(invoice.id);
  const listRow = row(page, invoiceId);
  await expect(listRow).toContainText(`#${invoice.unique_id}`);
  await expect(listRow.locator('td[data-col="customer"]')).toHaveText("تعميد");
  await expect(listRow.locator('td[data-col="type"]')).toHaveText("ضريبية");
  await expect(listRow.locator('td[data-col="date"]')).toHaveText(INVOICE_DAY);
  await expect(listRow.locator('td[data-col="total"]')).toHaveText("207.00 SAR");
  await expect(listRow.locator('td[data-col="balance"]')).toHaveText("207.00 SAR");
  await expect(listRow.locator('td[data-col="partial"]')).toHaveText("0.00 SAR");
  await expect(listRow.locator('td[data-col="status"]')).toHaveText("غير مدفوعة");

  // A second invoice: simplified, without VAT (its lines need no tax), no options.
  await page.locator('[data-add="invoice"]').first().click();
  await page.waitForURL("**/ar/business/e-invoices/new");
  await form.locator("#type").selectOption("simplified");
  await form.locator("#customer").selectOption(String(tenant.id));
  await line(0, "product").selectOption(String(service.id));
  await line(0, "price").fill("40");
  await line(0, "unit").fill("خدمة");
  await line(0, "category").fill("خدمات");
  await form.locator("#hasVat").uncheck();
  await expect(line(0, "tax")).toHaveCount(0);
  await expect(form.locator('[data-sum="vat"]')).toHaveText("0.00 SAR");
  await expect(form.locator('[data-sum="total"]')).toHaveText("40.00 SAR");
  await form.locator("[data-create-invoice]").click();
  await page.waitForURL("**/ar/business/e-invoices?notice=created");
  const noVat = await one(`SELECT * FROM electronic_invoices WHERE "from" = $1 AND invoice_type = 'simplified'`, [ownerId]);
  expect(money(noVat.total_VAT)).toBe("0.00");
  expect(money(noVat.total_including_VAT)).toBe("40.00");
  expect(money(noVat.remaining_balance)).toBe("40.00");
  expect(money(noVat.insurance_amount)).toBe("0.00");
  expect(noVat.coupon_code).toBeNull();
  const noVatLine = await one(`SELECT tax_id, tax_percent FROM electronic_invoice_products WHERE invoiceable_id = $1`, [noVat.id]);
  expect(noVatLine).toMatchObject({ tax_id: null });
  expect(money(noVatLine.tax_percent)).toBe("0.00");
  await expect(tableRows(page)).toHaveCount(2);
  await expect(page.locator("[data-list-total]")).toHaveText("فاتورتان");

  // Another owner sees none of them.
  const otherToken = await businessToken(OTHER_PHONE);
  expect((await api("GET", `business/ERP/electronicInvoices/${invoiceId}`, undefined, otherToken)).body?.data).toBeNull();
  expect((await api("GET", "business/ERP/electronicInvoices?per_page=10", undefined, otherToken)).body?.data).toMatchObject({ total: 0 });
  expect((await api("GET", `business/ERP/electronicInvoices/payment-details/${invoiceId}`, undefined, otherToken)).status).toBe(400);

  // Search and columns.
  await page.locator("#invoice-search").fill(`#${invoice.unique_id}`);
  await page.locator("#invoice-search").press("Enter");
  await expect(tableRows(page)).toHaveCount(1);
  await expect(row(page, invoiceId)).toBeVisible();
  await page.locator("#invoice-search").fill("تعميد");
  await page.locator("#invoice-search").press("Enter");
  await expect(tableRows(page)).toHaveCount(2);
  await page.locator("#invoice-search").fill("لا يوجد");
  await page.locator("#invoice-search").press("Enter");
  await expect(page.getByText("لا توجد فواتير مطابقة")).toBeVisible();
  await page.getByRole("link", { name: "مسح البحث" }).click();
  await expect(page.locator("#invoice-search")).toHaveValue("");
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator('[data-column="partial"]').click();
  await expect(page.locator('th[data-col="partial"]')).toHaveCount(0);
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator('[data-column="partial"]').click();
  await expect(page.locator('th[data-col="partial"]')).toHaveText("الدفع الجزئي");

  // Row menu: details and record a payment (design 0's menu).
  await page.locator(`[data-dropdown="invoice-${invoiceId}"] > summary`).click();
  await expect(page.locator(`[data-dropdown="invoice-${invoiceId}"] [data-action="details"]`)).toHaveText("تفاصيل");
  await expect(page.locator(`[data-dropdown="invoice-${invoiceId}"] [data-action="pay"]`)).toHaveText("تسجيل دفعة");
  await snap(page, "invoices-list-menu");
  await page.locator(`[data-dropdown="invoice-${invoiceId}"] [data-action="details"]`).click();
  await page.waitForURL(`**/ar/business/e-invoices/${invoiceId}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`فاتورة #${invoice.unique_id}`);
  await expect(page.locator("tr[data-line]")).toHaveCount(2);
  await expect(page.locator("[data-summary]")).toContainText("207.00 SAR");
  await expect(page.getByText(COUPON)).toBeVisible();
  await snap(page, "invoices-details");
  await page.goto("/ar/business/e-invoices");

  // Record a payment: more than the balance is refused, then part, then the rest.
  await openMenu(page, "invoice", invoiceId, "pay");
  const pay = page.locator('[data-dialog="pay-form"]');
  await expect(pay.getByRole("heading", { name: "تسجيل دفعة" })).toBeVisible();
  await expect(pay.locator("[data-pay-balance]")).toHaveText("207.00 SAR");
  await expect(pay.locator("#pay-amount")).toHaveValue("207.00");
  // The owner's cash in treasury (01.02.01.01) is one of the receiving accounts offered.
  const cash = await one(
    `SELECT id FROM account_trees WHERE user_id = $1 AND code = '01.02.01.01' AND deleted_at IS NULL`,
    [ownerId],
  );
  const account = String(cash.id);
  await expect(pay.locator(`#pay-account option[value="${account}"]`)).toHaveCount(1);
  await pay.locator("#pay-account").selectOption(String(account));
  await pay.locator("#pay-amount").fill("300");
  await pay.locator("[data-save-pay]").click();
  await expect(pay.locator("#pay-amount-error")).toHaveText("المبلغ أكبر من الرصيد المتبقي.");
  await pay.locator("#pay-amount").fill("100");
  await expect(pay.locator("#pay-amount-error")).toHaveCount(0);
  await pay.locator("#pay-description").fill("دفعة أولى");
  await snap(page, "invoices-pay-dialog");
  await pay.locator("[data-save-pay]").click();
  await expect(page.locator('[data-notice="paid"]')).toHaveText("تم تسجيل الدفعة.");
  let paid = await one(`SELECT status, partial_payment, remaining_balance FROM electronic_invoices WHERE id = $1`, [invoiceId]);
  expect(paid.status).toBe("partiallyPaid");
  expect(money(paid.partial_payment)).toBe("100.00");
  expect(money(paid.remaining_balance)).toBe("107.00");
  await expect(listRow.locator('td[data-col="status"]')).toHaveText("مدفوعة جزئياً");
  await expect(listRow.locator('td[data-col="balance"]')).toHaveText("107.00 SAR");
  await expect(listRow.locator('td[data-col="partial"]')).toHaveText("100.00 SAR");
  // The payment is a receipt voucher of the customer, booked: Dr the receiving account, Cr debtors.
  const voucher = await one(
    `SELECT * FROM financial_bonds WHERE electronic_invoice_id = $1 AND deleted_at IS NULL`,
    [invoiceId],
  );
  expect(voucher).toMatchObject({
    user_id: ownerId,
    bond_type: "catch",
    account_tree_id: account,
    destination_id: tenant.id,
    destination_name: "تعميد",
    description: "دفعة أولى",
  });
  expect(money(voucher.amount)).toBe("100.00");
  const journal = await one(
    `SELECT id FROM journals WHERE source_id = $1 AND deleted_at IS NULL`,
    [voucher.id],
  );
  const entry = await rows(
    `SELECT l.debit, l.credit, a.account_key, l.account_tree_id FROM account_tree_journal l JOIN account_trees a ON a.id = l.account_tree_id WHERE l.journal_id = $1`,
    [journal.id],
  );
  expect(entry.map((l) => [l.account_tree_id === account ? "receiving" : l.account_key, money(l.debit), money(l.credit)]).sort()).toEqual([
    ["debtors", "0.00", "100.00"],
    ["receiving", "100.00", "0.00"],
  ]);

  await openMenu(page, "invoice", invoiceId, "pay");
  await expect(pay.locator("#pay-amount")).toHaveValue("107.00");
  await pay.locator("#pay-account").selectOption(String(account));
  await pay.locator("[data-save-pay]").click();
  await expect(page.locator('[data-notice="paid"]')).toBeVisible();
  paid = await one(`SELECT status, partial_payment, remaining_balance FROM electronic_invoices WHERE id = $1`, [invoiceId]);
  expect(paid.status).toBe("paid");
  expect(money(paid.partial_payment)).toBe("207.00");
  expect(money(paid.remaining_balance)).toBe("0.00");
  await expect(listRow.locator('td[data-col="status"]')).toHaveText("مدفوعة");
  await page.locator(`[data-dropdown="invoice-${invoiceId}"] > summary`).click();
  await expect(page.locator(`[data-dropdown="invoice-${invoiceId}"] [data-action="pay"]`)).toHaveCount(0);
  await snap(page, "invoices-list");
});

/* ------------------------------------------------------------------ phone and English */

test("phone width and English", async ({ page }) => {
  await login(page, "/ar/business/e-invoices", SMALL_PHONE);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "الفواتير الالكترونية" })).toBeVisible();
  await snap(page, "phone-invoices");
  await page.goto("/ar/business/e-invoices/new");
  await expect(page.locator("[data-create-invoice]")).toBeVisible();
  await snap(page, "phone-invoice-add");
  await page.goto("/ar/business/bank-accounts?add=1");
  await expect(page.locator('[data-dialog="bank-form"]')).toBeVisible();
  await snap(page, "phone-bank-add");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/business/e-invoices");
  await expect(page.getByRole("heading", { level: 1, name: "E-invoices" })).toBeVisible();
  // A fresh owner: the English empty state and the add link.
  await expect(page.getByText("No invoices yet")).toBeVisible();
  await expect(page.locator('[data-add="invoice"]')).toHaveText("Add invoice");
  await page.goto("/en/business/bank-accounts");
  await expect(page.getByRole("heading", { level: 1, name: "Bank accounts" })).toBeVisible();
  await expect(page.getByText("No bank accounts yet")).toBeVisible();
  await snap(page, "en-banks");
});
