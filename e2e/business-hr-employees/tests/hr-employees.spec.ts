import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business HR pages against the real backend and web app, in Arabic:
 * 1. sidebar "الموارد البشرية" group (9 pages in the design's order) + الموظفين: empty list,
 *    the six-step add dialog (step checks, every field), the employee's dashboard login works,
 *    a second employee with the first as manager, edit (overtime and dashboard switched off,
 *    fields emptied), columns, search, delete refused for a manager, cancel, delete;
 *    another owner's employee never shown;
 * 2. pages of the list (12 employees);
 * 3. الإعدادات: overtime and delay ranges (checks, add, remove), files (image + PDF) saved
 *    together, cancel;
 * 4. phone width and English.
 * Every write is checked in the database (and the API where useful).
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
// One account per scenario: the API allows 60 calls a minute per account.
const PHONE = `05${STAMP}11`;
const OTHER_PHONE = `05${STAMP}22`;
const PAGES_PHONE = `05${STAMP}33`;
const SETTINGS_PHONE = `05${STAMP}44`;
const EN_PHONE = `05${STAMP}55`;
const LOGIN_NAME = `salem${STAMP}`;

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

let db: Client;
let token = "";
let ownerId = "";
const seeded = { typeId: "", permissions: {} as Record<string, string> };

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

/** The current page's name in the shell's top bar breadcrumb. */
const topBarPage = (page: Page) => page.locator("header.sticky li[aria-current='page']").first();
const row = (page: Page, id: string) => page.locator(`tbody tr[data-row="${id}"]`);
const tableRows = (page: Page) => page.locator("tbody tr[data-row]");
const dialogOf = (page: Page) => page.locator('[data-dialog="employee-form"]');
const field = (scope: Locator, name: string) => scope.locator(`#employee-${name}`);
const errorOf = (scope: Locator, name: string) => scope.locator(`#employee-${name}-error`);

async function openMenu(page: Page, id: string, action: "edit" | "delete") {
  await page.locator(`[data-dropdown="actions-${id}"] > summary`).click();
  await page.locator(`[data-dropdown="actions-${id}"] [data-action="${action}"]`).click();
}

async function next(dialog: Locator, step: number) {
  await dialog.locator("[data-next]").click();
  await expect(dialog.locator("[data-step-count]")).toHaveText(`الخطوة ${step} من 6`);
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

/** The employee type and the permission tree the admins keep (none in a fresh database). */
async function seedReference() {
  const type =
    (await rows(`SELECT id FROM employee_types WHERE name = 'موظف' LIMIT 1`))[0] ??
    (await one(
      `INSERT INTO employee_types (id, name, updated_at) VALUES (gen_random_uuid(), 'موظف', now()) RETURNING id`,
    ));
  seeded.typeId = String(type.id);
  const main =
    (await rows(`SELECT id FROM main_departments WHERE name_main_department = 'الموارد البشرية' LIMIT 1`))[0] ??
    (await one(
      `INSERT INTO main_departments (id, name_main_department, updated_at) VALUES (gen_random_uuid(), 'الموارد البشرية', now()) RETURNING id`,
    ));
  const sub =
    (await rows(`SELECT id FROM sub_departments WHERE main_department_id = $1 AND name_sub_department = 'الموظفين' LIMIT 1`, [main.id]))[0] ??
    (await one(
      `INSERT INTO sub_departments (id, name_sub_department, main_department_id, updated_at) VALUES (gen_random_uuid(), 'الموظفين', $1, now()) RETURNING id`,
      [main.id],
    ));
  for (const name of ["add_employee", "edit_employee", "delete_employee"]) {
    await db.query(
      `INSERT INTO permissions (id, name, guard_name, sub_department_id, updated_at)
       VALUES (gen_random_uuid(), $1, 'api_employees', $2, now()) ON CONFLICT (name, guard_name) DO NOTHING`,
      [name, sub.id],
    );
    seeded.permissions[name] = String(
      (await one(`SELECT id FROM permissions WHERE name = $1 AND guard_name = 'api_employees'`, [name])).id,
    );
  }
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
  await db.connect();
  await seedReference();
});

test.afterAll(async () => {
  await db?.end();
});

test("employees: sidebar group, six-step add, login, manager, edit, columns, search and delete", async ({ page }) => {
  await login(page, "/ar/business/hr/employees");

  // Sidebar: the "الموارد البشرية" group is open, its 9 pages in the design's order.
  const nav = page.getByRole("navigation", { name: "قائمة مساحة المالك" });
  const group = nav.locator('[data-nav-group="hr"]');
  await expect(group).toHaveAttribute("open", "");
  await expect(group.locator("summary")).toContainText("الموارد البشرية");
  await expect(group.locator("ul a")).toHaveText([
    "الموظفين",
    "المكافآت",
    "الخصومات",
    "الحضور",
    "السلف",
    "التأمينات الاجتماعية",
    "المستحقات",
    "الرواتب",
    "الإعدادات",
  ]);
  const hrefs = await group.locator("ul a").evaluateAll((links) =>
    links.map((a) => new URL((a as HTMLAnchorElement).href).pathname),
  );
  expect(hrefs).toEqual(
    ["employees", "bonuses", "deductions", "attendance", "advances", "insurance", "entitlements", "salaries", "settings"].map(
      (s) => `/ar/business/hr/${s}`,
    ),
  );
  await expect(group.getByRole("link", { name: "الموظفين" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1, name: "الموظفين" })).toBeVisible();
  // The top bar names the page (not "نظرة عامة").
  await expect(topBarPage(page)).toHaveText("الموظفين");
  await expect(page.getByText("لا يوجد موظفون بعد")).toBeVisible();
  await snap(page, "employees-empty");

  // An HR page built on another branch, opened by its URL: when it is there, the top bar
  // names it; on this branch it is a 404 (the nav item and the title mapping exist).
  for (const [route, title] of [["attendance", "الحضور"], ["salaries", "الرواتب"]]) {
    const res = await page.goto(`/ar/business/hr/${route}`);
    if (res?.status() === 404) continue;
    await expect(topBarPage(page)).toHaveText(title);
    await expect(page.locator('[data-nav-group="hr"]')).toHaveAttribute("open", "");
  }
  await page.goto("/ar/business/hr/employees");

  // Another owner's employee (never listed here).
  const otherToken = await businessToken(OTHER_PHONE);
  const other = await api(
    "POST",
    "business/humanResourcesSection/employee/add",
    { first_name: "موظف", last_name: `مالك آخر ${STAMP}`, employee_type_id: seeded.typeId },
    otherToken,
  );
  expect(other.status).toBe(201);

  /* ----- add (designs 01, 04-08) ----- */
  await page.locator('[data-add="employee"]').click();
  const dialog = dialogOf(page);
  await expect(dialog.getByRole("heading", { name: "أضف موظف" })).toBeVisible();
  await expect(dialog.getByText("إعداد الملف الوظيفي")).toBeVisible();
  await expect(dialog.locator("[data-step-count]")).toHaveText("الخطوة 1 من 6");
  await expect(field(dialog, "firstName")).toBeFocused();
  await expect(field(dialog, "gender")).toHaveValue("male");
  await expect(field(dialog, "employeeTypeId")).toHaveValue(seeded.typeId);
  await snap(page, "add-step1-empty");
  // Step 1 needs a first name.
  await dialog.locator("[data-next]").click();
  await expect(dialog.locator("[data-step-count]")).toHaveText("الخطوة 1 من 6");
  await expect(errorOf(dialog, "firstName")).toHaveText("هذا الحقل مطلوب.");
  await snap(page, "add-step1-required");
  await field(dialog, "firstName").fill("سالم");
  await expect(errorOf(dialog, "firstName")).toHaveCount(0);
  await field(dialog, "lastName").fill(`السالم ${STAMP}`);
  await field(dialog, "birthDate").fill("1999-02-25");
  await field(dialog, "gender").selectOption("male");
  await field(dialog, "jobTitle").fill("مساعد مشرف عقاري");
  await field(dialog, "ide").fill("535474");
  await expect(field(dialog, "managerId")).toHaveValue("");
  await snap(page, "add-step1-filled");
  await next(dialog, 2);

  // Step 2: contact.
  await expect(dialog.getByRole("heading", { name: "معلومات الاتصال" })).toBeVisible();
  await expect(field(dialog, "callingCode")).toHaveValue("966");
  await field(dialog, "mobile").fill("05x");
  await dialog.locator("[data-next]").click();
  await expect(errorOf(dialog, "mobile")).toHaveText("أدخل رقم جوال صحيحًا.");
  await field(dialog, "mobile").fill("0550611111");
  await field(dialog, "bankName").fill("مصرف الراجحي");
  await field(dialog, "nationality").fill("سعودي");
  await field(dialog, "accountNumber").fill("SA0380000000608010167519");
  await snap(page, "add-step2-contact");
  await next(dialog, 3);

  // Step 3: salary (percents up to 100).
  await field(dialog, "salary").fill("5000");
  await field(dialog, "housingAllowance").fill("1000");
  await field(dialog, "transportationAllowance").fill("300");
  await field(dialog, "ratio").fill("120");
  await field(dialog, "profitCommission").fill("2.5");
  await dialog.locator("[data-next]").click();
  await expect(errorOf(dialog, "ratio")).toHaveText("النسبة بين 0 و 100.");
  await field(dialog, "ratio").fill("5");
  await snap(page, "add-step3-salary");
  await next(dialog, 4);

  // Step 4: working hours, days off, overtime (both times needed once it is on).
  await field(dialog, "shiftStart").fill("09:00");
  await field(dialog, "shiftEnd").fill("17:00");
  await dialog.locator('[data-day="friday"]').click();
  await dialog.locator('[data-day="saturday"]').click();
  await expect(dialog.locator('[data-day="friday"]')).toHaveAttribute("aria-pressed", "true");
  await expect(field(dialog, "overtimeStart")).toHaveCount(0);
  await field(dialog, "overtime").click();
  await expect(field(dialog, "overtime")).toHaveAttribute("aria-checked", "true");
  await dialog.locator("[data-next]").click();
  await expect(errorOf(dialog, "overtimeStart")).toHaveText("هذا الحقل مطلوب.");
  await field(dialog, "overtimeStart").fill("17:00");
  await field(dialog, "overtimeEnd").fill("20:00");
  await snap(page, "add-step4-hours");
  await next(dialog, 5);

  // Step 5: social insurance.
  await field(dialog, "socialWelfare").fill("9.75");
  await field(dialog, "calculationMethod").fill("من الراتب الأساسي");
  await snap(page, "add-step5-insurance");
  // Back and forth keeps the values.
  await dialog.locator("[data-prev]").click();
  await expect(field(dialog, "overtimeEnd")).toHaveValue("20:00");
  await next(dialog, 5);
  await next(dialog, 6);

  // Step 6: dashboard login and permissions.
  await expect(field(dialog, "loginName")).toHaveCount(0);
  await field(dialog, "dashboard").click();
  await field(dialog, "loginName").fill(LOGIN_NAME);
  await field(dialog, "password").fill("short");
  await expect(dialog.locator("[data-permissions]")).toContainText("الموارد البشرية");
  await expect(dialog.locator("[data-permissions]")).toContainText("الموظفين");
  await dialog.getByRole("checkbox", { name: "الموارد البشرية" }).check();
  for (const name of ["add_employee", "edit_employee", "delete_employee"]) {
    await expect(dialog.locator(`[data-permission="${name}"] input`)).toBeChecked();
  }
  await dialog.locator('[data-permission="delete_employee"] input').uncheck();
  await expect(dialog.locator('[data-permission="add_employee"]')).toContainText("اضافة");
  await expect(dialog.locator('[data-permission="edit_employee"]')).toContainText("تعديل");
  await dialog.locator("[data-save]").click();
  await expect(errorOf(dialog, "password")).toHaveText("كلمة المرور 8 أحرف على الأقل.");
  await field(dialog, "password").fill("secret-pass-1");
  await snap(page, "add-step6-dashboard");
  await dialog.locator("[data-save]").click();
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة الموظف.");
  await expect(dialog).toHaveCount(0);

  const first = await one(`SELECT * FROM employees WHERE user_id = $1`, [ownerId]);
  expect(first).toMatchObject({
    first_name: "سالم",
    last_name: `السالم ${STAMP}`,
    gender: "male",
    employee_type_id: seeded.typeId,
    job_title: "مساعد مشرف عقاري",
    ide: "535474",
    manager_id: null,
    mobile_number: "966550611111",
    bank_name: "مصرف الراجحي",
    nationality: "سعودي",
    account_number: "SA0380000000608010167519",
    shift_start: "09:00:00",
    shift_end: "17:00:00",
    overtime_start: "17:00:00",
    overtime_end: "20:00:00",
    social_welfare: "9.75",
    calculation_method: "من الراتب الأساسي",
    employee_name: LOGIN_NAME,
  });
  expect(dateOf(first.birth_date)).toBe("1999-02-25");
  expect([...(first.holidays as string[])].sort()).toEqual(["friday", "saturday"]);
  expect(num(first.salary)).toBe(5000);
  expect(num(first.housing_allowance)).toBe(1000);
  expect(num(first.transportation_allowance)).toBe(300);
  expect(num(first.ratio)).toBe(5);
  expect(num(first.profit_commission)).toBe(2.5);
  expect(String(first.password)).toMatch(/^\$2[aby]\$/);
  const firstId = String(first.id);
  const granted = await rows(`SELECT permission_id FROM employee_permissions WHERE employee_id = $1`, [firstId]);
  expect(granted.map((g) => g.permission_id).sort()).toEqual(
    [seeded.permissions.add_employee, seeded.permissions.edit_employee].sort(),
  );
  // The employee can sign in with the dashboard login.
  const signIn = await api("POST", "employees/login", { employee_name: LOGIN_NAME, password: "secret-pass-1" }, "");
  expect(signIn.status).toBe(200);

  const firstRow = row(page, firstId);
  await expect(firstRow).toContainText(`#${String(first.unique_id)}`);
  await expect(firstRow).toContainText(`سالم السالم ${STAMP}`);
  await expect(firstRow).toContainText("مساعد مشرف عقاري");
  await expect(firstRow).toContainText("966550611111");
  await expect(firstRow).toContainText("ذكر");
  await expect(firstRow).toContainText("25/02/1999");
  await expect(page.locator("tbody")).not.toContainText(`مالك آخر ${STAMP}`);
  await snap(page, "employees-one");

  /* ----- a second employee managed by the first ----- */
  await page.locator('[data-add="employee"]').click();
  await field(dialog, "firstName").fill("سعيد");
  await field(dialog, "lastName").fill("احمد");
  await field(dialog, "gender").selectOption("female");
  await field(dialog, "managerId").selectOption(firstId);
  for (let step = 2; step <= 6; step += 1) await next(dialog, step);
  await dialog.locator("[data-save]").click();
  await expect(page.locator('[data-notice="created"]')).toBeVisible();
  const second = await one(`SELECT * FROM employees WHERE user_id = $1 AND first_name = 'سعيد'`, [ownerId]);
  expect(second).toMatchObject({ manager_id: firstId, gender: "female", employee_name: null, password: null });
  const secondId = String(second.id);
  await expect(row(page, secondId)).toContainText("أنثى");
  await expect(page.locator("[data-employees-total]")).toHaveText("موظفان");

  /* ----- edit (design 02): switch the overtime and the dashboard off, empty a field ----- */
  await openMenu(page, firstId, "edit");
  await expect(dialog.getByRole("heading", { name: "تعديل موظف" })).toBeVisible();
  await expect(dialog.getByText("تعديل الملف الوظيفي")).toBeVisible();
  await expect(field(dialog, "firstName")).toHaveValue("سالم");
  await expect(field(dialog, "birthDate")).toHaveValue("1999-02-25");
  await expect(field(dialog, "ide")).toHaveValue("535474");
  // The employee is not offered as its own manager.
  await expect(field(dialog, "managerId").locator(`option[value="${firstId}"]`)).toHaveCount(0);
  await snap(page, "edit-step1");
  await field(dialog, "jobTitle").fill("محاسب");
  await next(dialog, 2);
  await expect(field(dialog, "mobile")).toHaveValue("550611111");
  await field(dialog, "nationality").fill("");
  await next(dialog, 3);
  await expect(field(dialog, "salary")).toHaveValue("5000");
  await field(dialog, "salary").fill("5500");
  await next(dialog, 4);
  await expect(field(dialog, "overtime")).toHaveAttribute("aria-checked", "true");
  await expect(field(dialog, "overtimeStart")).toHaveValue("17:00");
  await field(dialog, "overtime").click();
  await dialog.locator('[data-day="saturday"]').click();
  await snap(page, "edit-step4-overtime-off");
  await next(dialog, 5);
  await expect(field(dialog, "socialWelfare")).toHaveValue("9.75");
  await next(dialog, 6);
  await expect(field(dialog, "dashboard")).toHaveAttribute("aria-checked", "true");
  await expect(field(dialog, "loginName")).toHaveValue(LOGIN_NAME);
  await expect(field(dialog, "password")).toHaveValue("");
  await expect(dialog.locator('[data-permission="add_employee"] input')).toBeChecked();
  await expect(dialog.locator('[data-permission="delete_employee"] input')).not.toBeChecked();
  await snap(page, "edit-step6");
  await field(dialog, "dashboard").click();
  await dialog.locator("[data-save]").click();
  await expect(page.locator('[data-notice="updated"]')).toHaveText("تم حفظ تعديلات الموظف.");

  const edited = await one(`SELECT * FROM employees WHERE id = $1`, [firstId]);
  expect(edited).toMatchObject({
    job_title: "محاسب",
    nationality: null,
    overtime_start: null,
    overtime_end: null,
    employee_name: null,
    password: null,
    holidays: ["friday"],
    shift_start: "09:00:00",
  });
  expect(num(edited.salary)).toBe(5500);
  expect((await rows(`SELECT 1 FROM employee_permissions WHERE employee_id = $1`, [firstId])).length).toBe(0);
  const noLogin = await api("POST", "employees/login", { employee_name: LOGIN_NAME, password: "secret-pass-1" }, "");
  expect(noLogin.status).toBe(401);
  await expect(firstRow).toContainText("محاسب");

  /* ----- columns and search ----- */
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator('[data-dropdown="columns"] [data-column="gender"]').click();
  await page.waitForURL((url) => url.searchParams.get("hide") === "gender");
  await expect(page.locator("th[data-col]")).toHaveCount(5);
  await expect(page.locator('th[data-col="gender"]')).toHaveCount(0);
  await snap(page, "employees-columns");
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator('[data-dropdown="columns"] [data-column="gender"]').click();
  await expect(page.locator("th[data-col]")).toHaveCount(6);

  await page.locator("#employees-search").fill("سعيد");
  await page.locator("#employees-search").press("Enter");
  await page.waitForURL((url) => url.searchParams.get("search") === "سعيد");
  await expect(tableRows(page)).toHaveCount(1);
  await expect(row(page, secondId)).toBeVisible();
  await snap(page, "employees-search");
  await page.locator("#employees-search").fill("لا أحد");
  await page.locator("#employees-search").press("Enter");
  await expect(page.getByText("لا يوجد موظف بهذا الاسم")).toBeVisible();
  await page.getByRole("link", { name: "مسح البحث" }).click();
  await expect(tableRows(page)).toHaveCount(2);

  /* ----- delete (design 03) ----- */
  await openMenu(page, firstId, "delete");
  const confirm = page.locator('[data-dialog="delete"]');
  await expect(confirm.getByRole("heading", { name: "هل أنت متأكد من حذف الموظف؟" })).toBeVisible();
  await expect(confirm).toContainText("لا يمكنك استعادة هذا الموظف بعد حذفه!");
  await snap(page, "delete-dialog");
  await confirm.locator("#employee-delete-cancel").click();
  await expect(confirm).toHaveCount(0);
  await expect(row(page, firstId)).toBeVisible();
  // The first employee manages the second: the backend refuses, the page says why.
  await openMenu(page, firstId, "delete");
  await confirm.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="delete_manager"]')).toBeVisible();
  await snap(page, "delete-manager-refused");
  expect((await rows(`SELECT 1 FROM employees WHERE id = $1`, [firstId])).length).toBe(1);
  await openMenu(page, secondId, "delete");
  await confirm.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toHaveText("تم حذف الموظف.");
  await openMenu(page, firstId, "delete");
  await confirm.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toBeVisible();
  expect((await rows(`SELECT 1 FROM employees WHERE user_id = $1`, [ownerId])).length).toBe(0);
  await expect(page.getByText("لا يوجد موظفون بعد")).toBeVisible();
  // The other owner's employee is untouched.
  expect((await rows(`SELECT 1 FROM employees WHERE last_name = $1`, [`مالك آخر ${STAMP}`])).length).toBe(1);
  await snap(page, "employees-deleted");
});

test("employees: pages of the list", async ({ page }) => {
  await login(page, "/ar/business/hr/employees", PAGES_PHONE);
  for (let i = 1; i <= 12; i += 1) {
    const res = await api("POST", "business/humanResourcesSection/employee/add", {
      first_name: `موظف ${String(i).padStart(2, "0")}`,
      last_name: STAMP,
      job_title: "مشرف",
      gender: i % 2 ? "male" : "female",
      employee_type_id: seeded.typeId,
    });
    expect(res.status).toBe(201);
  }
  await page.goto("/ar/business/hr/employees");
  await expect(page.locator("[data-employees-total]")).toHaveText("12 موظفًا");
  await expect(tableRows(page)).toHaveCount(10);
  await expect(page.locator("[data-employees-shown]")).toHaveText("عرض 10 من أصل 12 موظفين");
  await snap(page, "employees-page1");
  await page.getByRole("link", { name: "الصفحة 2" }).click();
  await expect(tableRows(page)).toHaveCount(2);
  // Newest first: the first two are on page 2.
  await expect(page.locator("tbody")).toContainText("موظف 01");
  await snap(page, "employees-page2");
});

test("settings: overtime and delay ranges, files, cancel", async ({ page }) => {
  await login(page, "/ar/business/hr/settings", SETTINGS_PHONE);
  const group = page.locator('[data-nav-group="hr"]');
  await expect(group.getByRole("link", { name: "الإعدادات" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1, name: "الإعدادات" })).toBeVisible();
  await expect(topBarPage(page)).toHaveText("الإعدادات");
  const extra = page.locator('[data-rules="extra"]');
  const delay = page.locator('[data-rules="delay"]');
  await expect(extra.locator("[data-empty]")).toHaveText("لا توجد نطاقات مضافة");
  await expect(delay.locator("[data-count]")).toHaveText("0 نطاق");
  await snap(page, "settings-empty");

  // Three overtime ranges; one wrong, one removed.
  for (let i = 0; i < 3; i += 1) await extra.locator('[data-add-rule="extra"]').click();
  await expect(extra.locator("[data-count]")).toHaveText("3 نطاق");
  const fill = async (kind: string, i: number, from: string, to: string, percent: string) => {
    await page.locator(`#hr-${kind}-${i}-from`).fill(from);
    await page.locator(`#hr-${kind}-${i}-to`).fill(to);
    await page.locator(`#hr-${kind}-${i}-percent`).fill(percent);
  };
  await fill("extra", 0, "0", "60", "10");
  await fill("extra", 1, "60", "30", "150");
  await fill("extra", 2, "120", "180", "25");
  await page.locator("[data-save]").click();
  await expect(page.locator('[data-form-error="invalid"]')).toBeVisible();
  await expect(page.locator('[data-field-error="hr-extra-1-to"]')).toHaveText("أكبر من «من الدقيقة».");
  await expect(page.locator('[data-field-error="hr-extra-1-percent"]')).toHaveText("بين 0 و 100.");
  await snap(page, "settings-invalid");
  await fill("extra", 1, "60", "120", "15");
  await extra.locator('[data-remove-rule="2"]').click();
  await expect(extra.locator("[data-count]")).toHaveText("2 نطاق");
  await delay.locator('[data-add-rule="delay"]').click();
  await fill("delay", 0, "5", "30", "50");

  // Two files: an image and a PDF; a text file is refused.
  await page.locator("#hr-files-input").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(page.locator('[data-form-error="file_type"]')).toBeVisible();
  await page.locator("#hr-files-input").setInputFiles([
    { name: "stamp.png", mimeType: "image/png", buffer: PNG },
    { name: "policy.pdf", mimeType: "application/pdf", buffer: PDF },
  ]);
  await expect(page.locator('[data-file][data-pending="true"]')).toHaveCount(2);
  await expect(page.locator("[data-files] [data-count]")).toHaveText("2 ملف");
  await snap(page, "settings-filled");
  await page.locator("[data-save]").click();
  await expect(page.locator('[data-notice="saved"]')).toHaveText("تم حفظ الإعدادات.");
  await expect(page.locator('[data-file][data-pending="true"]')).toHaveCount(0);

  const latest = await one(
    `SELECT data FROM settings_hr WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [ownerId],
  );
  expect(latest.data).toEqual([
    { type: "extra", from_minute: 0, to_minute: 60, salary_percentage: 10 },
    { type: "extra", from_minute: 60, to_minute: 120, salary_percentage: 15 },
    { type: "delay", from_minute: 5, to_minute: 30, salary_percentage: 50 },
  ]);
  const files = await rows(`SELECT id, name, mime_type, path FROM hr_settings_files WHERE user_id = $1 ORDER BY name`, [ownerId]);
  expect(files.map((f) => [f.name, f.mime_type])).toEqual([
    ["policy.pdf", "application/pdf"],
    ["stamp.png", "image/png"],
  ]);
  // The saved image is shown from the storage (through the web app's media route).
  const thumb = page.locator(`[data-file="${String(files[1]?.id)}"] img`);
  await expect(thumb).toBeVisible();
  await expect.poll(() => thumb.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('[data-rules="extra"] [data-count]')).toHaveText("2 نطاق");
  await expect(page.locator("#hr-extra-1-to")).toHaveValue("120");
  await snap(page, "settings-saved");

  // Payroll reads these rules (latest settings row).
  const shown = await api("GET", "business/humanResourcesSection/settings");
  expect((shown.body?.data as { data: unknown[] }).data).toHaveLength(3);

  // Cancel draws the saved settings again.
  await page.locator('[data-rules="delay"] [data-remove-rule="0"]').click();
  await expect(page.locator('[data-empty="delay"]')).toBeVisible();
  await page.locator("[data-cancel]").click();
  await expect(page.locator("#hr-delay-0-from")).toHaveValue("5");

  // Remove a range and the PDF, then save.
  await page.locator('[data-rules="delay"] [data-remove-rule="0"]').click();
  await page.locator(`[data-file="${String(files[0]?.id)}"] [data-remove-file]`).click();
  await page.locator("[data-save]").click();
  await expect(page.locator('[data-notice="saved"]')).toBeVisible();
  const after = await one(
    `SELECT data FROM settings_hr WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [ownerId],
  );
  expect((after.data as Json[]).map((r) => r.type)).toEqual(["extra", "extra"]);
  const left = await rows(`SELECT name FROM hr_settings_files WHERE user_id = $1`, [ownerId]);
  expect(left.map((f) => f.name)).toEqual(["stamp.png"]);
  await expect(page.locator('[data-empty="delay"]')).toBeVisible();
  await expect(page.locator("[data-files] [data-count]")).toHaveText("1 ملف");
  await snap(page, "settings-after-remove");
});

test("phone width and English", async ({ page }) => {
  await login(page, "/ar/business/hr/employees", EN_PHONE);
  const res = await api("POST", "business/humanResourcesSection/employee/add", {
    first_name: "Sara",
    last_name: "Ali",
    job_title: "Accountant",
    gender: "female",
    mobile_number: "966551234567",
    employee_type_id: seeded.typeId,
  });
  expect(res.status).toBe(201);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ar/business/hr/employees");
  await expect(page.locator("tbody")).toContainText("Sara Ali");
  await snap(page, "phone-employees");
  await page.locator('[data-add="employee"]').click();
  await expect(dialogOf(page)).toBeVisible();
  await snap(page, "phone-add-dialog");
  await page.goto("/ar/business/hr/settings");
  await snap(page, "phone-settings");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/business/hr/employees");
  await expect(page.getByRole("heading", { level: 1, name: "Employees" })).toBeVisible();
  await expect(page.locator("tbody")).toContainText("Female");
  await expect(page.locator('[data-nav-group="hr"] summary')).toContainText("Human resources");
  await snap(page, "en-employees");
  await page.locator('[data-add="employee"]').click();
  await expect(dialogOf(page).getByRole("heading", { name: "Add employee" })).toBeVisible();
  await snap(page, "en-add-dialog");
  await page.goto("/en/business/hr/settings");
  await expect(page.getByText("Overtime hours")).toBeVisible();
  await snap(page, "en-settings");
});
