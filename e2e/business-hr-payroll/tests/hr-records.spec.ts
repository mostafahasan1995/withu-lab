import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business HR record pages against the real backend and web app, in Arabic:
 * 1. الحضور: empty list, "add attendance" dialog (field errors that go once fixed, the exit
 *    after the entry, the employee's nationality and IBAN from the employee file, the place
 *    search and a click on the exit map), the saved day in the database, search by name and by
 *    day, columns, pages; another owner's days never shown;
 * 2. الرواتب: the month's payroll computed by the backend (delays and overtime from the HR
 *    rules, rewards, deductions, advances, custody, net) shown cell by cell, year / month
 *    selects, name search, columns, pages, ⋮ print / Excel / copy;
 * 3. المستحقات: add dialog (checks, translated reasons), the saved row, search by name and by
 *    reason, columns, ⋮ copy / Excel;
 * 4. التأمينات الاجتماعية: add plan (accounts from the owner's chart), edit, delete (cancel,
 *    confirm), search, columns, ⋮ Excel; another owner's plan never shown and its account
 *    refused;
 * 5. phone width and English.
 * Every write is checked in the database (and the business API where useful).
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
// One account per scenario: the API allows 60 calls a minute per account.
const ATTENDANCE_PHONE = `05${STAMP}11`;
const SALARIES_PHONE = `05${STAMP}22`;
const BENEFITS_PHONE = `05${STAMP}33`;
const PLANS_PHONE = `05${STAMP}44`;
const OTHER_PHONE = `05${STAMP}55`;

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
  const json = (await res.json().catch(() => null)) as { data?: unknown; message?: unknown } | null;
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

/** This month in app time (Asia/Riyadh, UTC+3). */
const riyadh = () => new Date(Date.now() + 3 * 3_600_000);
const YEAR = riyadh().getUTCFullYear();
const MONTH = riyadh().getUTCMonth() + 1;
const MM = String(MONTH).padStart(2, "0");
const dayOfMonth = (d: number) => `${YEAR}-${MM}-${String(d).padStart(2, "0")}`;
const PREV = MONTH === 1 ? { year: YEAR - 1, month: 12 } : { year: YEAR, month: MONTH - 1 };
/** A `date` column read by pg (local midnight) -> `YYYY-MM-DD`. */
const dateOf = (v: unknown) => {
  const d = v as Date;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const money = (n: number) =>
  `${new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)} ر.س`;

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
const cell = (scope: Locator, column: string) => scope.locator(`[data-cell="${column}"]`);
const dialogOf = (page: Page, kind: string) => page.locator(`[data-dialog="${kind}-form"]`);
const field = (scope: Locator, name: string) => scope.locator(`#hr-${name}`);
const errorOf = (scope: Locator, name: string) => scope.locator(`#hr-${name}-error`);

async function toggleColumn(page: Page, column: string) {
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator(`[data-dropdown="columns"] [data-column="${column}"]`).click();
}

async function search(page: Page, kind: string, text: string) {
  await page.locator(`#${kind}-search`).fill(text);
  await page.locator(`#${kind}-search`).press("Enter");
  await page.waitForURL((url) => (url.searchParams.get("search") ?? "") === text.trim());
}

async function exportMenu(page: Page, item: "print" | "excel" | "copy") {
  await page.locator('[data-dropdown="export"] > summary').click();
  await page.locator(`[data-dropdown="export"] [data-export="${item}"]`).click();
}

async function copied(page: Page): Promise<string> {
  await exportMenu(page, "copy");
  await expect(page.getByRole("status").filter({ hasText: "تم النسخ" })).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

async function excel(page: Page): Promise<{ name: string; text: string }> {
  const waiting = page.waitForEvent("download");
  await exportMenu(page, "excel");
  const download = await waiting;
  const file = await download.path();
  return { name: download.suggestedFilename(), text: readFileSync(file, "utf8") };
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

type Employee = { id: string; name: string };

/** An employee through the business API (the employees page's own route). */
async function addEmployee(
  first: string,
  last: string,
  extra: Json = {},
  bearer = token,
): Promise<Employee> {
  const res = await api(
    "POST",
    "business/humanResourcesSection/employee/add",
    {
      employee_name: `e2e-${STAMP}-${first}-${Math.random().toString(36).slice(2, 7)}`,
      first_name: first,
      last_name: last,
      employee_type_id: employeeTypeId,
      ...extra,
    },
    bearer,
  );
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { id: String((res.body?.data as Json).id), name: `${first} ${last}` };
}

async function addAttendance(
  employeeId: string,
  date: string,
  entry: string,
  exit: string,
  bearer = token,
) {
  const res = await api(
    "POST",
    "business/humanResourcesSection/employeeAttendance",
    {
      employee_id: employeeId,
      date,
      entry_time: entry,
      exit_time: exit,
      latitude_entry: "24.7136",
      longitude_entry: "46.6753",
      latitude_exit: "24.7136",
      longitude_exit: "46.6753",
    },
    bearer,
  );
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return String((res.body?.data as Json).id);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
  await db.connect();
  // Reference data the backend seed does not create: an employee type (admin data) and two
  // cities with their centre for the map search.
  employeeTypeId = String(
    (
      await one(
        `INSERT INTO employee_types (id, name, updated_at) VALUES (gen_random_uuid(), $1, now()) RETURNING id`,
        [`موظف ${STAMP}`],
      )
    ).id,
  );
  for (const [name, lat, lng] of [
    ["الرياض", "24.7136", "46.6753"],
    ["جدة", "21.5433", "39.1728"],
  ]) {
    await db.query(
      `INSERT INTO cities (id, name, center_latitude, center_longitude, updated_at)
       SELECT gen_random_uuid(), $1::text, $2::text, $3::text, now()
       WHERE NOT EXISTS (SELECT 1 FROM cities WHERE name = $1::text AND center_latitude IS NOT NULL)`,
      [name, lat, lng],
    );
  }
  // The city list comes from the translation cache when it has one: read the table instead.
  await db.query(`DELETE FROM temp_data WHERE key IN ('Cities.ar', 'Cities.en')`);
});

test.afterAll(async () => {
  await db?.end();
});

/* ---------- 1. attendance ---------- */

test("attendance: add dialog with checks and maps, list, search, columns, pages", async ({
  page,
}) => {
  // Another owner's employee and day: never listed.
  const otherToken = await businessToken(OTHER_PHONE);
  const stranger = await addEmployee("غريب", "آخر", {}, otherToken);
  await addAttendance(stranger.id, dayOfMonth(2), "09:00", "17:00", otherToken);

  await login(page, "/ar/business/hr/attendance", ATTENDANCE_PHONE);
  const huda = await addEmployee("هدى", "صالح", {
    nationality: "سعودية",
    account_number: "SA0380000000608010167519",
    job_title: "مساعد مشرف عقاري",
  });
  const khalid = await addEmployee("خالد", "العتيبي", { job_title: "محاسب" });

  await page.goto("/ar/business/hr/attendance");
  await expect(page.getByRole("heading", { level: 1, name: "الحضور" })).toBeVisible();
  await expect(page.locator('[data-state="empty"]')).toContainText("لا يوجد حضور بعد");
  await expect(page.locator('[data-dropdown="export"]')).toHaveCount(0);
  await snap(page, "attendance-empty");

  await page.locator('[data-add="attendance"]').first().click();
  const dialog = dialogOf(page, "attendance");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("إضافة حضور موظف");
  for (const text of [
    "معلومات الموظف",
    "معلومات الدخول",
    "معلومات الخروج",
    "موقع الدخول",
    "موقع الخروج",
    "رقم الايبان",
  ]) {
    await expect(dialog).toContainText(text);
  }
  // The pins start on Riyadh (design 00) and the maps load.
  await expect(dialog.locator('[data-place-coords="entry"]')).toHaveText("24.713600, 46.675300");
  await expect(dialog.locator('[data-place-city="entry"]')).toContainText("الرياض");
  await expect(dialog.locator('[data-map="exit"] canvas')).toBeVisible();
  await snap(page, "attendance-add-dialog");

  // Empty save: the required fields.
  await dialog.locator("[data-save-hr]").click();
  for (const name of ["employeeId", "date", "entry", "exit"]) {
    await expect(errorOf(dialog, name)).toHaveText("هذا الحقل مطلوب.");
  }
  await snap(page, "attendance-add-errors");

  // The employee's nationality and IBAN come from the employee file.
  await field(dialog, "employeeId").selectOption(huda.id);
  await expect(errorOf(dialog, "employeeId")).toHaveCount(0);
  await expect(field(dialog, "nationality")).toHaveValue("سعودية");
  await expect(field(dialog, "iban")).toHaveValue("SA0380000000608010167519");
  await field(dialog, "date").fill(dayOfMonth(2));
  await field(dialog, "entry").fill("09:20");
  await field(dialog, "exit").fill("08:00");
  await dialog.locator("[data-save-hr]").click();
  await expect(errorOf(dialog, "exit")).toHaveText("يجب أن يكون وقت الخروج بعد وقت الدخول.");
  await field(dialog, "exit").fill("18:00");
  await expect(errorOf(dialog, "exit")).toHaveCount(0);

  // Entry place: search a city; exit place: a click on the map.
  await dialog.locator('[data-place-search="entry"]').fill("غير موجود");
  await dialog.locator('[data-place-go="entry"]').click();
  await expect(
    dialog.getByRole("alert").filter({ hasText: "لم يتم العثور على المكان" }),
  ).toBeVisible();
  await dialog.locator('[data-place-search="entry"]').fill("جدة");
  await dialog.locator('[data-place-go="entry"]').click();
  await expect(dialog.locator('[data-place-coords="entry"]')).toHaveText("21.543300, 39.172800");
  await expect(dialog.locator('[data-place-city="entry"]')).toContainText("جدة");
  const exitCanvas = dialog.locator('[data-map="exit"] canvas');
  await exitCanvas.scrollIntoViewIfNeeded();
  await exitCanvas.click({ position: { x: 120, y: 60 } });
  await expect(dialog.locator('[data-place-coords="exit"]')).not.toHaveText("24.713600, 46.675300");
  const exitCoords = (await dialog.locator('[data-place-coords="exit"]').innerText()).split(", ");
  await snap(page, "attendance-add-filled");

  await dialog.locator("[data-save-hr]").click();
  await page.waitForURL((url) => url.searchParams.get("notice") === "created");
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة الحضور.");
  const saved = await one(
    `SELECT id, date, entry_time::text AS entry, exit_time::text AS exit, duration::text AS duration,
            latitude_entry, longitude_entry, latitude_exit, longitude_exit
     FROM employee_attendances WHERE user_id = $1 AND employee_id = $2`,
    [ownerId, huda.id],
  );
  expect(dateOf(saved.date)).toBe(dayOfMonth(2));
  expect(saved).toMatchObject({
    entry: "09:20:00",
    exit: "18:00:00",
    duration: "08:40:00",
    latitude_entry: "21.543300",
    longitude_entry: "39.172800",
    latitude_exit: exitCoords[0],
    longitude_exit: exitCoords[1],
  });
  const savedRow = row(page, String(saved.id));
  await expect(cell(savedRow, "employee")).toHaveText("هدى صالح");
  await expect(cell(savedRow, "jobTitle")).toHaveText("مساعد مشرف عقاري");
  await expect(cell(savedRow, "date")).toHaveText(dayOfMonth(2));
  await expect(cell(savedRow, "entry")).toHaveText("09:20:00");
  await expect(cell(savedRow, "exit")).toHaveText("18:00:00");
  await expect(cell(savedRow, "duration")).toHaveText("08:40:00");
  await expect(page.locator("[data-hr-total]")).toHaveText("1 حضور");
  await snap(page, "attendance-saved");

  // More days: one of Huda's and eleven of Khalid's (two pages of ten).
  await addAttendance(huda.id, dayOfMonth(3), "09:00", "17:30");
  for (let d = 4; d <= 14; d++) await addAttendance(khalid.id, dayOfMonth(d), "08:00", "16:00");
  await page.goto("/ar/business/hr/attendance");
  await expect(tableRows(page)).toHaveCount(10);
  await expect(page.locator("[data-hr-shown]")).toHaveText("عرض 10 من أصل 13 حضور");
  await page.getByRole("link", { name: "الصفحة 2" }).click();
  await page.waitForURL((url) => url.searchParams.get("page") === "2");
  await expect(tableRows(page)).toHaveCount(3);
  await snap(page, "attendance-page-2");

  await search(page, "attendance", "هدى");
  await expect(tableRows(page)).toHaveCount(2);
  await expect(page.locator("tbody")).not.toContainText("خالد");
  await search(page, "attendance", dayOfMonth(5));
  await expect(tableRows(page)).toHaveCount(1);
  await expect(cell(tableRows(page).first(), "employee")).toHaveText("خالد العتيبي");
  await search(page, "attendance", "غريب");
  await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد نتائج");
  await snap(page, "attendance-search-empty");
  await page.getByRole("link", { name: "مسح البحث" }).click();
  await expect(tableRows(page)).toHaveCount(10);

  await toggleColumn(page, "jobTitle");
  await page.waitForURL((url) => url.searchParams.get("hide") === "jobTitle");
  await expect(page.locator("thead")).not.toContainText("المسمى الوظيفي");
  await expect(page.locator('[data-cell="jobTitle"]')).toHaveCount(0);
  await snap(page, "attendance-column-hidden");
  await toggleColumn(page, "jobTitle");
  await expect(page.locator("thead")).toContainText("المسمى الوظيفي");

  // The API answers the same days to this owner only.
  const list = await api("GET", "business/humanResourcesSection/employeeAttendance?per_page=50");
  expect((list.body?.data as Json).total).toBe(13);
  expect(JSON.stringify(list.body)).not.toContain(stranger.id);
});

/* ---------- 2. salaries ---------- */

test("salaries: the backend's payroll cell by cell, month selects, search, columns, export", async ({
  page,
}) => {
  await login(page, "/ar/business/hr/salaries", SALARIES_PHONE);
  const huda = await addEmployee("هدى", "صالح", {
    salary: 4800,
    transportation_allowance: 300,
    housing_allowance: 500,
    profit_commission: 200,
    shift_start: "09:00",
    shift_end: "17:00",
  });
  const khalid = await addEmployee("خالد", "العتيبي", {
    salary: 6000,
    shift_start: "08:00",
    shift_end: "16:00",
  });
  // Delay rule: 0-30 minutes at 50 %; overtime rule: 0-60 minutes at 100 %.
  const settings = await api("POST", "business/humanResourcesSection/settings", {
    data: [
      { type: "delay", from_minute: 0, to_minute: 30, salary_percentage: 50 },
      { type: "extra", from_minute: 0, to_minute: 60, salary_percentage: 100 },
    ],
  });
  expect(settings.status).toBe(201);
  await addAttendance(huda.id, dayOfMonth(2), "09:20", "18:00");
  await addAttendance(huda.id, dayOfMonth(3), "09:00", "17:30");
  const base = "business/humanResourcesSection";
  expect(
    (
      await api("POST", `${base}/reward`, {
        date: dayOfMonth(4),
        type: "awarding",
        employee_id: huda.id,
        value: 250,
      })
    ).status,
  ).toBe(201);
  expect(
    (
      await api("POST", `${base}/discount`, {
        date: dayOfMonth(4),
        type: "others",
        employee_id: huda.id,
        value: 50,
      })
    ).status,
  ).toBe(201);
  const advance = await api("POST", `${base}/advance`, {
    employee_name: "هدى صالح",
    employee_id: huda.id,
    job_name: "مشرفة",
    phone: "0512345678",
    advance_amount: 400,
    discount_amount: 100,
    date: dayOfMonth(5),
    start_date: dayOfMonth(5),
    end_date: dayOfMonth(20),
  });
  expect(advance.status, JSON.stringify(advance.body)).toBe(201);
  // Custody (pledge) handed to Huda this month: shown, not part of the net.
  await db.query(
    `INSERT INTO pledges (id, user_id, employee_id, amount, date, is_hr, updated_at)
     VALUES (gen_random_uuid(), $1, $2, 75, $3, true, now())`,
    [ownerId, huda.id, dayOfMonth(6)],
  );

  await page.goto("/ar/business/hr/salaries");
  await expect(page.getByRole("heading", { level: 1, name: "الرواتب" })).toBeVisible();
  await expect(page.locator('[data-dropdown="year"] > summary')).toContainText(String(YEAR));
  await expect(page.locator('[data-add="salaries"]')).toHaveCount(0);
  const hudaRow = row(page, huda.id);
  // Hand check of the backend's formula: minute rate 4800 / 14400; delay 20 min x 5 = 100;
  // overtime 60 + 30 min x 20 = 1800; worked 520 + 510 min = 17.17 h;
  // net 4800 + 300 + 500 + 200 + 250 + 1800 - 50 - 400 - 100 = 7300.
  const expected: Record<string, string> = {
    employee: "هدى صالح",
    salary: money(4800),
    transport: money(300),
    housing: money(500),
    commission: money(200),
    delayTime: "0h 20m",
    delayAmount: money(100),
    workHours: "17h 10m",
    overtime: "1h 30m",
    overtimeAmount: money(1800),
    rewards: money(250),
    discounts: money(50),
    advances: money(400),
    pledges: money(75),
    net: money(7300),
  };
  for (const [column, text] of Object.entries(expected)) {
    await expect(cell(hudaRow, column), column).toHaveText(text);
  }
  // The same numbers as the payroll route.
  const payroll = await api("GET", `${base}/payroll?year=${YEAR}&month=${MONTH}`);
  const line = (payroll.body?.data as Json[]).find(
    (l) => (l.employee as Json).id === huda.id,
  ) as Json;
  expect(line).toMatchObject({
    total_salary: "7300",
    total_delays: { hours: "0", minutes: "20", total_amount: "100" },
    overtime_hours: { hours: "1", minutes: "30", total_amount: "1800" },
    work_hours: "17.17",
    total_pledges: "75",
    employee: { first_name: "هدى", last_name: "صالح" },
  });
  await expect(cell(row(page, khalid.id), "net")).toHaveText(money(6000));
  await expect(page.locator("[data-hr-shown]")).toHaveText("عرض 2 من أصل 2 رواتب");
  await snap(page, "salaries-month");

  // Last month: no attendance, rewards or deductions there; only the fixed pay.
  await page.locator('[data-dropdown="month"] > summary').click();
  if (PREV.year !== YEAR) {
    await page.locator('[data-dropdown="month"] > summary').click();
    await page.locator('[data-dropdown="year"] > summary').click();
    await page.locator(`[data-dropdown="year"] [data-year="${PREV.year}"]`).click();
    await page.waitForURL((url) => url.searchParams.get("year") === String(PREV.year));
    await page.locator('[data-dropdown="month"] > summary').click();
  }
  await page.locator(`[data-dropdown="month"] [data-month="${PREV.month}"]`).click();
  await page.waitForURL((url) => url.searchParams.get("month") === String(PREV.month));
  await expect(cell(row(page, huda.id), "delayTime")).toHaveText("0h 0m");
  await expect(cell(row(page, huda.id), "net")).toHaveText(money(5800));
  await snap(page, "salaries-previous-month");
  // Without a year and month the page shows this month again.
  await page.goto("/ar/business/hr/salaries");
  await expect(cell(row(page, huda.id), "net")).toHaveText(money(7300));

  await search(page, "salaries", "خالد");
  await expect(tableRows(page)).toHaveCount(1);
  await expect(row(page, khalid.id)).toBeVisible();
  await search(page, "salaries", "");

  await toggleColumn(page, "pledges");
  await page.waitForURL((url) => url.searchParams.get("hide") === "pledges");
  await expect(page.locator("thead")).not.toContainText("إجمالي التعهدات");
  await snap(page, "salaries-column-hidden");

  // ⋮ copy and Excel: the shown columns of every line of the month.
  const tsv = await copied(page);
  const [head, ...lines] = tsv.split("\n");
  expect(head?.split("\t")).toEqual([
    "اسم الموظف",
    "الراتب",
    "بدل النقل",
    "بدل السكن",
    "عمولة الأرباح",
    "التأخير (وقت)",
    "مبلغ التأخير",
    "ساعات العمل",
    "الوقت الإضافي",
    "مبلغ الإضافي",
    "إجمالي المكافآت",
    "إجمالي الخصومات",
    "إجمالي السلف",
    "صافي الراتب",
  ]);
  expect(lines).toHaveLength(2);
  expect(
    lines
      .find((l) => l.startsWith("هدى صالح"))
      ?.split("\t")
      .at(-1),
  ).toBe(money(7300));
  const file = await excel(page);
  expect(file.name).toBe(`الرواتب-${YEAR}-${MM}.csv`);
  expect(file.text.startsWith("﻿اسم الموظف,الراتب,")).toBe(true);
  expect(file.text).toContain(`هدى صالح,"4,800.00 ر.س"`);
  await page.evaluate(() => {
    const w = window as unknown as { printed: number; print: () => void };
    w.printed = 0;
    w.print = () => {
      w.printed += 1;
    };
  });
  await exportMenu(page, "print");
  expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
  await page.locator('[data-dropdown="export"] > summary').click();
  await snap(page, "salaries-export-menu");
});

/* ---------- 3. end-of-service benefits ---------- */

test("entitlements: add with checks, list, search by name and reason, columns, export", async ({
  page,
}) => {
  await login(page, "/ar/business/hr/entitlements", BENEFITS_PHONE);
  const huda = await addEmployee("هدى", "صالح");
  const khalid = await addEmployee("خالد", "العتيبي");

  await page.goto("/ar/business/hr/entitlements");
  await expect(page.getByRole("heading", { level: 1, name: "المستحقات" })).toBeVisible();
  await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد مستحقات بعد");
  await page.locator('[data-add="entitlements"]').first().click();
  const dialog = dialogOf(page, "entitlements");
  await expect(dialog).toContainText("إضافة مستحقات");
  await snap(page, "entitlements-add-dialog");
  await dialog.locator("[data-save-hr]").click();
  for (const name of ["employeeId", "reason", "amount", "date", "note"]) {
    await expect(errorOf(dialog, name)).toHaveText("هذا الحقل مطلوب.");
  }
  await field(dialog, "employeeId").selectOption(huda.id);
  await field(dialog, "reason").selectOption({ label: "استقالة" });
  await field(dialog, "amount").fill("12500.755");
  await field(dialog, "date").fill(dayOfMonth(10));
  await field(dialog, "note").fill("انتقلت إلى مدينة أخرى");
  await dialog.locator("[data-save-hr]").click();
  await expect(errorOf(dialog, "amount")).toHaveText("أدخل رقماً، بخانتين عشريتين على الأكثر.");
  await field(dialog, "amount").fill("12500.75");
  await snap(page, "entitlements-add-filled");
  await dialog.locator("[data-save-hr]").click();
  await page.waitForURL((url) => url.searchParams.get("notice") === "created");
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة المستحقات.");
  const saved = await one(
    `SELECT id, unique_id, reason, date, note, amount::text AS amount FROM end_of_service_benefits WHERE user_id = $1`,
    [ownerId],
  );
  expect(saved).toMatchObject({
    reason: "resignation",
    note: "انتقلت إلى مدينة أخرى",
    amount: "12500.75",
  });
  expect(dateOf(saved.date)).toBe(dayOfMonth(10));
  const savedRow = row(page, String(saved.id));
  await expect(cell(savedRow, "number")).toHaveText(`#${String(saved.unique_id)}`);
  await expect(cell(savedRow, "employee")).toHaveText("هدى صالح");
  await expect(cell(savedRow, "reason")).toHaveText("استقالة");
  await expect(cell(savedRow, "date")).toHaveText(`10/${MM}/${YEAR}`);
  await expect(cell(savedRow, "amount")).toHaveText(money(12500.75));
  await expect(cell(savedRow, "note")).toHaveText("انتقلت إلى مدينة أخرى");
  await snap(page, "entitlements-saved");

  // A second one through the API, then the searches.
  const other = await api("POST", "business/humanResourcesSection/endOfService", {
    employee_id: khalid.id,
    reason: "contract_ended",
    date: dayOfMonth(11),
    note: "test",
    amount: 10,
  });
  expect(other.status).toBe(201);
  await page.goto("/ar/business/hr/entitlements");
  await expect(tableRows(page)).toHaveCount(2);
  await expect(cell(row(page, String((other.body?.data as Json).id)), "reason")).toHaveText(
    "انتهاء العقد",
  );
  await search(page, "entitlements", "خالد");
  await expect(tableRows(page)).toHaveCount(1);
  await search(page, "entitlements", "resign");
  await expect(tableRows(page)).toHaveCount(1);
  await expect(cell(tableRows(page).first(), "employee")).toHaveText("هدى صالح");
  await search(page, "entitlements", "");

  await toggleColumn(page, "note");
  await page.waitForURL((url) => url.searchParams.get("hide") === "note");
  await expect(page.locator("thead")).not.toContainText("الملاحظات");
  const tsv = await copied(page);
  expect(tsv.split("\n")[0]?.split("\t")).toEqual([
    "المعرف",
    "اسم الموظف",
    "السبب",
    "التاريخ",
    "المبلغ",
  ]);
  expect(tsv).toContain(`هدى صالح\tاستقالة\t10/${MM}/${YEAR}\t${money(12500.75)}`);
  const file = await excel(page);
  expect(file.name).toBe("المستحقات.csv");
  expect(file.text).toContain("انتهاء العقد");
  await page.locator('[data-dropdown="export"] > summary').click();
  await snap(page, "entitlements-export-menu");
});

/* ---------- 4. social insurance plans ---------- */

test("insurance: add, edit, delete plans with accounts; search, columns, export; isolation", async ({
  page,
}) => {
  // Another owner's plan on its own account: never listed, and its account refused to us.
  const otherToken = await businessToken(OTHER_PHONE);
  const otherAccount = String(
    (
      await one(
        `INSERT INTO account_trees (id, position, name_en, name_ar, code, can_receive_and_pay, account_nature, user_id, updated_at)
         VALUES (gen_random_uuid(), 1, 'Other', 'حساب آخر', $1, false, 'debit', $2, now()) RETURNING id`,
        [`X${STAMP}`, subOf(otherToken)],
      )
    ).id,
  );
  const foreign = await api(
    "POST",
    "business/humanResourcesSection/socialInsurance",
    {
      name: "خطة غريبة",
      employee_share: 1,
      company_share: 1,
      account_tree_deductions: otherAccount,
      account_tree_expenses: otherAccount,
    },
    otherToken,
  );
  expect(foreign.status).toBe(201);

  await login(page, "/ar/business/hr/insurance", PLANS_PHONE);
  const refused = await api("POST", "business/humanResourcesSection/socialInsurance", {
    name: "x",
    employee_share: 1,
    company_share: 1,
    account_tree_deductions: otherAccount,
    account_tree_expenses: otherAccount,
  });
  expect(refused.status).toBe(400);

  await page.goto("/ar/business/hr/insurance");
  await expect(page.getByRole("heading", { level: 1, name: "التأمينات الاجتماعية" })).toBeVisible();
  await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد خطط بعد");
  await page.locator('[data-add="insurance"]').first().click();
  const dialog = dialogOf(page, "insurance");
  await expect(dialog).toContainText("اضافة خطة");
  await dialog.locator("[data-save-hr]").click();
  for (const name of [
    "name",
    "employeeShare",
    "companyShare",
    "deductionsAccount",
    "expensesAccount",
  ]) {
    await expect(errorOf(dialog, name)).toHaveText("هذا الحقل مطلوب.");
  }
  await snap(page, "insurance-add-errors");
  // The owner's chart of accounts (the backend adds the default chart on the first read).
  const accounts = await rows(
    `SELECT id, code, name_ar FROM account_trees WHERE user_id = $1 AND deleted_at IS NULL ORDER BY code`,
    [ownerId],
  );
  expect(accounts.length).toBeGreaterThan(2);
  const options = field(dialog, "deductionsAccount").locator("option:not([disabled])");
  expect(await options.count()).toBeGreaterThanOrEqual(accounts.length);
  await expect(
    field(dialog, "deductionsAccount").locator(`option[value="${otherAccount}"]`),
  ).toHaveCount(0);
  const [deductions, expenses] = [accounts[0] as Json, accounts[1] as Json];
  await field(dialog, "name").fill("التأمينات العامة");
  await field(dialog, "employeeShare").fill("9.75");
  await field(dialog, "companyShare").fill("11.75");
  await field(dialog, "deductionsAccount").selectOption(String(deductions.id));
  await field(dialog, "expensesAccount").selectOption(String(expenses.id));
  await snap(page, "insurance-add-filled");
  await dialog.locator("[data-save-hr]").click();
  await page.waitForURL((url) => url.searchParams.get("notice") === "created");
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة الخطة.");
  const plan = await one(
    `SELECT id, unique_id, name, employee_share::text AS es, company_share::text AS cs,
            account_tree_deductions AS d, account_tree_expenses AS e
     FROM social_insurance_plans WHERE user_id = $1`,
    [ownerId],
  );
  expect(plan).toMatchObject({
    name: "التأمينات العامة",
    es: "9.75",
    cs: "11.75",
    d: deductions.id,
    e: expenses.id,
  });
  const planRow = row(page, String(plan.id));
  await expect(cell(planRow, "number")).toHaveText(`#${String(plan.unique_id)}`);
  await expect(cell(planRow, "name")).toHaveText("التأمينات العامة");
  await expect(cell(planRow, "employeeShare")).toHaveText(money(9.75));
  await expect(cell(planRow, "companyShare")).toHaveText(money(11.75));
  await expect(cell(planRow, "deductionsAccount")).toHaveText(
    `${String(deductions.code)} - ${String(deductions.name_ar)}`,
  );
  await expect(cell(planRow, "expensesAccount")).toHaveText(
    `${String(expenses.code)} - ${String(expenses.name_ar)}`,
  );
  await expect(page.locator("tbody")).not.toContainText("خطة غريبة");
  await snap(page, "insurance-saved");

  // Edit (design 01): the form starts with the saved values.
  await page.locator(`[data-dropdown="actions-${String(plan.id)}"] > summary`).click();
  await snap(page, "insurance-row-menu");
  await page.locator(`[data-dropdown="actions-${String(plan.id)}"] [data-action="edit"]`).click();
  const edit = dialogOf(page, "insurance");
  await expect(edit).toContainText("تعديل الخطة");
  await expect(edit).toContainText("سيتم تطبيق التعديلات على هذا السجل فقط.");
  await expect(field(edit, "name")).toHaveValue("التأمينات العامة");
  await expect(field(edit, "employeeShare")).toHaveValue("9.75");
  await expect(field(edit, "deductionsAccount")).toHaveValue(String(deductions.id));
  await snap(page, "insurance-edit-dialog");
  await field(edit, "name").fill("TEST");
  await field(edit, "companyShare").fill("100");
  await field(edit, "expensesAccount").selectOption(String(deductions.id));
  await edit.locator("[data-save-hr]").click();
  await page.waitForURL((url) => url.searchParams.get("notice") === "updated");
  await expect(page.locator('[data-notice="updated"]')).toHaveText("تم حفظ تعديلات الخطة.");
  expect(
    await one(
      `SELECT name, employee_share::text AS es, company_share::text AS cs, account_tree_expenses AS e FROM social_insurance_plans WHERE id = $1`,
      [plan.id],
    ),
  ).toEqual({ name: "TEST", es: "9.75", cs: "100.00", e: deductions.id });
  await expect(cell(planRow, "companyShare")).toHaveText(money(100));

  // Two more plans for search and export.
  for (const name of ["خطة ب", "خطة ج"]) {
    const res = await api("POST", "business/humanResourcesSection/socialInsurance", {
      name,
      employee_share: 5,
      company_share: 5,
      account_tree_deductions: deductions.id,
      account_tree_expenses: expenses.id,
    });
    expect(res.status).toBe(201);
  }
  await page.goto("/ar/business/hr/insurance");
  await expect(tableRows(page)).toHaveCount(3);
  await search(page, "insurance", "خطة");
  await expect(tableRows(page)).toHaveCount(2);
  await search(page, "insurance", "");
  await toggleColumn(page, "date");
  await page.waitForURL((url) => url.searchParams.get("hide") === "date");
  await expect(page.locator("thead")).not.toContainText("التاريخ");
  const file = await excel(page);
  expect(file.name).toBe("التأمينات-الاجتماعية.csv");
  expect(file.text.split("\r\n")[0]).toBe(
    "﻿المعرف,الاسم,حصة الموظف,حصة الشركة,حساب الخصومات,حساب المصاريف",
  );
  expect(file.text).toContain("TEST");
  await page.locator('[data-dropdown="export"] > summary').click();
  await snap(page, "insurance-export-menu");
  await page.locator('[data-dropdown="export"] > summary').click();

  // Delete (design 02): cancel keeps it, confirm removes it.
  const del = async () => {
    await page.locator(`[data-dropdown="actions-${String(plan.id)}"] > summary`).click();
    await page
      .locator(`[data-dropdown="actions-${String(plan.id)}"] [data-action="delete"]`)
      .click();
    await expect(page.locator('[data-dialog="delete"]')).toContainText(
      "هل أنت متأكد من حذف الخطة؟",
    );
  };
  await del();
  await snap(page, "insurance-delete-dialog");
  await page.locator("#hr-delete-cancel").click();
  await expect(page.locator('[data-dialog="delete"]')).toHaveCount(0);
  expect(await rows(`SELECT id FROM social_insurance_plans WHERE id = $1`, [plan.id])).toHaveLength(
    1,
  );
  await del();
  await page.locator("[data-confirm-delete]").click();
  await page.waitForURL((url) => url.searchParams.get("notice") === "deleted");
  await expect(page.locator('[data-notice="deleted"]')).toHaveText("تم حذف الخطة.");
  expect(await rows(`SELECT id FROM social_insurance_plans WHERE id = $1`, [plan.id])).toHaveLength(
    0,
  );
  await expect(row(page, String(plan.id))).toHaveCount(0);
  await expect(tableRows(page)).toHaveCount(2);
  // The other owner's plan is still there.
  expect(await rows(`SELECT id FROM social_insurance_plans WHERE name = 'خطة غريبة'`)).toHaveLength(
    1,
  );
  await snap(page, "insurance-deleted");
});

/* ---------- 5. phone and English ---------- */

test("phone width and English", async ({ page }) => {
  await login(page, "/ar/business/hr/salaries", SALARIES_PHONE);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ar/business/hr/salaries");
  await expect(page.locator("tbody tr[data-row]")).toHaveCount(2);
  await snap(page, "salaries-phone");
  await page.goto("/ar/business/hr/attendance?add=1");
  await expect(dialogOf(page, "attendance")).toBeVisible();
  await snap(page, "attendance-dialog-phone");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/business/hr/salaries");
  await expect(page.getByRole("heading", { level: 1, name: "Salaries" })).toBeVisible();
  await expect(page.locator("thead")).toContainText("Net salary");
  await snap(page, "salaries-english");
  await page.goto("/en/business/hr/attendance");
  await expect(page.locator("thead")).toContainText("Entry time");
  await page.goto("/en/business/hr/insurance?add=1");
  await expect(dialogOf(page, "insurance")).toContainText("Add plan");
  await snap(page, "insurance-add-english");
});
