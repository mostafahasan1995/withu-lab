import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business HR pay-adjustment pages against the real backend and web app, in Arabic
 * (designs hr-bonuses, hr-deductions, hr-advances; the HR sidebar group belongs to another
 * branch, so the pages are opened by URL):
 * 1. المكافآت: empty list, add dialog (field errors that go once fixed), save; 12 bonuses:
 *    pages, search by employee name / mobile, columns, print / Excel / copy (all rows or the
 *    ticked ones), edit (no employee field, description cleared), delete (cancel, confirm);
 *    another owner's bonus never shown; payroll adds the month's bonuses;
 * 2. الخصومات: add (job title filled from the employee, read only), number column and search
 *    by number, edit (other employee and type), delete; payroll takes them off;
 * 3. السلف: add (job title and mobile filled from the employee; mobile and repayment order
 *    checks), status, edit every field, delete, another owner's advance refused; payroll;
 * 4. phone width and English.
 * Employees are created through the business employee API (type through the admin API).
 * Every write is checked in the database (and the payroll API).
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
const BONUS_PHONE = `05${STAMP}31`;
const DEDUCTION_PHONE = `05${STAMP}42`;
const ADVANCE_PHONE = `05${STAMP}53`;
const OTHER_PHONE = `05${STAMP}64`;
const EN_PHONE = `05${STAMP}75`;

let db: Client;
let token = "";
let ownerId = "";
let employeeTypeId = "";

type Json = Record<string, unknown>;
type Employee = { id: string; name: string; job: string; mobile: string };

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
const THIS_MONTH = { year: day(0).slice(0, 4), month: String(Number(day(0).slice(5, 7))) };
/** First day of this month (app time): every dated row of the tests is in this month. */
const monthDay = (n: number) => `${day(0).slice(0, 8)}${String(n).padStart(2, "0")}`;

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
const dialogOf = (page: Page, kind: string) => page.locator(`[data-dialog="${kind}-form"]`);
const field = (scope: Locator, name: string) => scope.locator(`#hr-${name}`);
const errorOf = (scope: Locator, name: string) => scope.locator(`#hr-${name}-error`);
const save = (scope: Locator) => scope.locator("[data-save-hr]").click();

async function openMenu(page: Page, id: string, action: "edit" | "delete") {
  await page.locator(`[data-dropdown="actions-${id}"] > summary`).click();
  await page.locator(`[data-dropdown="actions-${id}"] [data-action="${action}"]`).click();
}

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

/** An employee of the signed-in owner (or of `bearer`'s owner) through the business employee API. */
async function addEmployee(
  first: string,
  last: string,
  job: string,
  mobile: string,
  bearer = token,
): Promise<Employee> {
  const res = await api(
    "POST",
    "business/humanResourcesSection/employee/add",
    {
      employee_name: `emp-${STAMP}-${mobile.slice(-4)}`,
      first_name: first,
      last_name: last,
      job_title: job,
      mobile_number: mobile,
      employee_type_id: employeeTypeId,
      salary: 5000,
    },
    bearer,
  );
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { id: String((res.body?.data as Json).id), name: `${first} ${last}`, job, mobile };
}

/** The owner's payroll line of an employee this month. */
async function payrollOf(employeeId: string) {
  const res = await api(
    "GET",
    `business/humanResourcesSection/payroll?year=${THIS_MONTH.year}&month=${THIS_MONTH.month}`,
  );
  expect(res.status).toBe(200);
  const line = (res.body?.data as Json[]).find((l) => (l.employee as Json).id === employeeId);
  expect(line).toBeTruthy();
  return line as Json;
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

test("bonuses: add with checks, list tools, export, edit, delete and payroll", async ({ page }) => {
  await login(page, "/ar/business/hr/bonuses", BONUS_PHONE);
  const salem = await addEmployee("سالم", "سليم", "مساعد مشرف عقاري", `9665${STAMP}11`);
  const ahmad = await addEmployee("أحمد", "الحربي", "مشرف صيانة", `9665${STAMP}22`);

  await page.goto("/ar/business/hr/bonuses");
  await expect(page.getByRole("heading", { level: 1, name: "المكافآت" })).toBeVisible();
  await expect(page.getByText("لا توجد مكافآت بعد")).toBeVisible();
  await snap(page, "bonuses-empty");

  // Add dialog (design 00): empty save -> each required field says so.
  await page.locator('[data-add="bonuses"]').click();
  const dialog = dialogOf(page, "bonuses");
  await expect(dialog.getByRole("heading", { name: "اضافة مكافأة" })).toBeVisible();
  await expect(dialog.getByText("يرجى تعبئة المعلومات التالية لإضافة مكافأة إلى النظام.")).toBeVisible();
  await expect(field(dialog, "employeeId")).toBeFocused();
  await expect(field(dialog, "type")).toHaveValue("awarding");
  await expect(dialog.getByText("SAR").first()).toBeVisible();
  await snap(page, "bonuses-add");
  await save(dialog);
  for (const name of ["employeeId", "amount", "date"]) {
    await expect(errorOf(dialog, name)).toHaveText("هذا الحقل مطلوب.");
  }
  await snap(page, "bonuses-add-required");
  await field(dialog, "amount").fill("12.345");
  await save(dialog);
  await expect(errorOf(dialog, "amount")).toHaveText("أدخل مبلغاً (0 أو أكثر)، بخانتين عشريتين على الأكثر.");
  await field(dialog, "employeeId").selectOption(salem.id);
  await expect(errorOf(dialog, "employeeId")).toHaveCount(0);
  await field(dialog, "amount").fill("150.5");
  await expect(errorOf(dialog, "amount")).toHaveCount(0);
  await field(dialog, "type").selectOption("commission");
  await field(dialog, "date").fill(monthDay(5));
  await field(dialog, "description").fill("عمل اضافي");
  await save(dialog);
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة المكافأة.");
  await expect(dialog).toHaveCount(0);

  const first = await one(`SELECT * FROM employee_rewards WHERE user_id = $1`, [ownerId]);
  expect(first).toMatchObject({ employee_id: salem.id, type: "commission", description: "عمل اضافي" });
  expect(num(first.value)).toBe(150.5);
  expect(dateOf(first.date)).toBe(monthDay(5));
  const firstId = String(first.id);
  const firstRow = row(page, firstId);
  for (const text of ["سالم سليم", "مساعد مشرف عقاري", salem.mobile, "150.5 SAR", "عمولة", monthDay(5)]) {
    await expect(firstRow).toContainText(text);
  }
  await snap(page, "bonuses-one");

  // Eleven more (12 in all): one more through the dialog's API route, ten in the database;
  // and another owner's bonus that must never show.
  const created = await api("POST", "business/humanResourcesSection/reward", {
    employee_id: ahmad.id,
    value: 10,
    type: "awarding",
    date: monthDay(6),
  });
  expect(created.status).toBe(201);
  for (let i = 1; i <= 10; i += 1) {
    await db.query(
      `INSERT INTO employee_rewards (id, date, type, user_id, employee_id, value, updated_at, created_at)
       VALUES (gen_random_uuid(), $1, 'awarding', $2, $3, 10, now(), now() - ($4 || ' minutes')::interval)`,
      [monthDay(7), ownerId, ahmad.id, String(i)],
    );
  }
  const otherToken = await businessToken(OTHER_PHONE);
  const stranger = await addEmployee("غريب", "آخر", "حارس", `9665${STAMP}99`, otherToken);
  const otherBonus = await api(
    "POST",
    "business/humanResourcesSection/reward",
    { employee_id: stranger.id, value: 999, type: "others", date: monthDay(5) },
    otherToken,
  );
  expect(otherBonus.status).toBe(201);
  // Another owner's employee is refused.
  const foreign = await api("POST", "business/humanResourcesSection/reward", {
    employee_id: stranger.id,
    value: 1,
    type: "others",
    date: monthDay(5),
  });
  expect(foreign.status).toBe(400);

  await page.goto("/ar/business/hr/bonuses");
  await expect(tableRows(page)).toHaveCount(10);
  await expect(page.locator("[data-hr-shown]")).toHaveText("عرض 10 من أصل 12 مكافآت");
  await expect(page.locator("tbody")).not.toContainText("غريب");
  await snap(page, "bonuses-list");
  await page.getByRole("link", { name: "الصفحة 2" }).click();
  await expect(tableRows(page)).toHaveCount(2);
  await expect(page.locator("[data-hr-shown]")).toHaveText("عرض 2 من أصل 12 مكافآت");

  // Search by employee name, then by mobile; another owner's employee finds nothing.
  await search(page, "bonuses", "سالم");
  await expect(tableRows(page)).toHaveCount(1);
  await expect(row(page, firstId)).toBeVisible();
  await search(page, "bonuses", ahmad.mobile);
  await expect(tableRows(page)).toHaveCount(10);
  await expect(page.locator("[data-hr-shown]")).toHaveText("عرض 10 من أصل 11 مكافآت");
  await search(page, "bonuses", "غريب");
  await expect(page.getByText("لا توجد نتائج")).toBeVisible();
  await snap(page, "bonuses-search-none");

  await cooldown(page);

  // Columns: hide the mobile and the type.
  await page.goto("/ar/business/hr/bonuses");
  await toggleColumn(page, "phone");
  await page.waitForURL((url) => url.searchParams.get("hide") === "phone");
  await toggleColumn(page, "type");
  await page.waitForURL((url) => url.searchParams.get("hide") === "phone,type");
  await expect(page.locator("thead")).not.toContainText("رقم الجوال");
  await expect(page.locator("thead")).not.toContainText("نوع المكافأة");
  await expect(page.locator("tbody")).not.toContainText(ahmad.mobile);
  await snap(page, "bonuses-columns");

  // ⋮ menu (design 03): print, Excel and copy of the shown columns.
  await page.locator('[data-dropdown="export"] > summary').click();
  await expect(page.locator('[data-dropdown="export"] [data-export]')).toHaveText(["طباعة", "ملف اكسل", "نسخ"]);
  await snap(page, "bonuses-export-menu");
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
  const all = await excelLines(page);
  expect(all[0]).toBe("اسم الموظف,المسمى الوظيفي,المبلغ,التاريخ");
  expect(all).toHaveLength(11);
  await exportMenu(page, "copy");
  await expect(page.locator("[data-export-note]")).toHaveText("تم نسخ الصفوف.");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.split("\n")).toHaveLength(11);
  expect(copied.split("\n")[0]).toBe("اسم الموظف\tالمسمى الوظيفي\tالمبلغ\tالتاريخ");
  // Only the ticked rows once some are ticked.
  await page.goto("/ar/business/hr/bonuses?search=سالم");
  await row(page, firstId).locator('input[data-bulk]').check();
  const ticked = await excelLines(page);
  expect(ticked).toEqual([
    "اسم الموظف,المسمى الوظيفي,رقم الجوال,المبلغ,نوع المكافأة,التاريخ",
    `سالم سليم,مساعد مشرف عقاري,${salem.mobile},150.5 SAR,عمولة,${monthDay(5)}`,
  ]);

  // Payroll of the month adds the bonuses (150.5 for Salem, 11 x 10 for Ahmad).
  expect(num((await payrollOf(salem.id)).total_rewards)).toBe(150.5);
  expect(num((await payrollOf(ahmad.id)).total_rewards)).toBe(110);

  // Edit (design 01): no employee field; type, amount, date, description; the note.
  await openMenu(page, firstId, "edit");
  await expect(dialog.getByRole("heading", { name: "تعديل المكافأة" })).toBeVisible();
  await expect(field(dialog, "employeeId")).toHaveCount(0);
  await expect(field(dialog, "type")).toBeFocused();
  await expect(field(dialog, "amount")).toHaveValue("150.5");
  await expect(field(dialog, "description")).toHaveValue("عمل اضافي");
  await expect(dialog.getByText("سيتم تطبيق التعديلات على هذا السجل فقط.")).toBeVisible();
  await snap(page, "bonuses-edit");
  await field(dialog, "type").selectOption("others");
  await field(dialog, "amount").fill("20");
  await field(dialog, "date").fill(monthDay(8));
  await field(dialog, "description").fill("");
  await save(dialog);
  await expect(page.locator('[data-notice="updated"]')).toHaveText("تم حفظ تعديلات المكافأة.");
  const edited = await one(`SELECT * FROM employee_rewards WHERE id = $1`, [firstId]);
  expect(edited).toMatchObject({ employee_id: salem.id, type: "others", description: "" });
  expect(num(edited.value)).toBe(20);
  expect(dateOf(edited.date)).toBe(monthDay(8));
  await expect(row(page, firstId)).toContainText("20 SAR");
  await expect(row(page, firstId)).toContainText("أخرى");

  // Delete (design 02): cancel keeps it, confirm removes it.
  await openMenu(page, firstId, "delete");
  const confirm = page.locator('[data-dialog="delete"]');
  await expect(confirm.getByRole("heading", { name: "هل أنت متأكد من حذف المكافأة؟" })).toBeVisible();
  await expect(confirm.getByText("لا يمكنك استعادة المكافأة بعد حذفها!")).toBeVisible();
  await snap(page, "bonuses-delete");
  await confirm.getByRole("link", { name: "إلغاء" }).click();
  await expect(confirm).toHaveCount(0);
  await one(`SELECT id FROM employee_rewards WHERE id = $1`, [firstId]);
  await openMenu(page, firstId, "delete");
  await confirm.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toHaveText("تم حذف المكافأة.");
  expect(await rows(`SELECT id FROM employee_rewards WHERE id = $1`, [firstId])).toHaveLength(0);
  expect(await rows(`SELECT id FROM employee_rewards WHERE user_id = $1`, [ownerId])).toHaveLength(11);
  // The other owner's bonus is untouched.
  await one(`SELECT id FROM employee_rewards WHERE id = $1`, [(otherBonus.body?.data as Json).id]);
  expect(num((await payrollOf(salem.id)).total_rewards)).toBe(0);
});

test("deductions: job title from the employee, number search, edit, delete and payroll", async ({ page }) => {
  await login(page, "/ar/business/hr/deductions", DEDUCTION_PHONE);
  const salem = await addEmployee("سالم", "سليم", "إشراف عقاري", `9665${STAMP}33`);
  const ahmad = await addEmployee("أحمد", "علي", "محاسب", `9665${STAMP}44`);

  await page.goto("/ar/business/hr/deductions");
  await expect(page.getByRole("heading", { level: 1, name: "الخصومات" })).toBeVisible();
  await page.locator('[data-add="deductions"]').click();
  const dialog = dialogOf(page, "deductions");
  await expect(dialog.getByRole("heading", { name: "اضافة خصم" })).toBeVisible();
  await expect(field(dialog, "type")).toHaveValue("violation_system");
  await expect(field(dialog, "jobTitle")).toHaveAttribute("readonly", "");
  await snap(page, "deductions-add");
  await save(dialog);
  for (const name of ["employeeId", "amount", "date"]) {
    await expect(errorOf(dialog, name)).toHaveText("هذا الحقل مطلوب.");
  }
  // Choosing the employee fills the job title.
  await field(dialog, "employeeId").selectOption(salem.id);
  await expect(field(dialog, "jobTitle")).toHaveValue("إشراف عقاري");
  await field(dialog, "amount").fill("75");
  await field(dialog, "date").fill(monthDay(3));
  await field(dialog, "description").fill("تأخير");
  await snap(page, "deductions-add-filled");
  await save(dialog);
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة الخصم.");
  const first = await one(`SELECT * FROM employee_discounts WHERE user_id = $1`, [ownerId]);
  expect(first).toMatchObject({ employee_id: salem.id, type: "violation_system", description: "تأخير" });
  expect(num(first.value)).toBe(75);
  expect(dateOf(first.date)).toBe(monthDay(3));
  const id = String(first.id);
  for (const text of [`#${String(first.unique_id)}`, "سالم سليم", "إشراف عقاري", salem.mobile, "75 SAR", "مخالفة انظمة", monthDay(3)]) {
    await expect(row(page, id)).toContainText(text);
  }

  const second = await api("POST", "business/humanResourcesSection/discount", {
    employee_id: ahmad.id,
    value: 30,
    type: "other_payments",
    date: monthDay(4),
  });
  expect(second.status).toBe(201);
  await page.goto("/ar/business/hr/deductions");
  await expect(tableRows(page)).toHaveCount(2);
  await expect(page.locator("[data-hr-shown]")).toHaveText("عرض 2 من أصل 2 خصومات");
  await expect(page.locator("tbody")).toContainText("مدفوعات أخرى");
  await snap(page, "deductions-list");
  // Search by the number shown ("#…").
  // The backend matches "contains" (a short number may also be inside a mobile): every row
  // shown has the text, and this deduction is one of them.
  await search(page, "deductions", `#${String(first.unique_id)}`);
  await expect(row(page, id)).toBeVisible();
  for (const shownRow of await tableRows(page).all()) {
    await expect(shownRow).toContainText(String(first.unique_id));
  }
  await page.goto("/ar/business/hr/deductions");

  expect(num((await payrollOf(salem.id)).total_discounts)).toBe(75);

  // Edit (design 01): another employee (its job title follows) and type.
  await openMenu(page, id, "edit");
  await expect(dialog.getByRole("heading", { name: "تعديل الخصم" })).toBeVisible();
  await expect(field(dialog, "employeeId")).toHaveValue(salem.id);
  await expect(field(dialog, "jobTitle")).toHaveValue("إشراف عقاري");
  await expect(field(dialog, "amount")).toHaveValue("75");
  await expect(field(dialog, "description")).toHaveValue("تأخير");
  await expect(dialog.getByText("سيتم تطبيق التعديلات على هذا السجل فقط.")).toBeVisible();
  await snap(page, "deductions-edit");
  await field(dialog, "employeeId").selectOption(ahmad.id);
  await expect(field(dialog, "jobTitle")).toHaveValue("محاسب");
  await field(dialog, "type").selectOption("others");
  await field(dialog, "amount").fill("80.25");
  await save(dialog);
  await expect(page.locator('[data-notice="updated"]')).toHaveText("تم حفظ تعديلات الخصم.");
  const edited = await one(`SELECT * FROM employee_discounts WHERE id = $1`, [id]);
  expect(edited).toMatchObject({ employee_id: ahmad.id, type: "others" });
  expect(num(edited.value)).toBe(80.25);
  await expect(row(page, id)).toContainText("أحمد علي");
  await expect(row(page, id)).toContainText("80.25 SAR");
  expect(num((await payrollOf(salem.id)).total_discounts)).toBe(0);
  expect(num((await payrollOf(ahmad.id)).total_discounts)).toBe(110.25);

  // Delete (design 02).
  await openMenu(page, id, "delete");
  const confirm = page.locator('[data-dialog="delete"]');
  await expect(confirm.getByRole("heading", { name: "هل أنت متأكد من حذف الخصم؟" })).toBeVisible();
  await snap(page, "deductions-delete");
  await confirm.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toHaveText("تم حذف الخصم.");
  expect(await rows(`SELECT id FROM employee_discounts WHERE id = $1`, [id])).toHaveLength(0);
  await expect(tableRows(page)).toHaveCount(1);
});

test("advances: job and mobile from the employee, checks, status, edit, delete and payroll", async ({ page }) => {
  await login(page, "/ar/business/hr/advances", ADVANCE_PHONE);
  const salem = await addEmployee("سالم", "السالم", "إشراف عقاري", `9665${STAMP}55`);
  const ahmad = await addEmployee("أحمد", "سعيد", "سائق", `9665${STAMP}66`);

  await page.goto("/ar/business/hr/advances");
  await expect(page.getByRole("heading", { level: 1, name: "السلف" })).toBeVisible();
  await expect(page.getByText("لا توجد سلف بعد")).toBeVisible();
  await page.locator('[data-add="advances"]').click();
  const dialog = dialogOf(page, "advances");
  await expect(dialog.getByRole("heading", { name: "اضافة سلفة" })).toBeVisible();
  await expect(dialog.getByText("+966")).toBeVisible();
  await snap(page, "advances-add");
  await save(dialog);
  for (const name of ["employeeId", "jobTitle", "phone", "amount", "monthly", "date", "start", "end"]) {
    await expect(errorOf(dialog, name)).toHaveText("هذا الحقل مطلوب.");
  }
  await snap(page, "advances-add-required");

  // The employee fills the job title and the mobile; both stay editable.
  await field(dialog, "employeeId").selectOption(salem.id);
  await expect(field(dialog, "jobTitle")).toHaveValue("إشراف عقاري");
  await expect(field(dialog, "phone")).toHaveValue(salem.mobile.slice(3));
  await field(dialog, "phone").fill("12345");
  await field(dialog, "amount").fill("100");
  await field(dialog, "monthly").fill("10");
  await field(dialog, "date").fill(monthDay(2));
  await field(dialog, "start").fill(day(-1));
  await field(dialog, "end").fill(day(-2));
  await save(dialog);
  await expect(errorOf(dialog, "phone")).toHaveText("أدخل رقم جوال سعودي يبدأ بـ 5 (9 أرقام).");
  await expect(errorOf(dialog, "end")).toHaveText("نهاية السداد قبل بدايته.");
  await snap(page, "advances-add-invalid");
  await field(dialog, "phone").fill(`55${STAMP}0`);
  await expect(errorOf(dialog, "phone")).toHaveCount(0);
  await field(dialog, "end").fill(day(150));
  await expect(errorOf(dialog, "end")).toHaveCount(0);
  await save(dialog);
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة السلفة.");

  const first = await one(`SELECT * FROM advances WHERE user_id = $1`, [ownerId]);
  expect(first).toMatchObject({
    employee_id: salem.id,
    employee_name: "سالم السالم",
    job_name: "إشراف عقاري",
    phone: `96655${STAMP}0`,
  });
  expect(num(first.advance_amount)).toBe(100);
  expect(num(first.discount_amount)).toBe(10);
  expect(dateOf(first.date)).toBe(monthDay(2));
  expect(dateOf(first.start_date)).toBe(day(-1));
  expect(dateOf(first.end_date)).toBe(day(150));
  const id = String(first.id);
  for (const text of [`#${String(first.unique_id)}`, "سالم السالم", "إشراف عقاري", `96655${STAMP}0`, "100.00 SAR", "10.00 SAR", monthDay(2), "قيد السداد"]) {
    await expect(row(page, id)).toContainText(text);
  }
  await snap(page, "advances-one");

  // A second advance (repayment not started yet) through the API, and another owner's one.
  const later = await api("POST", "business/humanResourcesSection/advance", {
    employee_id: ahmad.id,
    employee_name: ahmad.name,
    job_name: ahmad.job,
    phone: ahmad.mobile,
    advance_amount: 500,
    discount_amount: 50,
    date: monthDay(4),
    start_date: day(40),
    end_date: day(200),
  });
  expect(later.status).toBe(201);
  const laterId = String((later.body?.data as Json).id);
  await page.goto("/ar/business/hr/advances");
  await expect(tableRows(page)).toHaveCount(2);
  await expect(page.locator("[data-hr-shown]")).toHaveText("عرض 2 من أصل 2 سلف");
  await expect(row(page, laterId).locator('[data-cell="status"]')).toHaveText("لم يبدأ السداد");
  await snap(page, "advances-list");
  await search(page, "advances", "أحمد");
  await expect(tableRows(page)).toHaveCount(1);
  await expect(row(page, laterId)).toBeVisible();
  await page.goto("/ar/business/hr/advances");

  // The payroll of the month takes off the advances dated in it (backend rule).
  expect(num((await payrollOf(salem.id)).total_advances)).toBe(100);

  // Edit (design 01): every field; the other owner cannot edit or delete it.
  await openMenu(page, id, "edit");
  await expect(dialog.getByRole("heading", { name: "تعديل سلفة" })).toBeVisible();
  await expect(field(dialog, "employeeId")).toHaveValue(salem.id);
  await expect(field(dialog, "phone")).toHaveValue(`55${STAMP}0`);
  await expect(field(dialog, "amount")).toHaveValue("100");
  await expect(field(dialog, "monthly")).toHaveValue("10");
  await expect(field(dialog, "end")).toHaveValue(day(150));
  await expect(dialog.getByText("سيتم تطبيق التعديلات على هذا السجل فقط.")).toBeVisible();
  await snap(page, "advances-edit");
  await field(dialog, "jobTitle").fill("مشرف أول");
  await field(dialog, "amount").fill("1200.5");
  await field(dialog, "monthly").fill("100");
  await field(dialog, "start").fill(day(-30));
  await field(dialog, "end").fill(day(-1));
  await save(dialog);
  await expect(page.locator('[data-notice="updated"]')).toHaveText("تم حفظ تعديلات السلفة.");
  const edited = await one(`SELECT * FROM advances WHERE id = $1`, [id]);
  expect(edited).toMatchObject({ employee_id: salem.id, job_name: "مشرف أول", phone: `96655${STAMP}0` });
  expect(num(edited.advance_amount)).toBe(1200.5);
  expect(num(edited.discount_amount)).toBe(100);
  expect(dateOf(edited.start_date)).toBe(day(-30));
  expect(dateOf(edited.end_date)).toBe(day(-1));
  await expect(row(page, id)).toContainText("1,200.50 SAR");
  await expect(row(page, id).locator('[data-cell="status"]')).toHaveText("انتهى السداد");
  expect(num((await payrollOf(salem.id)).total_advances)).toBe(1200.5);

  const otherToken = await businessToken(OTHER_PHONE);
  const foreignEdit = await api(
    "PUT",
    `business/humanResourcesSection/advance/${id}`,
    { employee_id: salem.id, employee_name: "x", job_name: "x", phone: salem.mobile, advance_amount: 1, discount_amount: 1, date: day(0), start_date: day(0), end_date: day(1) },
    otherToken,
  );
  expect(foreignEdit.status).toBe(400);
  await api("DELETE", `business/humanResourcesSection/advance/${id}`, undefined, otherToken);
  await one(`SELECT id FROM advances WHERE id = $1 AND job_name = 'مشرف أول'`, [id]);

  // Delete (design 02).
  await openMenu(page, id, "delete");
  const confirm = page.locator('[data-dialog="delete"]');
  await expect(confirm.getByRole("heading", { name: "هل أنت متأكد من حذف السلفة؟" })).toBeVisible();
  await expect(confirm.getByText("لا يمكنك استعادة السلفة بعد حذفها!")).toBeVisible();
  await snap(page, "advances-delete");
  await confirm.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toHaveText("تم حذف السلفة.");
  expect(await rows(`SELECT id FROM advances WHERE id = $1`, [id])).toHaveLength(0);
  await expect(tableRows(page)).toHaveCount(1);
  expect(num((await payrollOf(salem.id)).total_advances)).toBe(0);
});

test("phone width and English", async ({ page }) => {
  await login(page, "/ar/business/hr/advances", EN_PHONE);
  const employee = await addEmployee("Sara", "Ali", "Accountant", `9665${STAMP}77`);
  const res = await api("POST", "business/humanResourcesSection/advance", {
    employee_id: employee.id,
    employee_name: employee.name,
    job_name: employee.job,
    phone: employee.mobile,
    advance_amount: 300,
    discount_amount: 30,
    date: day(0),
    start_date: day(0),
    end_date: day(90),
  });
  expect(res.status).toBe(201);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ar/business/hr/advances");
  await expect(tableRows(page)).toHaveCount(1);
  await snap(page, "advances-phone");
  await page.goto("/ar/business/hr/advances?add=1");
  await expect(dialogOf(page, "advances")).toBeVisible();
  await snap(page, "advances-add-phone");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/business/hr/advances");
  await expect(page.getByRole("heading", { level: 1, name: "Advances" })).toBeVisible();
  await expect(page.locator("[data-hr-shown]")).toHaveText("Showing 1 of 1 advances");
  await expect(page.locator("tbody")).toContainText("300.00 SAR");
  await expect(page.locator("tbody")).toContainText("Repaying");
  await snap(page, "advances-english");
  await page.goto("/en/business/hr/bonuses?add=1");
  await expect(dialogOf(page, "bonuses").getByRole("heading", { name: "Add bonus" })).toBeVisible();
  await snap(page, "bonuses-add-english");
});
