import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business manual journal entries and custody pages and the batch-4 sidebar against the
 * real backend and web app, in Arabic (designs business-journal-entries, business-custody):
 * 1. sidebar: the section headers (المحاسبة, الفواتير الإلكترونية, المخزون, إعدادات الحساب) and
 *    every new entry with its route, the journal entries group open on its page, breadcrumb;
 * 2. القيود اليدوية: empty list; add page (design 01): field checks (date, lines, unbalanced),
 *    add / remove lines, live totals, cost center, attachment, save; 12 entries: pages,
 *    search by number / description / day, columns, print / Excel / copy; delete (cancel,
 *    confirm, archived in the database); another owner's entry never shown;
 * 3. العهدة: empty list; add dialog (designs 01 / 02): cash and HR switches, employee select,
 *    name and job title when not in HR, items (add / remove), checks, save; list, search,
 *    columns, export; details page (design 03) with the employee and the items;
 * 4. English.
 * Every write is checked in the database.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@withu.test";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Admin@12345";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
// One account per scenario: the API allows 60 calls a minute per account.
const JOURNAL_PHONE = `05${STAMP}31`;
const CUSTODY_PHONE = `05${STAMP}42`;
const OTHER_PHONE = `05${STAMP}53`;
const EN_PHONE = `05${STAMP}64`;

const ENTRIES = "/ar/business/accounting/journal-entries";
const CUSTODY = "/ar/business/accounting/custody";

let db: Client;
let token = "";
let ownerId = "";
let employeeTypeId = "";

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
  const json = (await res.json().catch(() => null)) as { data?: unknown; message?: string } | null;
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

/** Today plus `days` in app time (Asia/Riyadh, UTC+3), `YYYY-MM-DD`. */
const day = (days: number) =>
  new Date(Date.now() + 3 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);
/** A `date` column read by pg (local midnight) -> `YYYY-MM-DD`. */
const dateOf = (v: unknown) => {
  const d = v as Date;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/* ---------- page helpers ---------- */

let shot = 0;
async function snap(page: Page, name: string) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: true,
  });
}

const row = (page: Page, id: string) => page.locator(`tbody tr[data-row="${id}"]`);
const tableRows = (page: Page) => page.locator("tbody tr[data-row]");
const byId = (scope: Page | Locator, id: string) => scope.locator(`[id="${id}"]`);

async function toggleColumn(page: Page, column: string) {
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator(`[data-dropdown="columns"] [data-column="${column}"]`).click();
}

async function search(page: Page, kind: string, text: string) {
  await page.locator(`#${kind}-search`).fill(text);
  await page.locator(`#${kind}-search`).press("Enter");
  await page.waitForURL((url) => url.searchParams.get("search") === text.trim());
}

async function exportMenu(page: Page, action: "print" | "excel" | "copy") {
  await page.locator('[data-dropdown="export"] > summary').click();
  await page.locator(`[data-dropdown="export"] [data-export="${action}"]`).click();
}

/** Downloads the Excel (CSV) file and returns its lines (BOM checked and removed). */
async function excelLines(page: Page): Promise<string[]> {
  const [download] = await Promise.all([page.waitForEvent("download"), exportMenu(page, "excel")]);
  expect(download.suggestedFilename()).toMatch(/\.csv$/);
  const text = readFileSync(String(await download.path()), "utf8");
  expect(text.charCodeAt(0)).toBe(0xfeff);
  return text.slice(1).split("\r\n");
}

/** Print (stubbed), Excel and copy of the shown columns; returns the Excel lines. */
async function checkExport(page: Page, header: string, count: number) {
  await page.locator('[data-dropdown="export"] > summary').click();
  await expect(page.locator('[data-dropdown="export"] [data-export]')).toHaveText([
    "طباعة",
    "ملف اكسل",
    "نسخ",
  ]);
  await snap(page, "export-menu");
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    const w = window as unknown as { printed: number; print: () => void };
    w.printed = 0;
    w.print = () => {
      w.printed += 1;
    };
  });
  await exportMenu(page, "print");
  expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
  const lines = await excelLines(page);
  expect(lines[0]).toBe(header);
  expect(lines).toHaveLength(count + 1);
  await exportMenu(page, "copy");
  await expect(page.locator("[data-export-note]")).toHaveText("تم نسخ الصفوف.");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.split("\n")).toHaveLength(count + 1);
  expect(copied.split("\n")[0]).toBe(header.split(",").join("\t"));
  return lines;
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

/** The owner's seeded account with this key (the chart is seeded on first use). */
async function accountId(key: string, userId = ownerId) {
  const found = await one(
    `SELECT id FROM account_trees WHERE account_key = $1 AND (user_id = $2 OR user_id IS NULL)
     AND deleted_at IS NULL ORDER BY user_id NULLS LAST LIMIT 1`,
    [key, userId],
  );
  return String(found.id);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
  await db.connect();
  // The employee type is an admin lookup.
  const admin = await api("POST", "admin/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, "");
  expect(admin.status, JSON.stringify(admin.body)).toBe(200);
  const adminToken = String((admin.body?.data as Json).access_token);
  const type = await api(
    "POST",
    "admin/humanResourcesSection/employeeType/add",
    { name: `موظف ${STAMP}` },
    adminToken,
  );
  expect(type.status, JSON.stringify(type.body)).toBe(201);
  employeeTypeId = String((type.body?.data as Json).id);
});

test.afterAll(async () => {
  await db?.end();
});

test("sidebar sections and manual journal entries: add with checks, list tools, delete", async ({
  page,
}) => {
  await login(page, ENTRIES, JOURNAL_PHONE);

  // Sidebar (designs): section headers and the batch-4 entries, in order.
  const nav = page.locator("aside nav").first();
  await expect(nav.locator("[data-nav-section]")).toHaveText([
    "المحاسبة",
    "الفواتير الالكترونية",
    "المخزون",
    "اعدادات الحساب",
  ]);
  await expect(nav.locator('[data-nav-group="journals"]')).toHaveAttribute("open", "");
  for (const [name, href] of [
    ["القيود اليدوية", ENTRIES],
    ["المشتريات", "/ar/business/accounting/purchases"],
    ["العهدة", CUSTODY],
    ["الموردون", "/ar/business/accounting/suppliers"],
    ["الفواتير الالكترونية", "/ar/business/e-invoices"],
    ["الحسابات البنكية", "/ar/business/bank-accounts"],
    ["تسجيل الدخول والامان", "/ar/business/settings/security"],
    ["معلومات الموقع", "/ar/business/settings/location"],
    ["ختم وشعار المنشأة", "/ar/business/settings/branding"],
  ] as const) {
    await expect(nav.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
  }
  // "اشعارات" twice, like the design: after the HR group and under account settings.
  const notifications = nav.getByRole("link", { name: "اشعارات", exact: true });
  await expect(notifications).toHaveCount(2);
  for (const link of await notifications.all()) {
    await expect(link).toHaveAttribute("href", "/ar/business/settings/notifications");
  }
  await expect(nav.getByRole("link", { name: "القيود اليدوية", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await nav.locator('[data-nav-group="inventory"] > summary').click();
  await expect(nav.getByRole("link", { name: "المستودعات", exact: true })).toHaveAttribute(
    "href",
    "/ar/business/inventory/warehouses",
  );
  // Top bar breadcrumb names the page.
  await expect(page.locator('header nav li[aria-current="page"]').first()).toHaveText(
    "القيود اليدوية",
  );

  // Empty list (design 00).
  await expect(page.getByRole("heading", { level: 1, name: "القيود اليدوية" })).toBeVisible();
  await expect(page.getByText("لا توجد قيود يدوية بعد")).toBeVisible();
  await snap(page, "journal-empty");

  // A cost center of the owner (made through the business API).
  const center = await api("POST", "business/ERP/Accounting/cost-center", {
    name: "فرع الرياض",
    code: `CC-${STAMP}`,
  });
  expect(center.status, JSON.stringify(center.body)).toBe(201);
  const centerId = String(
    (await one(`SELECT id FROM cost_centers WHERE user_id = $1`, [ownerId])).id,
  );

  // Add page (design 01).
  await page.locator('[data-add="journalEntries"]').click();
  await page.waitForURL((url) => url.pathname === `${ENTRIES}/new`);
  await expect(page.getByRole("heading", { level: 1, name: "اضافة قيد" })).toBeVisible();
  await expect(page.locator("nav ol").filter({ hasText: "اضافة قيد" }).first()).toContainText(
    "القيود اليدوية",
  );
  await expect(page.locator("tr[data-line]")).toHaveCount(3);
  await expect(page.locator("[data-lines-count]")).toHaveText("3 أسطر");
  await expect(page.getByText("لم يتم اختيار ملف")).toBeVisible();
  await snap(page, "journal-add");
  const cash = await accountId("cash_in_treasury");
  const revenue = await accountId("property_rental_revenue");
  const line = (i: number) => page.locator(`tr[data-line="${i}"]`);
  // Only sub-accounts can be chosen: the parent of the cash account shows, disabled.
  const cashParent = String((await one(`SELECT parent_id FROM account_trees WHERE id = $1`, [cash])).parent_id);
  await expect(line(0).locator(`option[value="${cashParent}"]`)).toBeDisabled();
  await expect(line(0).locator(`option[value="${cash}"]`)).toBeEnabled();
  const toParent = await api("POST", "business/ERP/Accounting/COA/journals", {
    type: "manual",
    date: day(-1),
    lines: [
      { account_tree_id: cashParent, debit: 1, credit: 0 },
      { account_tree_id: revenue, debit: 0, credit: 1 },
    ],
  });
  expect(toParent.status).toBe(400);
  expect(toParent.body?.message).toBe(
    "The selected account has sub-accounts; choose one of its sub-accounts.",
  );
  expect(await rows(`SELECT id FROM journals WHERE user_id = $1`, [ownerId])).toHaveLength(0);

  // Empty save: the date and "two lines" checks.
  await page.locator("[data-save]").click();
  await expect(byId(page, "je-date-error")).toHaveText("هذا الحقل مطلوب.");
  await expect(byId(page, "je-lines-error")).toHaveText("أضف سطرين على الأقل فيهما مبالغ.");
  await snap(page, "journal-add-required");

  // Unbalanced lines: live totals and the backend-equal check.
  await byId(page, "je-description").fill("النقدية في الخزينة");
  await byId(page, "je-date").fill(day(-1));
  await line(0).locator('select[name="account"]').selectOption(cash);
  await line(0).locator('input[name="debit"]').fill("10");
  await line(0).locator('select[name="costCenter"]').selectOption(centerId);
  await line(0).locator('input[name="comment"]').fill("سداد مستحقات شركة مهد الاعمال");
  await line(1).locator('select[name="account"]').selectOption(revenue);
  await line(1).locator('input[name="credit"]').fill("5");
  await expect(page.locator('[data-total="debit"]')).toHaveText("10.00");
  await expect(page.locator('[data-total="credit"]')).toHaveText("5.00");
  await expect(page.locator("[data-difference]")).toHaveText("الفرق: 5.00");
  await page.locator("[data-save]").click();
  await expect(byId(page, "je-lines-error")).toHaveText("مجموع المدين يجب أن يساوي مجموع الدائن.");
  await snap(page, "journal-add-unbalanced");

  // Add a line, then remove it; fix the credit; attach a PDF; save.
  await page.locator("[data-add-line]").click();
  await expect(page.locator("tr[data-line]")).toHaveCount(4);
  await expect(page.locator("[data-lines-count]")).toHaveText("4 أسطر");
  await page.locator('[data-remove-line="3"]').click();
  await expect(page.locator("tr[data-line]")).toHaveCount(3);
  await line(1).locator('input[name="credit"]').fill("10");
  await expect(page.locator('[data-total="credit"]')).toHaveText("10.00");
  await expect(page.locator("[data-difference]")).toHaveCount(0);
  await byId(page, "je-file").setInputFiles({
    name: "receipt.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n%e2e\n"),
  });
  await expect(page.locator("[data-file-name]")).toHaveText("receipt.pdf");
  await snap(page, "journal-add-filled");
  await page.locator("[data-save]").click();
  await page.waitForURL((url) => url.pathname === ENTRIES);
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة القيد.");

  const entry = await one(
    `SELECT * FROM journals WHERE user_id = $1 AND deleted_at IS NULL`,
    [ownerId],
  );
  expect(entry).toMatchObject({ type: "manual", description: "النقدية في الخزينة", source_type: null });
  expect(num(entry.amount)).toBe(10);
  expect(dateOf(entry.date)).toBe(day(-1));
  expect(String(entry.file)).toMatch(/Journal/);
  const entryId = String(entry.id);
  const lines = await rows(
    `SELECT * FROM account_tree_journal WHERE journal_id = $1 ORDER BY created_at`,
    [entryId],
  );
  expect(lines).toHaveLength(2);
  expect(lines[0]).toMatchObject({
    account_tree_id: cash,
    cost_center_id: centerId,
    comment: "سداد مستحقات شركة مهد الاعمال",
  });
  expect([num(lines[0]?.debit), num(lines[0]?.credit)]).toEqual([10, 0]);
  expect(lines[1]).toMatchObject({ account_tree_id: revenue, cost_center_id: null });
  expect([num(lines[1]?.debit), num(lines[1]?.credit)]).toEqual([0, 10]);
  const number = String(entry.unique_id);
  for (const text of [`#${number}`, "النقدية في الخزينة", day(-1), "10.00 SAR"]) {
    await expect(row(page, entryId)).toContainText(text);
  }
  await expect(row(page, entryId).locator('[data-cell="lines"]')).toHaveText("2");
  await snap(page, "journal-one");

  await cooldown(page);

  // Eleven more through the API (12 in all), an automatic entry of a document (not listed)
  // and another owner's entry (never shown).
  for (let i = 1; i <= 11; i += 1) {
    const res = await api("POST", "business/ERP/Accounting/COA/journals", {
      type: "manual",
      date: day(-2),
      description: `قيد رقم ${i}`,
      lines: [
        { account_tree_id: cash, debit: i, credit: 0 },
        { account_tree_id: revenue, debit: 0, credit: i },
      ],
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  }
  await db.query(
    `INSERT INTO journals (id, user_id, type, date, amount, description, source_type, source_id, updated_at)
     VALUES (gen_random_uuid(), $1, 'manual', now(), 7, 'قيد آلي لسند', 'App\\Models\\ERP\\Accounting\\FinancialBond', gen_random_uuid(), now())`,
    [ownerId],
  );
  const otherToken = await businessToken(OTHER_PHONE);
  const otherId = subOf(otherToken);
  await api("GET", "business/ERP/Accounting/COA/account-tree/index", undefined, otherToken);
  const theirs = await api(
    "POST",
    "business/ERP/Accounting/COA/journals",
    {
      type: "manual",
      date: day(-1),
      description: "قيد مالك آخر",
      lines: [
        { account_tree_id: await accountId("cash_in_treasury", otherId), debit: 3, credit: 0 },
        { account_tree_id: await accountId("property_rental_revenue", otherId), debit: 0, credit: 3 },
      ],
    },
    otherToken,
  );
  expect(theirs.status, JSON.stringify(theirs.body)).toBe(200);
  // Another owner's account is refused on a line.
  const foreign = await api("POST", "business/ERP/Accounting/COA/journals", {
    type: "manual",
    date: day(-1),
    lines: [
      { account_tree_id: await accountId("cash_in_treasury", otherId), debit: 1, credit: 0 },
      { account_tree_id: revenue, debit: 0, credit: 1 },
    ],
  });
  expect(foreign.status).toBe(400);

  await page.goto(ENTRIES);
  await expect(tableRows(page)).toHaveCount(10);
  await expect(page.locator("[data-ec-shown]")).toHaveText("عرض 10 من أصل 12 قيد");
  await expect(page.locator("tbody")).not.toContainText("قيد آلي لسند");
  await expect(page.locator("tbody")).not.toContainText("قيد مالك آخر");
  await snap(page, "journal-list");
  await page.getByRole("link", { name: "الصفحة 2" }).click();
  await expect(tableRows(page)).toHaveCount(2);
  await expect(page.locator("[data-ec-shown]")).toHaveText("عرض 2 من أصل 12 قيد");

  await cooldown(page);

  // Search by number, description and day.
  await page.goto(ENTRIES);
  await search(page, "journalEntries", `#${number}`);
  await expect(row(page, entryId)).toBeVisible();
  await search(page, "journalEntries", "مهد");
  await expect(page.getByText("لا توجد نتائج")).toBeVisible();
  await search(page, "journalEntries", "الخزينة");
  await expect(tableRows(page)).toHaveCount(1);
  await search(page, "journalEntries", day(-2));
  await expect(tableRows(page)).toHaveCount(10);
  await expect(page.locator("[data-ec-shown]")).toHaveText("عرض 10 من أصل 11 قيد");
  await search(page, "journalEntries", "قيد مالك آخر");
  await expect(page.getByText("لا توجد نتائج")).toBeVisible();
  await snap(page, "journal-search-none");

  // Columns: hide the lines count and the date.
  await page.goto(ENTRIES);
  await toggleColumn(page, "lines");
  await page.waitForURL((url) => url.searchParams.get("hide") === "lines");
  await toggleColumn(page, "date");
  await page.waitForURL((url) => url.searchParams.get("hide") === "date,lines");
  await expect(page.locator("thead")).not.toContainText("عدد أسطر القيد");
  await expect(page.locator("thead")).not.toContainText("التاريخ");
  await snap(page, "journal-columns");

  // ⋮ menu (design 00): print, Excel and copy of the shown columns.
  const excel = await checkExport(page, "المعرف,الوصف,مجموع الدائن/المدين", 10);
  // Newest first: the page holds the eleven API entries' newest ten.
  expect(excel[1]).toMatch(/^#\d+,قيد رقم 11,11\.00 SAR$/);

  await cooldown(page);

  // Delete: cancel keeps it, confirm archives it (out of the list and the ledger). The first
  // entry is on page 2 (newest first): find it by its description.
  await page.goto(`${ENTRIES}?search=${encodeURIComponent("الخزينة")}`);
  await row(page, entryId).locator(`[data-delete="${entryId}"]`).click();
  const confirm = page.locator('[data-dialog="delete"]');
  await expect(confirm.getByRole("heading", { name: "هل أنت متأكد من حذف القيد؟" })).toBeVisible();
  await snap(page, "journal-delete");
  await confirm.getByRole("link", { name: "إلغاء" }).click();
  await expect(confirm).toHaveCount(0);
  expect((await one(`SELECT deleted_at FROM journals WHERE id = $1`, [entryId])).deleted_at).toBeNull();
  await row(page, entryId).locator(`[data-delete="${entryId}"]`).click();
  await confirm.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toHaveText("تم حذف القيد.");
  expect((await one(`SELECT deleted_at FROM journals WHERE id = $1`, [entryId])).deleted_at).not.toBeNull();
  await expect(row(page, entryId)).toHaveCount(0);
  await page.goto(ENTRIES);
  await expect(page.locator("[data-ec-shown]")).toHaveText("عرض 10 من أصل 11 قيد");
  // Another owner cannot delete this owner's entries (API).
  const someId = String(
    (await one(`SELECT id FROM journals WHERE user_id = $1 AND description = 'قيد رقم 1'`, [ownerId])).id,
  );
  expect((await api("DELETE", `business/ERP/Accounting/COA/manual-journals/${someId}`, undefined, otherToken)).status).toBe(404);
  expect((await one(`SELECT deleted_at FROM journals WHERE id = $1`, [someId])).deleted_at).toBeNull();
  await snap(page, "journal-deleted");
});

test("custody: add (HR employee, cash, items; typed employee), list tools and details", async ({
  page,
}) => {
  await login(page, CUSTODY, CUSTODY_PHONE);
  await expect(page.getByRole("heading", { level: 1, name: "العهدة" })).toBeVisible();
  await expect(page.getByText("لا توجد عهد بعد")).toBeVisible();
  await expect(page.locator('aside nav [aria-current="page"]')).toHaveText("العهدة");
  // The add button reads as in the design.
  await expect(page.locator('[data-add="custody"]').first()).toHaveText("اضافة فاتورة");
  await snap(page, "custody-empty");

  // An HR employee of the owner (business employee API).
  const employee = await api("POST", "business/humanResourcesSection/employee/add", {
    employee_name: `emp-${STAMP}-cu`,
    first_name: "سامر",
    last_name: "سماري",
    job_title: "مساعد مشرف عقاري",
    mobile_number: `9665${STAMP}11`,
    gender: "male",
    employee_type_id: employeeTypeId,
    salary: 5000,
  });
  expect(employee.status, JSON.stringify(employee.body)).toBe(201);
  const employeeId = String((employee.body?.data as Json).id);

  // Add dialog (design 01): cash and HR switches on, one item.
  await page.locator('[data-add="custody"]').click();
  const dialog = page.locator('[data-dialog="custody-form"]');
  await expect(dialog.getByRole("heading", { name: "إضافة عهدة" })).toBeVisible();
  await expect(dialog.locator('[data-switch="cash"]')).toHaveAttribute("aria-checked", "true");
  await expect(dialog.locator('[data-switch="isHr"]')).toHaveAttribute("aria-checked", "true");
  await expect(dialog.locator("[data-custody-item]")).toHaveCount(1);
  await expect(dialog.getByText("بند #1")).toBeVisible();
  await snap(page, "custody-add");

  // Empty save: amount and employee are required.
  await dialog.locator("[data-save-custody]").click();
  await expect(byId(dialog, "custody-amount-error")).toHaveText("هذا الحقل مطلوب.");
  await expect(byId(dialog, "custody-employeeId-error")).toHaveText("هذا الحقل مطلوب.");
  await snap(page, "custody-add-required");

  await byId(dialog, "custody-amount").fill("150");
  await byId(dialog, "custody-employeeId").selectOption(employeeId);
  await byId(dialog, "custody-date").fill(day(-1));
  await byId(dialog, "custody-place").fill("ضمن الشركة");
  await byId(dialog, "custody-items.0.title").fill("لابتوب");
  await byId(dialog, "custody-items.0.quantity").fill("1");
  await byId(dialog, "custody-items.0.description").fill("Dell");
  await byId(dialog, "custody-items.0.notes").fill("جديد");
  // Add two more items, remove the third.
  await dialog.locator("[data-add-item]").click();
  await dialog.locator("[data-add-item]").click();
  await expect(dialog.locator("[data-custody-item]")).toHaveCount(3);
  await byId(dialog, "custody-items.1.title").fill("مفاتيح المكتب");
  await byId(dialog, "custody-items.1.quantity").fill("2");
  await dialog.locator('[data-remove-item="3"]').click();
  await expect(dialog.locator("[data-custody-item]")).toHaveCount(2);
  await snap(page, "custody-add-filled");
  await dialog.locator("[data-save-custody]").click();
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة العهدة.");
  await expect(dialog).toHaveCount(0);

  const first = await one(`SELECT * FROM pledges WHERE user_id = $1`, [ownerId]);
  expect(first).toMatchObject({
    employee_id: employeeId,
    is_hr: true,
    cash_pledge: true,
    receive_place: "ضمن الشركة",
    employee_name: "سامر سماري",
    job_title: "مساعد مشرف عقاري",
  });
  expect(num(first.amount)).toBe(150);
  expect(dateOf(first.date)).toBe(day(-1));
  const firstId = String(first.id);
  const items = await rows(
    `SELECT address, quantity, description, notes FROM data_pledges WHERE pledge_id = $1 ORDER BY created_at, address`,
    [firstId],
  );
  expect(items).toEqual(
    expect.arrayContaining([
      { address: "لابتوب", quantity: 1, description: "Dell", notes: "جديد" },
      { address: "مفاتيح المكتب", quantity: 2, description: null, notes: null },
    ]),
  );
  expect(items).toHaveLength(2);
  const listDay = (d: string) => d.split("-").reverse().join("/");
  for (const text of [`#${first.unique_id}`, "سامر سماري", "مساعد مشرف عقاري", "ضمن الشركة", listDay(day(-1))]) {
    await expect(row(page, firstId)).toContainText(text);
  }
  await snap(page, "custody-one");

  // Second custody (design 02): not cash, employee not in HR (typed name and job title).
  await page.locator('[data-add="custody"]').click();
  await dialog.locator('[data-switch="cash"]').click();
  await expect(byId(dialog, "custody-amount")).toHaveCount(0);
  await dialog.locator('[data-switch="isHr"]').click();
  await expect(byId(dialog, "custody-employeeId")).toHaveCount(0);
  await snap(page, "custody-add-typed");
  await dialog.locator("[data-save-custody]").click();
  await expect(byId(dialog, "custody-employeeName-error")).toHaveText("هذا الحقل مطلوب.");
  await byId(dialog, "custody-employeeName").fill("شادي");
  await byId(dialog, "custody-jobTitle").fill("مدير");
  await byId(dialog, "custody-date").fill(day(-2));
  await byId(dialog, "custody-place").fill("المستودع");
  await byId(dialog, "custody-items.0.title").fill("سيارة");
  await byId(dialog, "custody-items.0.quantity").fill("1");
  await dialog.locator("[data-save-custody]").click();
  await expect(page.locator('[data-notice="created"]')).toBeVisible();
  const second = await one(
    `SELECT * FROM pledges WHERE user_id = $1 AND employee_name = 'شادي'`,
    [ownerId],
  );
  expect(second).toMatchObject({
    employee_id: null,
    is_hr: false,
    cash_pledge: false,
    amount: null,
    job_title: "مدير",
    receive_place: "المستودع",
  });
  const secondId = String(second.id);
  expect(await rows(`SELECT id FROM data_pledges WHERE pledge_id = $1`, [secondId])).toHaveLength(1);

  // Another owner's custody never shows.
  const otherToken = await businessToken(OTHER_PHONE);
  const theirs = await api(
    "POST",
    "business/ERP/Accounting/pledge",
    { employee_name: "غريب", receive_place: "الرياض" },
    otherToken,
  );
  expect(theirs.status).toBe(200);
  // An HR custody for another owner's employee is refused.
  const foreignEmployee = await api(
    "POST",
    "business/ERP/Accounting/pledge",
    { is_hr: true, employee_id: employeeId },
    otherToken,
  );
  expect(foreignEmployee.status).toBe(400);

  await page.goto(CUSTODY);
  await expect(tableRows(page)).toHaveCount(2);
  await expect(page.locator("[data-ec-count]")).toHaveText("2 عهد");
  await expect(page.locator("[data-ec-shown]")).toHaveText("عرض 2 من أصل 2 عهد");
  await expect(page.locator("tbody")).not.toContainText("غريب");
  await snap(page, "custody-list");

  await cooldown(page);

  // Search by HR employee name, typed name, place and number.
  await search(page, "custody", "سامر");
  await expect(tableRows(page)).toHaveCount(1);
  await expect(row(page, firstId)).toBeVisible();
  await search(page, "custody", "شادي");
  await expect(row(page, secondId)).toBeVisible();
  await expect(tableRows(page)).toHaveCount(1);
  await search(page, "custody", "المستودع");
  await expect(tableRows(page)).toHaveCount(1);
  await search(page, "custody", `#${first.unique_id}`);
  await expect(row(page, firstId)).toBeVisible();
  await search(page, "custody", "غريب");
  await expect(page.getByText("لا توجد نتائج")).toBeVisible();

  // Columns and export.
  await page.goto(CUSTODY);
  await toggleColumn(page, "place");
  await page.waitForURL((url) => url.searchParams.get("hide") === "place");
  await expect(page.locator("thead")).not.toContainText("مكان الاستلام");
  await snap(page, "custody-columns");
  const excel = await checkExport(page, "الرقم المرجعي,اسم الموظف,المسمى الوظيفي,التاريخ", 2);
  expect(excel).toContain(`#${first.unique_id},سامر سماري,مساعد مشرف عقاري,${listDay(day(-1))}`);

  await cooldown(page);

  // Details (design 03): custody and employee information, the items.
  await page.goto(CUSTODY);
  await row(page, firstId).locator(`[data-view="${firstId}"]`).click();
  await page.waitForURL((url) => url.pathname === `${CUSTODY}/${firstId}`);
  await expect(page.getByRole("heading", { level: 1, name: "تفاصيل العهدة" })).toBeVisible();
  await expect(page.locator('[data-fact="place"]')).toContainText("ضمن الشركة");
  await expect(page.locator('[data-fact="date"]')).toContainText(day(-1));
  await expect(page.locator('[data-fact="cash"]')).toContainText("نعم");
  await expect(page.locator('[data-fact="isHr"]')).toContainText("نعم");
  // Like the design: no amount and no items on the page (they stay in the API).
  await expect(page.locator('[data-fact="amount"]')).toHaveCount(0);
  await expect(page.locator("[data-employee-name]")).toHaveText("سامر سماري");
  await expect(page.locator("[data-employee-phone]")).toContainText(`9665${STAMP}11`);
  await expect(page.locator("[data-employee-gender]")).toHaveText("ذكر");
  await expect(page.locator("[data-item]")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("لابتوب");
  // The API keeps the amount and the items, in the order they were added.
  const shown = await api("GET", `business/ERP/Accounting/pledge/${firstId}`);
  expect(shown.status).toBe(200);
  const data = shown.body?.data as Json;
  expect(num(data.amount)).toBe(150);
  expect((data.items as Json[]).map((item) => item.address)).toEqual(["لابتوب", "مفاتيح المكتب"]);
  await snap(page, "custody-details");
  // The typed one: no HR, not cash.
  await page.goto(`${CUSTODY}/${secondId}`);
  await expect(page.locator('[data-fact="cash"]')).toContainText("لا");
  await expect(page.locator('[data-fact="isHr"]')).toContainText("لا");
  await expect(page.locator('[data-card="employee"]')).toContainText("شادي");
  await snap(page, "custody-details-typed");
  // Another owner's custody id: not found.
  await page.goto(`${CUSTODY}/${String((theirs.body?.data as Json).id)}`);
  await expect(page.getByText("هذه العهدة غير موجودة.")).toBeVisible();
  await page.locator("[data-back]").first().click();
  await page.waitForURL((url) => url.pathname === CUSTODY);
});

test("phone width and English", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, ENTRIES, EN_PHONE);
  await expect(page.getByRole("heading", { level: 1, name: "القيود اليدوية" })).toBeVisible();
  await snap(page, "journal-phone");
  await page.goto(`${ENTRIES}/new`);
  await expect(page.locator("tr[data-line]")).toHaveCount(3);
  await snap(page, "journal-add-phone");
  await page.goto(`${CUSTODY}?add=1`);
  await expect(page.locator('[data-dialog="custody-form"]')).toBeVisible();
  await snap(page, "custody-add-phone");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/business/accounting/journal-entries");
  await expect(page.getByRole("heading", { level: 1, name: "Manual entries" })).toBeVisible();
  await expect(page.locator("aside nav [data-nav-section]").first()).toHaveText("Accounting");
  await snap(page, "journal-en");
  await page.goto("/en/business/accounting/custody");
  await expect(page.getByRole("heading", { level: 1, name: "Custody" })).toBeVisible();
  await snap(page, "custody-en");
});
