import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business purchases and suppliers pages against the real backend and web app, in Arabic:
 * 1. الموردون: empty list, the add dialog (checks, every field, +966 phone), three suppliers,
 *    a duplicate phone refused by the backend, edit, search (name and #id), columns, the ⋮ menu
 *    (print, Excel file, copy), delete one, delete the ticked ones, a deleted supplier's phone
 *    can be used again; another owner's supplier is never shown;
 * 2. المشتريات: empty list, the add page (checks, two products with every field, one removed,
 *    the summary worked out like the backend), save, the stock, the journal entry, a duplicate
 *    number refused, the invoice details, search, columns, the ⋮ menu;
 *    الفواتير المرتجعة: empty list, the add dialog (checks, original invoice, account, one
 *    product, the total), save, the parent's balance, the stock and the entry, the details;
 * 3. phone width and English.
 * Every write is checked in the database.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
const PHONE = `05${STAMP}11`;
const OTHER_PHONE = `05${STAMP}22`;
const EN_PHONE = `05${STAMP}33`;
// One account per scenario: the API allows 60 calls a minute per account.
const PURCHASE_PHONE = `05${STAMP}44`;
const RETURN_PHONE = `05${STAMP}55`;
const SUPPLIERS = "/ar/business/accounting/suppliers";
const PURCHASES = "/ar/business/accounting/purchases";
const INVOICE_SOURCE = "App\\Models\\ERP\\Accounting\\AccountingInvoice";

let db: Client;
let token = "";
let ownerId = "";
const seeded = { termId: "", term2Id: "", vatId: "" };
let keptSupplier = { id: "", name: "" };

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
const num = (v: unknown) => Number(v);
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

async function openMenu(page: Page, id: string, action: "edit" | "delete") {
  await page.locator(`[data-dropdown="actions-${id}"] > summary`).click();
  await page.locator(`[data-dropdown="actions-${id}"] [data-action="${action}"]`).click();
}

async function login(page: Page, nextPath: string, phone = PHONE) {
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

/**
 * Payment terms and taxes are shared tables. `npm run db:setup` (prisma/sql/reference-defaults.sql)
 * gives a fresh database VAT 15% and the terms "نقدي" (0 days) and "صافي 30 يوم" (30 days).
 */
async function checkDefaults() {
  const vat = await one(`SELECT id, value FROM taxes WHERE name = 'ضريبة القيمة المضافة'`);
  expect(num(vat.value)).toBe(15);
  const terms = await rows(`SELECT id, name, num_days FROM payment_terms ORDER BY num_days`);
  expect(terms.map((t) => [t.name, t.num_days])).toEqual([
    ["نقدي", 0],
    ["صافي 30 يوم", 30],
  ]);
  seeded.vatId = String(vat.id);
  seeded.term2Id = String(terms[0]!.id);
  seeded.termId = String(terms[1]!.id);
}

/** The owner's products (the products page is another design): name, code, stock 5. */
async function seedProducts(userId: string) {
  const made: { id: string; name: string }[] = [];
  for (const [name, code, price] of [
    ["أرز بسمتي", `RICE-${STAMP}`, "50.00"],
    ["زيت زيتون", `OIL-${STAMP}`, "20.00"],
  ] as const) {
    const created = await one(
      `INSERT INTO products (id, user_id, name, code, count, purchase_price, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, 5, $4, now()) RETURNING id`,
      [userId, name, code, price],
    );
    made.push({ id: String(created.id), name });
  }
  return made as [{ id: string; name: string }, { id: string; name: string }];
}

/** A supplier of the signed-in owner, made through the API (the suppliers page is scenario 1). */
async function apiSupplier(name: string, phone: string) {
  const made = await api("POST", "business/ERP/Inventory/supplier", {
    name,
    company_name: `مؤسسة ${name}`,
    phone,
    email: `${phone}@example.com`,
    address: "الرياض",
    payment_method: "cache",
  });
  expect(made.status).toBe(201);
  return { id: String((made.body?.data as { id: string }).id), name };
}

async function entryOf(sourceId: string) {
  const lines = await rows(
    `SELECT a.account_key, l.debit, l.credit FROM journals j
       JOIN account_tree_journal l ON l.journal_id = j.id
       JOIN account_trees a ON a.id = l.account_tree_id
      WHERE j.source_type = $1 AND j.source_id = $2 AND j.deleted_at IS NULL`,
    [INVOICE_SOURCE, sourceId],
  );
  const debit = lines.reduce((sum, line) => sum + num(line.debit), 0);
  const credit = lines.reduce((sum, line) => sum + num(line.credit), 0);
  return { lines, debit: Math.round(debit * 100) / 100, credit: Math.round(credit * 100) / 100 };
}

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  await checkDefaults();
});
test.afterAll(async () => {
  await db?.end();
});

test.describe.serial("purchases and suppliers", () => {
  test("1. suppliers: add, checks, edit, search, columns, menu, delete, bulk delete", async ({
    page,
  }) => {
    // Another owner's supplier must never show.
    const otherToken = await businessToken(OTHER_PHONE);
    const theirs = await api(
      "POST",
      "business/ERP/Inventory/supplier",
      {
        name: "مورد آخر",
        company_name: "شركة أخرى",
        phone: "0551110000",
        email: `other${STAMP}@example.com`,
        address: "جدة",
        payment_method: "cache",
      },
      otherToken,
    );
    expect(theirs.status).toBe(201);

    await login(page, SUPPLIERS);
    await expect(page.locator("h1")).toHaveText("الموردين");
    await expect(page.locator('[data-state="empty"]')).toContainText("لا يوجد موردون بعد");
    await snap(page, "suppliers-empty");

    // Add dialog: the checks, then a supplier with every field.
    await page.locator('[data-add="supplier"]').click();
    const dialog = page.locator('[data-dialog="supplier-form"]');
    await expect(dialog.getByRole("heading", { name: "إضافة مورد" })).toBeVisible();
    // The design's country code menu: +966 is the one choice (the backend takes Saudi mobiles).
    const dialCode = dialog.locator('select[name="dialCode"]');
    await expect(dialCode).toHaveValue("966");
    await expect(dialCode.locator("option")).toHaveText(["+966"]);
    await snap(page, "supplier-add-dialog");
    await dialog.locator('[data-save="supplier"]').click();
    await expect(dialog.locator("#supplier-name-error")).toHaveText("هذا الحقل مطلوب.");
    await expect(dialog.locator("#supplier-paymentMethod-error")).toBeVisible();
    await dialog.locator("#supplier-name").fill("شادي");
    await dialog.locator("#supplier-companyName").fill("شركة الكمال");
    await dialog.locator("#supplier-phone").fill("12345");
    await dialog.locator("#supplier-email").fill("not-an-email");
    await dialog.locator("#supplier-address").fill("شارع غياضة");
    await dialog.locator("#supplier-paymentMethod").selectOption("cache");
    await dialog.locator('[data-save="supplier"]').click();
    await expect(dialog.locator("#supplier-phone-error")).toContainText("رقم جوال سعودي");
    await expect(dialog.locator("#supplier-email-error")).toBeVisible();
    await snap(page, "supplier-add-errors");
    await dialog.locator("#supplier-phone").fill("550 610 409");
    await dialog.locator("#supplier-email").fill(`gytega${STAMP}@mailinator.com`);
    await dialog.locator('[data-save="supplier"]').click();
    await expect(page.locator('[data-notice="created"]')).toHaveText(/تمت إضافة المورد/);
    const first = await one(`SELECT * FROM suppliers WHERE user_id = $1 AND deleted_at IS NULL`, [
      ownerId,
    ]);
    expect(first).toMatchObject({
      name: "شادي",
      company_name: "شركة الكمال",
      phone: "966550610409",
      email: `gytega${STAMP}@mailinator.com`,
      address: "شارع غياضة",
      payment_method: "cache",
    });
    const firstId = String(first.id);

    const addSupplier = async (name: string, phone: string, method: "cache" | "delivery") => {
      await page.locator('[data-add="supplier"]').click();
      await dialog.locator("#supplier-name").fill(name);
      await dialog.locator("#supplier-companyName").fill(`مؤسسة ${name}`);
      await dialog.locator("#supplier-phone").fill(phone);
      await dialog.locator("#supplier-email").fill(`${phone}@example.com`);
      await dialog.locator("#supplier-address").fill("الرياض");
      await dialog.locator("#supplier-paymentMethod").selectOption(method);
      await dialog.locator('[data-save="supplier"]').click();
      await expect(page.locator('[data-notice="created"]')).toBeVisible();
    };
    await addSupplier("سليم", "0550610408", "delivery");
    await addSupplier("ماهر", "550610407", "cache");
    await expect(tableRows(page)).toHaveCount(3);
    await expect(page.locator("[data-suppliers-total]")).toHaveText("3 الموردين");
    await expect(page.locator("[data-shown-count]")).toHaveText("عرض 3 من أصل 3 الموردين");
    await expect(page.getByText("مورد آخر")).toHaveCount(0);
    await expect(row(page, firstId)).toContainText("دفع نقدي");
    await expect(row(page, firstId)).toContainText("966550610409");
    const delivery = await one(
      `SELECT payment_method, phone FROM suppliers WHERE user_id = $1 AND name = 'سليم'`,
      [ownerId],
    );
    expect(delivery).toEqual({ payment_method: "delivery", phone: "966550610408" });
    await page.locator(`[data-dropdown="actions-${firstId}"] > summary`).click();
    await snap(page, "suppliers-list-menu");
    await page.keyboard.press("Escape");

    // A phone that another supplier of the owner has: the backend refuses it.
    await page.locator('[data-add="supplier"]').click();
    await dialog.locator("#supplier-name").fill("مكرر");
    await dialog.locator("#supplier-companyName").fill("مكرر");
    await dialog.locator("#supplier-phone").fill("550610409");
    await dialog.locator("#supplier-email").fill(`dup${STAMP}@example.com`);
    await dialog.locator("#supplier-address").fill("الرياض");
    await dialog.locator("#supplier-paymentMethod").selectOption("cache");
    await dialog.locator('[data-save="supplier"]').click();
    await expect(dialog.locator("[data-form-error]")).toContainText("لم يقبل الخادم البيانات");
    await snap(page, "supplier-duplicate-phone");
    await dialog.getByRole("link", { name: "إلغاء" }).click();
    await expect(dialog).toHaveCount(0);

    // Edit the first supplier.
    await openMenu(page, firstId, "edit");
    await expect(dialog.getByRole("heading", { name: "تعديل مورد" })).toBeVisible();
    await expect(dialog.locator("#supplier-phone")).toHaveValue("550610409");
    await expect(dialog.locator("#supplier-companyName")).toHaveValue("شركة الكمال");
    await expect(dialog.locator('select[name="dialCode"]')).toHaveValue("966");
    // The edit dialog has no payment method (design 02); the supplier keeps its own.
    await expect(dialog.locator("#supplier-paymentMethod")).toHaveCount(0);
    await dialog.locator("#supplier-name").fill("شادي الكمال");
    await dialog.locator("#supplier-address").fill("شارع التحلية");
    await snap(page, "supplier-edit-dialog");
    await dialog.locator('[data-save="supplier"]').click();
    await expect(page.locator('[data-notice="updated"]')).toBeVisible();
    expect(
      await one(`SELECT name, address, payment_method, phone FROM suppliers WHERE id = $1`, [
        firstId,
      ]),
    ).toEqual({
      name: "شادي الكمال",
      address: "شارع التحلية",
      payment_method: "cache",
      phone: "966550610409",
    });
    await expect(row(page, firstId)).toContainText("دفع نقدي");
    keptSupplier = { id: firstId, name: "شادي الكمال" };

    // Search by name and by the readable id.
    await page.locator("#suppliers-search").fill("سليم");
    await page.locator("#suppliers-search").press("Enter");
    await expect(tableRows(page)).toHaveCount(1);
    await expect(tableRows(page).first()).toContainText("سليم");
    await page.locator("#suppliers-search").fill(`#${String(first.unique_id)}`);
    await page.locator("#suppliers-search").press("Enter");
    await expect(tableRows(page)).toHaveCount(1);
    await expect(tableRows(page).first()).toContainText("شادي الكمال");
    await page.locator("#suppliers-search").fill("لا أحد");
    await page.locator("#suppliers-search").press("Enter");
    await expect(page.locator('[data-state="empty"]')).toContainText("لا يوجد مورد مطابق للبحث");
    await page.getByRole("link", { name: "مسح البحث" }).click();
    await expect(tableRows(page)).toHaveCount(3);

    // Columns: hide the email.
    await page.locator('[data-dropdown="columns"] > summary').click();
    await page.locator('[data-column="email"]').click();
    await expect(page.locator('th[data-col="email"]')).toHaveCount(0);
    await expect(page).toHaveURL(/hide=email/);
    await page.locator('[data-dropdown="columns"] > summary').click();
    await page.locator('[data-column="email"]').click();
    await expect(page.locator('th[data-col="email"]')).toHaveCount(1);

    // The ⋮ menu: print, Excel (CSV) file and copy.
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => {
        (window as unknown as { printed: number }).printed += 1;
      };
    });
    await page.locator('[data-dropdown="export"] > summary').click();
    await snap(page, "suppliers-export-menu");
    await page.locator('[data-export="print"]').click();
    expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
    await page.locator('[data-dropdown="export"] > summary').click();
    const download = page.waitForEvent("download");
    await page.locator('[data-export="excel"]').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("suppliers.csv");
    const csv = readFileSync(await file.path(), "utf8");
    expect(csv).toContain("شادي الكمال");
    expect(csv).toContain("طريقة الدفع");
    await page.locator('[data-dropdown="export"] > summary').click();
    await page.locator('[data-export="copy"]').click();
    await expect(page.getByText("تم النسخ")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("سليم");

    // Delete one supplier from its menu.
    const salim = String(
      (await one(`SELECT id FROM suppliers WHERE user_id = $1 AND name = 'سليم'`, [ownerId])).id,
    );
    await openMenu(page, salim, "delete");
    await expect(page.getByRole("alertdialog")).toContainText("هل أنت متأكد من حذف المورد؟");
    await snap(page, "supplier-delete-dialog");
    await page.locator('[data-confirm-delete="true"]').click();
    await expect(page.locator('[data-notice="deleted"]')).toBeVisible();
    expect((await one(`SELECT deleted_at FROM suppliers WHERE id = $1`, [salim])).deleted_at).not.toBeNull();
    await expect(tableRows(page)).toHaveCount(2);

    // The deleted supplier's phone can be used again; then delete the ticked rows.
    await addSupplier("سليم", "0550610408", "delivery");
    await expect(tableRows(page)).toHaveCount(3);
    const maher = String(
      (await one(`SELECT id FROM suppliers WHERE user_id = $1 AND name = 'ماهر'`, [ownerId])).id,
    );
    const salim2 = String(
      (
        await one(`SELECT id FROM suppliers WHERE user_id = $1 AND name = 'سليم' AND deleted_at IS NULL`, [
          ownerId,
        ])
      ).id,
    );
    await expect(page.locator('[data-bulk-delete="true"]')).toBeHidden();
    await row(page, maher).locator('input[data-bulk="true"]').check();
    await row(page, salim2).locator('input[data-bulk="true"]').check();
    await expect(page.locator('[data-bulk-delete="true"]')).toBeVisible();
    await snap(page, "suppliers-ticked");
    await page.locator('[data-bulk-delete="true"]').click();
    await expect(page.getByRole("alertdialog")).toContainText("هل أنت متأكد من حذف 2 موردين؟");
    await page.locator('[data-confirm-delete="true"]').click();
    await expect(page.locator('[data-notice="deleted"]')).toBeVisible();
    await expect(tableRows(page)).toHaveCount(1);
    expect(
      await rows(`SELECT id FROM suppliers WHERE user_id = $1 AND deleted_at IS NULL`, [ownerId]),
    ).toEqual([{ id: firstId }]);
    await snap(page, "suppliers-after-delete");
  });

  test("2. purchases: add page, checks, save, stock and entry, details, search, menu", async ({
    page,
  }) => {
    await login(page, PURCHASES, PURCHASE_PHONE);
    const [rice, oil] = await seedProducts(ownerId);
    keptSupplier = await apiSupplier("شادي الكمال", `05${STAMP}66`);
    await expect(page.locator("h1")).toHaveText("فواتير المشتريات");
    await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد فواتير مشتريات بعد");
    await snap(page, "purchases-empty");

    await page.locator('[data-add="purchases"]').click();
    await page.waitForURL(/\/purchases\/new$/);
    await expect(page.locator("h1")).toHaveText("إضافة فاتورة");
    await expect(page.locator('a[data-back="true"]')).toBeVisible();
    const form = page.locator('[data-invoice-form="purchases"]');
    await snap(page, "purchase-add-empty");

    // The checks.
    await form.locator('[data-save="invoice"]').click();
    await expect(form.locator("#inv-invoiceNumber-error")).toHaveText("هذا الحقل مطلوب.");
    await expect(form.locator("#inv-supplierId-error")).toBeVisible();
    await expect(form.locator("#inv-paymentTermId-error")).toBeVisible();
    await expect(form.locator("#inv-lines-0-productId-error")).toBeVisible();
    await snap(page, "purchase-add-errors");

    // Invoice data.
    const number = `INV-${STAMP}`;
    await form.locator("#inv-invoiceNumber").fill(number);
    await form.locator("#inv-supplierId").selectOption(keptSupplier.id);
    await form.locator("#inv-dueDate").fill("2026-07-01");
    await form.locator("#inv-paymentTermId").selectOption(seeded.termId);
    await form.locator("#inv-releaseDate").fill("2026-06-01");
    await form.locator("#inv-supplyDate").fill("2026-06-02");
    await expect(form.locator("#inv-invoiceNumber-error")).toHaveCount(0);

    // Product 1: picking it fills the name and the price.
    await form.locator("#inv-lines-0-productId").selectOption(rice.id);
    await expect(form.locator("#inv-lines-0-categoryName")).toHaveValue(rice.name);
    await expect(form.locator("#inv-lines-0-priceUnit")).toHaveValue("50.00");
    await form.locator("#inv-lines-0-categoryName").fill("أرز بسمتي 5 كغ");
    const accounts = form.locator("#inv-lines-0-accountId option");
    const accountId = await accounts.nth(1).getAttribute("value");
    await form.locator("#inv-lines-0-accountId").selectOption(String(accountId));
    await form.locator("#inv-lines-0-count").fill("2");
    await form.locator("#inv-lines-0-taxId").selectOption(seeded.vatId);
    await form.locator("#inv-lines-0-discountType").selectOption("percent");
    await form.locator("#inv-lines-0-discount").fill("10");

    // Product 2, and a third one that is removed again.
    await form.locator('[data-add-line="true"]').click();
    await form.locator("#inv-lines-1-productId").selectOption(oil.id);
    await form.locator("#inv-lines-1-priceUnit").fill("20");
    await form.locator("#inv-lines-1-count").fill("1");
    await form.locator("#inv-lines-1-taxId").selectOption(seeded.vatId);
    await form.locator('[data-add-line="true"]').click();
    await expect(form.locator("[data-line]")).toHaveCount(3);
    await form.locator('[data-remove-line="2"]').click();
    await expect(form.locator("[data-line]")).toHaveCount(2);

    // The summary (2 x 50, 10% off, 15% VAT + 1 x 20, 15% VAT).
    await expect(form.locator('[data-total="discount"]')).toHaveText("10.00 SAR");
    await expect(form.locator('[data-total="taxable"]')).toHaveText("110.00 SAR");
    await expect(form.locator('[data-total="vat"]')).toHaveText("16.50 SAR");
    await expect(form.locator('[data-total="total"]')).toHaveText("126.50 SAR");
    await snap(page, "purchase-add-filled");

    await form.locator('[data-save="invoice"]').click();
    await page.waitForURL(/\/purchases\?notice=created/);
    await expect(page.locator('[data-notice="created"]')).toContainText("تمت إضافة فاتورة المشتريات");
    const invoice = await one(
      `SELECT * FROM accounting_invoices WHERE user_id = $1 AND type = 'purchase'`,
      [ownerId],
    );
    expect(invoice).toMatchObject({
      invoice_number: number,
      supplier_id: keptSupplier.id,
      supplier_name: keptSupplier.name,
      payment_term_id: seeded.termId,
      status: "approved",
    });
    expect(dateOf(invoice.release_date)).toBe("2026-06-01");
    expect(dateOf(invoice.due_date)).toBe("2026-07-01");
    expect(dateOf(invoice.supply_date)).toBe("2026-06-02");
    expect(num(invoice.total_discount)).toBe(10);
    expect(num(invoice.total_taxable)).toBe(110);
    expect(num(invoice.total_VAT)).toBe(16.5);
    expect(num(invoice.total_balance)).toBe(126.5);
    expect(num(invoice.remaining_balance)).toBe(126.5);
    const lines = await rows(
      `SELECT product_id, category_name, account_tree_id, count, price_unit, discount_type, discount_value, tax_id, amount_tax, total
         FROM product_invoices WHERE invoice_id = $1 ORDER BY total DESC`,
      [invoice.id],
    );
    expect(lines.map((l) => ({ ...l, price_unit: num(l.price_unit), discount_value: num(l.discount_value), amount_tax: num(l.amount_tax), total: num(l.total) }))).toEqual([
      {
        product_id: rice.id,
        category_name: "أرز بسمتي 5 كغ",
        account_tree_id: accountId,
        count: 2,
        price_unit: 50,
        discount_type: "percent",
        discount_value: 10,
        tax_id: seeded.vatId,
        amount_tax: 13.5,
        total: 103.5,
      },
      {
        product_id: oil.id,
        category_name: oil.name,
        account_tree_id: null,
        count: 1,
        price_unit: 20,
        discount_type: "fixed",
        discount_value: 0,
        tax_id: seeded.vatId,
        amount_tax: 3,
        total: 23,
      },
    ]);
    // Stock: 5 + 2 rice, 5 + 1 oil.
    expect(await rows(`SELECT id, count FROM products WHERE id = ANY($1) ORDER BY name`, [[rice.id, oil.id]])).toEqual(
      expect.arrayContaining([
        { id: rice.id, count: 7 },
        { id: oil.id, count: 6 },
      ]),
    );
    const entry = await entryOf(String(invoice.id));
    expect(entry.debit).toBe(126.5);
    expect(entry.credit).toBe(126.5);
    expect(entry.lines.find((l) => l.account_key === "creditors")).toMatchObject({ credit: "126.50" });

    const invoiceRow = row(page, String(invoice.id));
    await expect(invoiceRow).toContainText(`#${String(invoice.unique_id)}`);
    await expect(invoiceRow).toContainText(number);
    await expect(invoiceRow.locator('[data-cell="amount"]')).toHaveText("126.50 SAR");
    await expect(invoiceRow.locator('[data-cell="balance"]')).toHaveText("126.50 SAR");
    await expect(invoiceRow.locator('[data-cell="date"]')).toHaveText("01/06/2026");
    await expect(invoiceRow.locator('[data-cell="dueDate"]')).toHaveText("01/07/2026");
    await snap(page, "purchases-list");

    // The same number again: the backend refuses it.
    await page.goto(`${PURCHASES}/new`);
    await form.locator("#inv-invoiceNumber").fill(number);
    await form.locator("#inv-supplierId").selectOption(keptSupplier.id);
    await form.locator("#inv-paymentTermId").selectOption(seeded.term2Id);
    await form.locator("#inv-lines-0-productId").selectOption(oil.id);
    await form.locator("#inv-lines-0-count").fill("1");
    await form.locator('[data-save="invoice"]').click();
    await expect(form.locator("[data-form-error]")).toContainText("لم يقبل الخادم البيانات");
    await snap(page, "purchase-duplicate-number");
    expect(await rows(`SELECT id FROM accounting_invoices WHERE user_id = $1`, [ownerId])).toHaveLength(1);
    await form.getByRole("link", { name: "إلغاء" }).click();
    await page.waitForURL((url) => url.pathname === PURCHASES);

    // Details.
    await page.locator(`[data-open-invoice="${String(invoice.unique_id)}"]`).click();
    await page.waitForURL(new RegExp(`/purchases/${String(invoice.id)}$`));
    await expect(page.locator("h1")).toHaveText("تفاصيل الفاتورة");
    await expect(page.locator('[data-fact="invoiceNumber"]')).toHaveText(number);
    await expect(page.locator('[data-fact="supplier"]')).toHaveText(keptSupplier.name);
    await expect(page.locator('[data-fact="paymentTerm"]')).toHaveText("صافي 30 يوم");
    await expect(page.locator("[data-detail-line]")).toHaveCount(2);
    await expect(page.locator('[data-total="total"]')).toHaveText("126.50 SAR");
    await snap(page, "purchase-details");
    await page.locator('[data-back="true"]').click();
    await page.waitForURL((url) => url.pathname === PURCHASES);

    // Search, columns and the ⋮ menu.
    await page.locator("#purchases-search").fill(number.toLowerCase());
    await page.locator("#purchases-search").press("Enter");
    await expect(tableRows(page)).toHaveCount(1);
    await page.locator("#purchases-search").fill("لا شيء");
    await page.locator("#purchases-search").press("Enter");
    await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد فاتورة مطابقة للبحث");
    await page.goto(PURCHASES);
    await page.locator('[data-dropdown="columns"] > summary').click();
    await page.locator('[data-column="balance"]').click();
    await expect(page.locator('th[data-col="balance"]')).toHaveCount(0);
    await page.locator('[data-dropdown="export"] > summary').click();
    await snap(page, "purchases-export-menu");
    await page.locator('[data-export="copy"]').click();
    await expect(page.getByText("تم النسخ")).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain(number);
    expect(copied).not.toContain("الرصيد");

    // Edit (allowed until a payment is made): the add page with the invoice's values.
    await page.goto(PURCHASES);
    const menu = page.locator(`[data-dropdown="actions-${String(invoice.id)}"]`);
    await menu.locator("> summary").click();
    await snap(page, "purchase-row-menu");
    await menu.locator('[data-action="edit"]').click();
    await page.waitForURL(new RegExp(`/purchases/${String(invoice.id)}/edit$`));
    await expect(page.locator("h1")).toHaveText("تعديل فاتورة");
    const edit = page.locator('[data-invoice-form="purchases"]');
    await expect(edit.locator("#inv-invoiceNumber")).toHaveValue(number);
    await expect(edit.locator("#inv-supplierId")).toHaveValue(keptSupplier.id);
    await expect(edit.locator("#inv-paymentTermId")).toHaveValue(seeded.termId);
    await expect(edit.locator("#inv-releaseDate")).toHaveValue("2026-06-01");
    await expect(edit.locator("#inv-supplyDate")).toHaveValue("2026-06-02");
    await expect(edit.locator("[data-line]")).toHaveCount(2);
    await expect(edit.locator('[data-total="total"]')).toHaveText("126.50 SAR");
    const oilAt = (await edit.locator("#inv-lines-0-productId").inputValue()) === oil.id ? 0 : 1;
    await expect(edit.locator(`#inv-lines-${oilAt}-count`)).toHaveValue("1");
    await edit.locator(`#inv-lines-${oilAt}-count`).fill("3");
    // 2 x 50 - 10% + 15% = 103.50; 3 x 20 + 15% = 69.00.
    await expect(edit.locator('[data-total="taxable"]')).toHaveText("150.00 SAR");
    await expect(edit.locator('[data-total="vat"]')).toHaveText("22.50 SAR");
    await expect(edit.locator('[data-total="total"]')).toHaveText("172.50 SAR");
    await snap(page, "purchase-edit");
    await edit.locator('[data-save="invoice"]').click();
    await page.waitForURL(/\/purchases\?notice=updated/);
    await expect(page.locator('[data-notice="updated"]')).toContainText("تم حفظ تعديلات الفاتورة");
    const edited = await one(
      `SELECT total_balance, remaining_balance, invoice_number FROM accounting_invoices WHERE id = $1`,
      [invoice.id],
    );
    expect(num(edited.total_balance)).toBe(172.5);
    expect(num(edited.remaining_balance)).toBe(172.5);
    expect(edited.invoice_number).toBe(number);
    expect(
      (await one(`SELECT count FROM product_invoices WHERE invoice_id = $1 AND product_id = $2`, [invoice.id, oil.id])).count,
    ).toBe(3);
    // The stock holds the new quantities once: 5 + 2 rice, 5 + 3 oil.
    expect((await one(`SELECT count FROM products WHERE id = $1`, [rice.id])).count).toBe(7);
    expect((await one(`SELECT count FROM products WHERE id = $1`, [oil.id])).count).toBe(8);
    const reBooked = await entryOf(String(invoice.id));
    expect(reBooked.debit).toBe(172.5);
    expect(reBooked.credit).toBe(172.5);
    expect(
      await rows(`SELECT id FROM journals WHERE source_id = $1 AND deleted_at IS NULL`, [invoice.id]),
    ).toHaveLength(1);
    await expect(row(page, String(invoice.id)).locator('[data-cell="amount"]')).toHaveText("172.50 SAR");

    // Delete.
    await menu.locator("> summary").click();
    await menu.locator('[data-action="delete"]').click();
    await expect(page.getByRole("alertdialog")).toContainText("هل أنت متأكد من حذف الفاتورة؟");
    await snap(page, "purchase-delete-dialog");
    await page.locator('[data-confirm-delete="true"]').click();
    await expect(page.locator('[data-notice="deleted"]')).toContainText("تم حذف الفاتورة");
    expect((await one(`SELECT deleted_at FROM accounting_invoices WHERE id = $1`, [invoice.id])).deleted_at).not.toBeNull();
    // Its goods leave the stock again and its entry is cancelled.
    expect((await one(`SELECT count FROM products WHERE id = $1`, [rice.id])).count).toBe(5);
    expect((await one(`SELECT count FROM products WHERE id = $1`, [oil.id])).count).toBe(5);
    expect((await entryOf(String(invoice.id))).lines).toHaveLength(0);
    await expect(page.locator('[data-state="empty"]')).toBeVisible();
    await snap(page, "purchases-after-delete");

  });

  test("3. returned invoices: list, add dialog, checks, save, balance, stock and entry", async ({
    page,
  }) => {
    await login(page, PURCHASES, RETURN_PHONE);
    const [rice] = await seedProducts(ownerId);
    keptSupplier = await apiSupplier("سليم", `05${STAMP}77`);
    // The purchase invoice to return goods of (the add page is scenario 2).
    const bought = await api("POST", "business/ERP/Accounting/accountingInvoice/purchases", {
      invoice_number: `INV-${STAMP}`,
      payment_term_id: seeded.termId,
      supplier_id: keptSupplier.id,
      release_date: "2026-06-01",
      due_date: "2026-07-01",
      products: [
        { product_id: rice.id, count: 2, price_unit: "50.00", discount_value: 10, discount_type: "percent", VAT_percent: 15, tax_id: seeded.vatId },
        { product_id: rice.id, count: 1, price_unit: "20.00", VAT_percent: 15, tax_id: seeded.vatId },
      ],
    });
    expect(bought.status).toBe(201);
    const invoice = await one(
      `SELECT id, unique_id, remaining_balance FROM accounting_invoices WHERE user_id = $1 AND type = 'purchase'`,
      [ownerId],
    );
    expect(num(invoice.remaining_balance)).toBe(126.5);
    expect((await one(`SELECT count FROM products WHERE id = $1`, [rice.id])).count).toBe(8);

    await page.locator('[data-open="returned"]').click();
    await page.waitForURL(/\/purchases\/returned$/);
    await expect(page.locator("h1")).toHaveText("الفواتير المرتجعة");
    await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد فواتير مرتجعة بعد");
    await snap(page, "returned-empty");
    await page.locator('[data-add="returned"]').click();
    const returned = page.locator('[data-invoice-form="returned"]');
    await expect(page.getByRole("heading", { name: "إضافة فاتورة" })).toBeVisible();
    await snap(page, "returned-add-dialog");
    await returned.locator('[data-save="invoice"]').click();
    await expect(returned.locator("#inv-parentInvoice-error")).toBeVisible();
    await expect(returned.locator("#inv-accountPaidId-error")).toBeVisible();
    const retNumber = `RET-${STAMP}`;
    await returned.locator("#inv-invoiceNumber").fill(retNumber);
    await returned.locator("#inv-parentInvoice").selectOption(String(invoice.unique_id));
    // Choosing the original invoice fills in its supplier.
    await expect(returned.locator("#inv-supplierId")).toHaveValue(keptSupplier.id);
    const paid = await returned.locator("#inv-accountPaidId option").nth(2).getAttribute("value");
    await returned.locator("#inv-accountPaidId").selectOption(String(paid));
    await returned.locator("#inv-dueDate").fill("2026-07-10");
    await returned.locator("#inv-releaseDate").fill("2026-06-10");
    await returned.locator("#inv-supplyDate").fill("2026-06-10");
    await returned.locator("#inv-paymentTermId").selectOption(seeded.termId);
    await returned.locator("#inv-lines-0-productId").selectOption(rice.id);
    await returned.locator("#inv-lines-0-count").fill("1");
    await returned.locator("#inv-lines-0-discount").fill("0");
    await returned.locator("#inv-lines-0-taxId").selectOption(seeded.vatId);
    await expect(returned.locator('[data-line-total="0"]')).toHaveValue("57.50 SAR");
    await snap(page, "returned-add-filled");
    await returned.locator('[data-save="invoice"]').click();
    await page.waitForURL(/\/returned\?notice=created/);
    await expect(page.locator('[data-notice="created"]')).toContainText("تمت إضافة الفاتورة المرتجعة");
    const back = await one(
      `SELECT * FROM accounting_invoices WHERE user_id = $1 AND type = 'returned'`,
      [ownerId],
    );
    expect(back).toMatchObject({
      invoice_number: retNumber,
      parent_invoice_id: invoice.id,
      account_paid_id: paid,
      supplier_id: keptSupplier.id,
    });
    expect(num(back.total_balance)).toBe(57.5);
    const parentAfter = await one(
      `SELECT remaining_balance, have_returned FROM accounting_invoices WHERE id = $1`,
      [invoice.id],
    );
    expect(num(parentAfter.remaining_balance)).toBe(69);
    expect(parentAfter.have_returned).toBe(true);
    // 5 + 3 bought, 1 returned.
    expect((await one(`SELECT count FROM products WHERE id = $1`, [rice.id])).count).toBe(7);
    const backEntry = await entryOf(String(back.id));
    expect(backEntry.debit).toBe(57.5);
    expect(backEntry.credit).toBe(57.5);
    const retRow = row(page, String(back.id));
    await expect(retRow.locator('[data-cell="amount"]')).toHaveText("57.50 SAR");
    await expect(page.locator("[data-shown-count]")).toHaveText("عرض 1 من أصل 1 الفواتير المرتجعة");
    await snap(page, "returned-list");

    await page.locator(`[data-open-invoice="${String(back.unique_id)}"]`).click();
    await expect(page.locator('[data-fact="type"]')).toHaveText("فاتورة مرتجعة");
    await expect(page.locator('[data-fact="parent"]')).toHaveText(`#${String(invoice.unique_id)}`);
    await snap(page, "returned-details");

    // The purchase list shows the new balance.
    await page.goto(PURCHASES);
    await expect(row(page, String(invoice.id)).locator('[data-cell="balance"]')).toHaveText("69.00 SAR");

    // A payment on the invoice: no edit or delete any more.
    const payment = await api("POST", "business/ERP/Accounting/billPayments", {
      account_tree_id: paid,
      accounting_invoice_id: invoice.id,
      supplier_id: keptSupplier.id,
      amount_paid: "20.00",
      remaining_balance: 0,
      date: "2026-06-15",
      description: "دفعة أولى",
    });
    expect(payment.status).toBe(201);
    expect((await one(`SELECT status FROM accounting_invoices WHERE id = $1`, [invoice.id])).status).toBe(
      "partially_paid",
    );
    await page.goto(PURCHASES);
    const menu = page.locator(`[data-dropdown="actions-${String(invoice.id)}"]`);
    await menu.locator("> summary").click();
    await expect(menu.locator('[data-locked="true"]')).toHaveCount(2);
    await expect(menu.locator("[data-locked-note]")).toContainText("بعد سداد دفعة");
    await expect(menu.locator('a[data-action]')).toHaveCount(0);
    await snap(page, "purchase-row-menu-paid");
    await page.goto(`${PURCHASES}/${String(invoice.id)}/edit`);
    await expect(page.locator('[data-state="locked"]')).toContainText("لا يمكن تعديل الفاتورة بعد سداد دفعة");
    // Even through the URL, the backend refuses the delete.
    await page.goto(`${PURCHASES}?delete=${String(invoice.id)}`);
    await page.locator('[data-confirm-delete="true"]').click();
    await expect(page.locator('[data-notice="delete_paid"]')).toContainText("لا يمكن حذف الفاتورة");
    expect((await one(`SELECT deleted_at FROM accounting_invoices WHERE id = $1`, [invoice.id])).deleted_at).toBeNull();
  });

  test("4. phone width and English", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, SUPPLIERS, EN_PHONE);
    await snap(page, "suppliers-phone");
    await page.goto(`${PURCHASES}/new`);
    await expect(page.locator('[data-invoice-form="purchases"]')).toBeVisible();
    await snap(page, "purchase-add-phone");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/en/business/accounting/purchases/new");
    await expect(page.locator("h1")).toHaveText("Add invoice");
    await expect(page.getByText("Total including VAT")).toBeVisible();
    await snap(page, "purchase-add-english");
    await page.goto("/en/business/accounting/suppliers?add=1");
    await expect(page.getByRole("heading", { name: "Add supplier" })).toBeVisible();
    await snap(page, "supplier-add-english");
  });
});
