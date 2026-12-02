import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business pricing pages against the real backend and web app, in Arabic:
 * 1. sidebar "الأسعار" group (4 pages in order) + أكواد الخصم: empty list, add dialog (field
 *    errors that go once fixed, duplicate code refused by the backend), 12 coupons: pages,
 *    status tabs, search by code, sort, columns, status switch, edit (code read-only), delete
 *    (cancel, confirm), bulk delete of ticked rows; another owner's coupon never shown;
 * 2. العروض: add (unit select, one-active-offer-per-unit-period rule, fixed value above the
 *    unit price), search by offer number, switch off / on (conflict notice), edit, tabs, sort,
 *    bulk and single delete;
 * 3. الصفقات: the owner's day units, "add deal price" (below the unit price), timer, tabs,
 *    search by deal number, approval switch, edit price, delete;
 * 4. phone width and English.
 * Every write is checked in the database (and the business API where useful).
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
const PHONE = `05${STAMP}31`;
const OTHER_PHONE = `05${STAMP}42`;
// One account per scenario: the API allows 60 calls a minute per account.
const OFFERS_PHONE = `05${STAMP}53`;
const DEALS_PHONE = `05${STAMP}64`;
const EN_PHONE = `05${STAMP}75`;
const PROPERTY = `شقة سكنية كسوة ديلوكس ${STAMP}`;
const UNIT_A = `شقة مميزة ${STAMP}`;
const UNIT_B = `جناح ديلوكس ${STAMP}`;
const UNIT_HOUR = `استوديو بالساعة ${STAMP}`;

let db: Client;
let token = "";
let ownerId = "";
const ids = { property: "", unitA: "", unitB: "", unitHour: "" };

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

/** Today plus `days` in app time (Asia/Riyadh, UTC+3), `YYYY-MM-DD`. */
const day = (days: number) =>
  new Date(Date.now() + 3 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);
/** `YYYY-MM-DD` as the list shows it (`DD/MM/YYYY`). */
const shown = (d: string) => d.split("-").reverse().join("/");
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
const dialogOf = (page: Page, kind: string) => page.locator(`[data-dialog="${kind}-form"]`);
const field = (scope: Locator, name: string) => scope.locator(`#promo-${name}`);
const errorOf = (scope: Locator, name: string) => scope.locator(`#promo-${name}-error`);

async function openMenu(page: Page, id: string, action: "edit" | "delete") {
  await page.locator(`[data-dropdown="actions-${id}"] > summary`).click();
  await page.locator(`[data-dropdown="actions-${id}"] [data-action="${action}"]`).click();
}

async function sortBy(page: Page, sort: "newest" | "oldest") {
  await page.locator('[data-dropdown="sort"] > summary').click();
  await page.locator(`[data-dropdown="sort"] [data-sort="${sort}"]`).click();
  await page.waitForURL((url) => (sort === "oldest" ? url.search.includes("sort=oldest") : !url.search.includes("sort=")));
}

/** Clicks a row's switch and waits until the save came back (the switch is busy meanwhile). */
async function flip(scope: Locator) {
  await scope.getByRole("switch").click();
  await expect(scope.getByRole("switch")).not.toHaveAttribute("aria-busy", "true");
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

/** Lets the account's rate limit window (60 calls a minute) start again. */
const cooldown = (page: Page) => page.waitForTimeout(61_000);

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

/** The owner's property with two day units and one hourly unit. */
async function seedUnits() {
  ids.property = String(
    (
      await one(
        `INSERT INTO properties (id, name, is_complete, user_id, updated_at) VALUES (gen_random_uuid(), $1, true, $2, now()) RETURNING id`,
        [PROPERTY, ownerId],
      )
    ).id,
  );
  const unit = async (title: string, rent: "day" | "hour", price: number, numUnit: string) => {
    const id = String(
      (
        await one(
          `INSERT INTO units (id, property_id, title, status, reservation_type, is_complete, num_person_guest, num_unit,
             reservation_status, updated_at)
           VALUES (gen_random_uuid(), $1, $2, 'active', 'auto', true, 2, $3, 'available', now()) RETURNING id`,
          [ids.property, title, numUnit],
        )
      ).id,
    );
    await db.query(
      `INSERT INTO prices (id, price, type, unit_id, updated_at) VALUES (gen_random_uuid(), $1, $2, $3, now())`,
      [price, rent, id],
    );
    return id;
  };
  ids.unitA = await unit(UNIT_A, "day", 300, "1");
  ids.unitB = await unit(UNIT_B, "day", 400, "2");
  ids.unitHour = await unit(UNIT_HOUR, "hour", 90, "3");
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

test("coupons: sidebar group, add with checks, list tools, edit, delete and bulk delete", async ({ page }) => {
  await login(page, "/ar/business/pricing/coupons");

  // Sidebar: the "الأسعار" group is open, its 4 pages in the design's order.
  const nav = page.getByRole("navigation", { name: "قائمة مساحة المالك" });
  const group = nav.locator('[data-nav-group="pricing"]');
  await expect(group).toHaveAttribute("open", "");
  await expect(group.locator("summary")).toContainText("الأسعار");
  await expect(group.locator("ul a")).toHaveText(["قائمة الأسعار", "أكواد الخصم", "العروض", "الصفقات"]);
  await expect(group.getByRole("link", { name: "أكواد الخصم" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1, name: "أكواد الخصم" })).toBeVisible();
  await expect(page.getByText("لا توجد أكواد خصم بعد.")).toBeVisible();
  await snap(page, "coupons-empty");

  // Add dialog (design 02): empty save -> every field says what is missing.
  await page.locator('[data-add="coupons"]').click();
  const dialog = dialogOf(page, "coupons");
  await expect(dialog.getByRole("heading", { name: "إضافة كوبون" })).toBeVisible();
  await expect(field(dialog, "name")).toBeFocused();
  await expect(dialog.getByText("سيتم تطبيق التعديلات على هذا السجل فقط.")).toBeVisible();
  await snap(page, "coupons-add-empty");
  await dialog.locator("[data-save-promo]").click();
  await expect(dialog.locator("[data-field-error]")).toHaveCount(6);
  for (const name of ["name", "code", "usage", "value", "from", "to"]) {
    await expect(errorOf(dialog, name)).toBeVisible();
  }
  await snap(page, "coupons-add-required");

  // Wrong values, then each error goes once its field is valid.
  await field(dialog, "name").fill("كوبون عطلة");
  await field(dialog, "code").fill(`SUMMER${STAMP}`);
  await field(dialog, "usage").fill("1.5");
  await field(dialog, "from").fill(day(5));
  await field(dialog, "to").fill(day(1));
  await field(dialog, "type").selectOption("percent");
  await field(dialog, "value").fill("120");
  await dialog.locator("[data-save-promo]").click();
  await expect(errorOf(dialog, "usage")).toHaveText("أدخل عدداً صحيحاً (0 أو أكثر).");
  await expect(errorOf(dialog, "to")).toHaveText("تاريخ النهاية قبل تاريخ البداية.");
  await expect(errorOf(dialog, "value")).toHaveText("النسبة بين 0 و100.");
  await expect(errorOf(dialog, "name")).toHaveCount(0);
  await snap(page, "coupons-add-invalid");
  await field(dialog, "usage").fill("5");
  await expect(errorOf(dialog, "usage")).toHaveCount(0);
  await field(dialog, "from").fill(day(0));
  await field(dialog, "to").fill(day(5));
  await expect(errorOf(dialog, "to")).toHaveCount(0);
  await field(dialog, "value").fill("15");
  await expect(errorOf(dialog, "value")).toHaveCount(0);
  await dialog.locator("[data-save-promo]").click();
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة الكوبون.");
  await expect(dialog).toHaveCount(0);

  const first = await one(`SELECT * FROM coupons WHERE user_id = $1`, [ownerId]);
  expect(first).toMatchObject({
    name: "كوبون عطلة",
    code: `SUMMER${STAMP}`,
    num_usage: 5,
    remaining_usage: 0,
    status: "active",
    type_coupon: "percent",
  });
  expect(num(first.value_coupon)).toBe(15);
  expect(dateOf(first.from)).toBe(day(0));
  expect(dateOf(first.to)).toBe(day(5));
  const firstId = String(first.id);
  const firstRow = row(page, firstId);
  await expect(firstRow).toContainText(`#${String(first.unique_id)}`);
  await expect(firstRow).toContainText(`SUMMER${STAMP}`);
  await expect(firstRow).toContainText("15 %");
  await expect(firstRow.locator('[data-cell="usage"]')).toHaveText("5");
  await expect(firstRow.locator('[data-cell="remaining"]')).toHaveText("5");
  await expect(firstRow).toContainText(shown(day(0)));
  await expect(firstRow.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  await snap(page, "coupons-one");

  // The same code again: the backend refuses it, the dialog says so.
  await page.locator('[data-add="coupons"]').click();
  await field(dialog, "name").fill("نسخة");
  await field(dialog, "code").fill(`SUMMER${STAMP}`);
  await field(dialog, "usage").fill("1");
  await field(dialog, "from").fill(day(0));
  await field(dialog, "to").fill(day(1));
  await field(dialog, "value").fill("10");
  await dialog.locator("[data-save-promo]").click();
  // 400: shown in the banner (or next to the code when the backend names the field).
  await expect(dialog.locator('[data-form-error="backend"], #promo-code-error').first()).toBeVisible();
  await expect(page.locator('[data-notice="created"]')).toHaveCount(0);
  await snap(page, "coupons-add-duplicate");
  // Fixed value of 10 with a new code is saved.
  await field(dialog, "code").fill(`FIX${STAMP}`);
  await dialog.locator("[data-save-promo]").click();
  await expect(page.locator('[data-notice="created"]')).toBeVisible();
  await expect(page.locator("tbody")).toContainText("10 ر.س");

  // Ten more through the API (12 in all), and another owner's coupon.
  for (let i = 1; i <= 10; i += 1) {
    const res = await api("POST", "business/PriceInterfaceSection/addCoupon", {
      name: `كوبون ${i}`,
      code: `C${STAMP}${String(i).padStart(2, "0")}`,
      num_usage: i,
      type_coupon: "fixed",
      value_coupon: i,
      from: day(0),
      to: day(10),
    });
    expect(res.status).toBe(201);
  }
  const otherToken = await businessToken(OTHER_PHONE);
  const other = await api(
    "POST",
    "business/PriceInterfaceSection/addCoupon",
    { name: "كوبون مالك آخر", code: `OTHER${STAMP}`, num_usage: 1, type_coupon: "fixed", value_coupon: 5, from: day(0), to: day(3) },
    otherToken,
  );
  expect(other.status).toBe(201);
  const otherId = String((other.body?.data as Json).id);

  await page.goto("/ar/business/pricing/coupons");
  await expect(page.locator("[data-promos-total]")).toHaveText("12 كوداً");
  await expect(tableRows(page)).toHaveCount(10);
  await expect(page.locator("[data-promos-shown]")).toHaveText("عرض 10 من أصل 12 كوداً");
  await expect(page.locator("tbody")).not.toContainText("كوبون مالك آخر");
  await snap(page, "coupons-list");
  await page.getByRole("link", { name: "الصفحة 2" }).click();
  await expect(tableRows(page)).toHaveCount(2);
  // Newest first: the first two coupons are on page 2.
  await expect(row(page, firstId)).toBeVisible();

  // Sort oldest first: the first coupon leads page 1.
  await sortBy(page, "oldest");
  await expect(tableRows(page).first()).toHaveAttribute("data-row", firstId);
  await sortBy(page, "newest");

  // Search by code.
  await search(page, "coupons", `C${STAMP}07`);
  await expect(tableRows(page)).toHaveCount(1);
  await expect(tableRows(page).first()).toContainText("كوبون 7");
  await snap(page, "coupons-search");
  await search(page, "coupons", "لا-يوجد");
  await expect(page.getByText("لا توجد أكواد مطابقة.")).toBeVisible();
  await page.getByRole("link", { name: "مسح البحث" }).click();
  await expect(tableRows(page)).toHaveCount(10);

  // Columns: hide the code.
  await toggleColumn(page, "code");
  await expect(page.locator("thead")).not.toContainText("كود الكوبون");
  await expect(page.locator('tbody [data-cell="code"]')).toHaveCount(0);
  await snap(page, "coupons-columns");
  await toggleColumn(page, "code");
  await expect(page.locator("thead")).toContainText("كود الكوبون");

  // Status switch -> inactive in the database; the tabs follow.
  await sortBy(page, "oldest");
  await flip(row(page, firstId));
  await expect(row(page, firstId).getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await expect.poll(async () => (await one(`SELECT status FROM coupons WHERE id = $1`, [firstId])).status).toBe("inactive");
  await page.locator('[data-status-tab="inactive"]').click();
  await expect(tableRows(page)).toHaveCount(1);
  await expect(row(page, firstId)).toBeVisible();
  await snap(page, "coupons-inactive-tab");
  await page.locator('[data-status-tab="active"]').click();
  await expect(page.locator("[data-promos-total]")).toHaveText("11 كوداً");
  await page.locator('[data-status-tab="all"]').click();

  // Edit (design 03): the code is read-only and not changed.
  await openMenu(page, firstId, "edit");
  await expect(dialog.getByRole("heading", { name: "تعديل كوبون" })).toBeVisible();
  await expect(field(dialog, "code")).toHaveValue(`SUMMER${STAMP}`);
  await expect(field(dialog, "code")).toHaveAttribute("readonly", "");
  await expect(field(dialog, "usage")).toHaveValue("5");
  await snap(page, "coupons-edit");
  await field(dialog, "name").fill("عطلة الصيف");
  await field(dialog, "usage").fill("8");
  await field(dialog, "type").selectOption("fixed");
  await field(dialog, "value").fill("25.5");
  await dialog.locator("[data-save-promo]").click();
  await expect(page.locator('[data-notice="updated"]')).toBeVisible();
  const edited = await one(`SELECT * FROM coupons WHERE id = $1`, [firstId]);
  expect(edited).toMatchObject({ name: "عطلة الصيف", code: `SUMMER${STAMP}`, num_usage: 8, type_coupon: "fixed" });
  expect(num(edited.value_coupon)).toBe(25.5);
  await expect(row(page, firstId)).toContainText("25.5 ر.س");

  // Another owner's coupon cannot be changed with this owner's account.
  expect((await api("POST", `business/PriceInterfaceSection/updateCoupon/${otherId}`, { name: "x" })).status).toBe(404);

  // Delete one (design 04): cancel keeps it, confirm removes it.
  await openMenu(page, firstId, "delete");
  const confirm = page.locator('[data-dialog="delete"]');
  await expect(confirm.getByRole("heading", { name: "هل أنت متأكد من حذف الكوبون؟" })).toBeVisible();
  await snap(page, "coupons-delete");
  await page.locator("#promo-delete-cancel").click();
  await expect(confirm).toHaveCount(0);
  await expect(row(page, firstId)).toBeVisible();
  await openMenu(page, firstId, "delete");
  await confirm.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toBeVisible();
  expect(num((await one(`SELECT count(*) AS n FROM coupons WHERE id = $1`, [firstId])).n)).toBe(0);

  // Bulk delete (design 01): the button shows once rows are ticked.
  await expect(page.locator("[data-bulk-delete]")).toBeHidden();
  const ticked = await tableRows(page).evaluateAll((trs) => trs.slice(0, 2).map((tr) => tr.getAttribute("data-row") ?? ""));
  for (const id of ticked) await row(page, id).locator("input[data-bulk]").check();
  await expect(page.locator("[data-bulk-delete]")).toBeVisible();
  await snap(page, "coupons-bulk-ticked");
  await page.locator("[data-bulk-delete]").click();
  await expect(confirm.getByRole("heading", { name: "هل أنت متأكد من حذف 2 كوبونات؟" })).toBeVisible();
  await snap(page, "coupons-bulk-confirm");
  await confirm.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toBeVisible();
  expect(num((await one(`SELECT count(*) AS n FROM coupons WHERE id = ANY($1::uuid[])`, [ticked])).n)).toBe(0);
  expect(num((await one(`SELECT count(*) AS n FROM coupons WHERE user_id = $1`, [ownerId])).n)).toBe(9);
  // Select all ticks the whole page.
  await page.locator("[data-select-all]").check();
  await expect(page.locator("tbody input[data-bulk]:checked")).toHaveCount(9);
  await page.locator("[data-select-all]").uncheck();
  await expect(page.locator("tbody input[data-bulk]:checked")).toHaveCount(0);
  // The other owner's coupon is still there.
  expect(num((await one(`SELECT count(*) AS n FROM coupons WHERE id = $1`, [otherId])).n)).toBe(1);
  await snap(page, "coupons-after-delete");
});

test("offers: add with the unit and period rules, search, switch, edit, tabs and delete", async ({ page }) => {
  await login(page, "/ar/business/pricing/offers", OFFERS_PHONE);
  await seedUnits();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "العروض" })).toBeVisible();
  await expect(page.getByText("لا توجد عروض بعد.")).toBeVisible();
  await snap(page, "offers-empty");

  await page.locator('[data-add="offers"]').click();
  const dialog = dialogOf(page, "offers");
  await expect(dialog.getByRole("heading", { name: "إضافة عرض" })).toBeVisible();
  await expect(dialog.locator("[data-offer-rule]")).toHaveText("(يمكنك اضافة عرض واحد فقط ضمن مجال تاريخ معين)");
  const options = await field(dialog, "unitId").locator("option").allTextContents();
  expect(options).toEqual(expect.arrayContaining(["اختر وحدة", UNIT_A, UNIT_B, UNIT_HOUR]));
  await snap(page, "offers-add-empty");
  await dialog.locator("[data-save-promo]").click();
  for (const name of ["name", "usage", "unitId", "value", "from", "to"]) {
    await expect(errorOf(dialog, name)).toBeVisible();
  }
  await snap(page, "offers-add-required");

  await field(dialog, "name").fill("عرض عطلة الأسبوع");
  await field(dialog, "usage").fill("5");
  await field(dialog, "unitId").selectOption(ids.unitA);
  await field(dialog, "from").fill(day(1));
  await field(dialog, "to").fill(day(4));
  await field(dialog, "type").selectOption("percent");
  await field(dialog, "value").fill("10");
  await dialog.locator("[data-save-promo]").click();
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة العرض.");
  const offer1 = await one(`SELECT * FROM offers WHERE unit_id = $1`, [ids.unitA]);
  expect(offer1).toMatchObject({ name: "عرض عطلة الأسبوع", num_usage: 5, status: "active", type_offer: "percent" });
  expect(num(offer1.value_offer)).toBe(10);
  expect(dateOf(offer1.from)).toBe(day(1));
  const offer1Id = String(offer1.id);
  await expect(row(page, offer1Id)).toContainText(PROPERTY);
  await expect(row(page, offer1Id)).toContainText(UNIT_A);
  await expect(row(page, offer1Id)).toContainText("10 %");
  await expect(row(page, offer1Id)).toContainText(`#${String(offer1.unique_id)}`);

  // One active offer per unit in a period: an overlapping one is refused on "from".
  await page.locator('[data-add="offers"]').click();
  await field(dialog, "name").fill("عرض متداخل");
  await field(dialog, "usage").fill("2");
  await field(dialog, "unitId").selectOption(ids.unitA);
  await field(dialog, "from").fill(day(3));
  await field(dialog, "to").fill(day(6));
  await field(dialog, "value").fill("50");
  await dialog.locator("[data-save-promo]").click();
  await expect(errorOf(dialog, "from")).toBeVisible();
  await expect(errorOf(dialog, "from")).not.toBeEmpty();
  await snap(page, "offers-add-conflict");
  // A fixed value above the unit price (300) is refused on the value.
  await field(dialog, "from").fill(day(10));
  await field(dialog, "to").fill(day(12));
  await field(dialog, "value").fill("350");
  await dialog.locator("[data-save-promo]").click();
  await expect(errorOf(dialog, "value")).toContainText("300");
  await field(dialog, "value").fill("50");
  await dialog.locator("[data-save-promo]").click();
  await expect(page.locator('[data-notice="created"]')).toBeVisible();
  const offer2Id = String((await one(`SELECT id FROM offers WHERE name = 'عرض متداخل' AND unit_id = $1`, [ids.unitA])).id);
  await expect(row(page, offer2Id)).toContainText("50 ر.س");

  // A third offer on unit B (API), so the list has 3.
  const third = await api("POST", "business/PriceInterfaceSection/addOffer", {
    name: "عرض الجناح", num_usage: 3, unit_id: ids.unitB, type_offer: "fixed", value_offer: 40, from: day(1), to: day(2),
  });
  expect(third.status).toBe(201);
  const offer3Id = String((third.body?.data as Json).id);
  await page.reload();
  await expect(tableRows(page)).toHaveCount(3);
  await expect(page.locator("[data-promos-total]")).toHaveText("3 عروض");
  await snap(page, "offers-list");

  // Search by the offer number.
  await search(page, "offers", `#${String(offer1.unique_id)}`);
  await expect(row(page, offer1Id)).toBeVisible();
  await snap(page, "offers-search");
  await page.goto("/ar/business/pricing/offers");

  await cooldown(page);
  // Switch offer 1 off, add an overlapping one on the free period, then switching offer 1 on is
  // refused with a notice (and stays off in the database).
  await flip(row(page, offer1Id));
  await expect(row(page, offer1Id).getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await expect.poll(async () => (await one(`SELECT status FROM offers WHERE id = $1`, [offer1Id])).status).toBe("inactive");
  const overlap = await api("POST", "business/PriceInterfaceSection/addOffer", {
    name: "عرض بديل", num_usage: 1, unit_id: ids.unitA, type_offer: "fixed", value_offer: 20, from: day(2), to: day(3),
  });
  expect(overlap.status).toBe(201);
  const overlapId = String((overlap.body?.data as Json).id);
  await page.reload();
  await flip(row(page, offer1Id));
  await expect(page.locator('[data-notice="conflict"]')).toBeVisible();
  await expect.poll(async () => (await one(`SELECT status FROM offers WHERE id = $1`, [offer1Id])).status).toBe("inactive");
  await snap(page, "offers-switch-conflict");

  // Tabs.
  await page.locator('[data-status-tab="inactive"]').click();
  await expect(tableRows(page)).toHaveCount(1);
  await expect(row(page, offer1Id)).toBeVisible();
  await page.locator('[data-status-tab="active"]').click();
  await expect(tableRows(page)).toHaveCount(3);
  await page.locator('[data-status-tab="all"]').click();

  // Sort oldest first.
  await sortBy(page, "oldest");
  await expect(tableRows(page).first()).toHaveAttribute("data-row", offer1Id);
  await sortBy(page, "newest");
  await expect(tableRows(page).first()).toHaveAttribute("data-row", overlapId);

  // Columns: hide the property.
  await toggleColumn(page, "property");
  await expect(page.locator("thead")).not.toContainText("اسم العقار");
  await toggleColumn(page, "property");

  await cooldown(page);
  await page.goto("/ar/business/pricing/offers");
  // Edit offer 3 (design 03): another unit, new dates and value.
  await openMenu(page, offer3Id, "edit");
  await expect(dialog.getByRole("heading", { name: "تعديل عرض" })).toBeVisible();
  await expect(field(dialog, "unitId")).toHaveValue(ids.unitB);
  await expect(field(dialog, "usage")).toHaveValue("3");
  await snap(page, "offers-edit");
  await field(dialog, "name").fill("عرض الجناح المعدل");
  await field(dialog, "from").fill(day(20));
  await field(dialog, "to").fill(day(22));
  await field(dialog, "type").selectOption("percent");
  await field(dialog, "value").fill("12.5");
  await dialog.locator("[data-save-promo]").click();
  await expect(errorOf(dialog, "value")).toHaveText("النسبة عدد صحيح بين 0 و100.");
  await field(dialog, "value").fill("12");
  await dialog.locator("[data-save-promo]").click();
  await expect(page.locator('[data-notice="updated"]')).toBeVisible();
  const edited = await one(`SELECT * FROM offers WHERE id = $1`, [offer3Id]);
  expect(edited).toMatchObject({ name: "عرض الجناح المعدل", unit_id: ids.unitB, type_offer: "percent" });
  expect(num(edited.value_offer)).toBe(12);
  expect(dateOf(edited.from)).toBe(day(20));

  // Delete one, then bulk delete the other two.
  await openMenu(page, offer2Id, "delete");
  const confirm = page.locator('[data-dialog="delete"]');
  await expect(confirm.getByRole("heading", { name: "هل أنت متأكد من حذف العرض؟" })).toBeVisible();
  await snap(page, "offers-delete");
  await confirm.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toBeVisible();
  expect(num((await one(`SELECT count(*) AS n FROM offers WHERE id = $1`, [offer2Id])).n)).toBe(0);
  for (const id of [offer1Id, offer3Id]) await row(page, id).locator("input[data-bulk]").check();
  await page.locator("[data-bulk-delete]").click();
  await expect(confirm.getByRole("heading", { name: "هل أنت متأكد من حذف 2 عروض؟" })).toBeVisible();
  await confirm.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toBeVisible();
  expect(num((await one(`SELECT count(*) AS n FROM offers WHERE id = ANY($1::uuid[])`, [[offer1Id, offer3Id]])).n)).toBe(0);
  await expect(tableRows(page)).toHaveCount(1);
  await snap(page, "offers-after-delete");
});

test("deals: add a deal price, timer, tabs, search, approval, edit and delete", async ({ page }) => {
  await login(page, "/ar/business/pricing/deals", DEALS_PHONE);
  await seedUnits();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "الصفقات" })).toBeVisible();
  // The owner's day units; the hourly unit cannot get a deal.
  await expect(tableRows(page)).toHaveCount(2);
  await expect(row(page, ids.unitHour)).toHaveCount(0);
  await expect(page.locator("[data-add]")).toHaveCount(0);
  await expect(row(page, ids.unitA)).toContainText("300 ر.س");
  await expect(row(page, ids.unitA).locator("[data-deal-timer]")).toHaveText("00:00:00");
  await expect(row(page, ids.unitA).getByRole("switch")).toBeDisabled();
  await snap(page, "deals-list");

  // "Add deal price" (design 01): the price must be below the unit price.
  await row(page, ids.unitA).locator("[data-set-price]").click();
  const dialog = dialogOf(page, "deals");
  await expect(dialog.getByRole("heading", { name: "انشاء صفقة" })).toBeVisible();
  await expect(dialog.getByLabel("اضافة/تعديل سعر الصفقة")).toBeFocused();
  await snap(page, "deals-add");
  await field(dialog, "price").fill("300");
  await dialog.locator("[data-save-promo]").click();
  await expect(errorOf(dialog, "price")).toHaveText("يجب أن يكون سعر الصفقة أقل من سعر الوحدة.");
  await snap(page, "deals-add-too-high");
  await field(dialog, "price").fill("250");
  await expect(errorOf(dialog, "price")).toHaveCount(0);
  await dialog.locator("[data-save-promo]").click();
  await expect(page.locator('[data-notice="created"]')).toBeVisible();

  const deal = await one(`SELECT *, to_char(expire_at + interval '3 hours', 'HH24:MI:SS') AS ends FROM deals WHERE unit_id = $1`, [ids.unitA]);
  expect(deal).toMatchObject({ status: "active", user_id: ownerId, deleted_at: null, ends: "12:00:00" });
  expect(num(deal.price)).toBe(250);
  const dealId = String(deal.id);
  const rowA = row(page, ids.unitA);
  await expect(rowA).toContainText(`#${String(deal.unique_id)}`);
  await expect(rowA.locator('[data-cell="dealPrice"]')).toHaveText("250 ر.س");
  await expect(rowA.locator("[data-deal-timer]")).toHaveAttribute("data-deal-timer", "running");
  const before = await rowA.locator("[data-deal-timer]").textContent();
  await page.waitForTimeout(2_100);
  expect(await rowA.locator("[data-deal-timer]").textContent()).not.toBe(before);
  await expect(rowA.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  await expect(rowA.locator("[data-set-price]")).toHaveText("تعديل سعر الصفقة");
  await snap(page, "deals-running");

  // The API sees the same running deal.
  const units = await api("GET", "business/deal/units?status=active");
  expect(((units.body?.data as Json).data as Json[]).map((u) => u.id)).toEqual([ids.unitA]);

  // Tabs: on / not on.
  await page.locator('[data-status-tab="active"]').click();
  await expect(tableRows(page)).toHaveCount(1);
  await expect(rowA).toBeVisible();
  await page.locator('[data-status-tab="inactive"]').click();
  await expect(tableRows(page)).toHaveCount(1);
  await expect(row(page, ids.unitB)).toBeVisible();
  await page.locator('[data-status-tab="all"]').click();

  // Search by the deal number.
  // (numbers match as text, so another unit whose number contains it may show too)
  await search(page, "deals", `#${String(deal.unique_id)}`);
  await expect(rowA).toBeVisible();
  await search(page, "deals", `لا-يوجد-${STAMP}`);
  await expect(tableRows(page)).toHaveCount(0);
  await snap(page, "deals-search");
  await page.goto("/ar/business/pricing/deals");

  // Sort oldest first: unit A was created first.
  await sortBy(page, "oldest");
  await expect(tableRows(page).first()).toHaveAttribute("data-row", ids.unitA);
  await sortBy(page, "newest");

  // Approval off -> inactive in the database.
  await flip(rowA);
  await expect(rowA.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await expect.poll(async () => (await one(`SELECT status FROM deals WHERE id = $1`, [dealId])).status).toBe("inactive");
  await page.locator('[data-status-tab="active"]').click();
  await expect(page.getByText("لا توجد صفقات مطابقة.")).toBeVisible();
  await page.locator('[data-status-tab="all"]').click();
  await flip(rowA);
  await expect(rowA.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  await expect.poll(async () => (await one(`SELECT status FROM deals WHERE id = $1`, [dealId])).status).toBe("active");

  // Edit the price from the row menu.
  await openMenu(page, ids.unitA, "edit");
  await expect(dialog.getByRole("heading", { name: "تعديل صفقة" })).toBeVisible();
  await expect(field(dialog, "price")).toHaveValue("250");
  await snap(page, "deals-edit");
  await field(dialog, "price").fill("199.5");
  await dialog.locator("[data-save-promo]").click();
  await expect(page.locator('[data-notice="updated"]')).toBeVisible();
  expect(num((await one(`SELECT price FROM deals WHERE id = $1`, [dealId])).price)).toBe(199.5);
  await expect(rowA.locator('[data-cell="dealPrice"]')).toHaveText("199.5 ر.س");

  // Columns: hide the timer.
  await toggleColumn(page, "timer");
  await expect(page.locator("thead")).not.toContainText("المؤقت");
  await toggleColumn(page, "timer");

  // Delete (design 02): soft delete; the unit is back without a deal.
  await openMenu(page, ids.unitA, "delete");
  const confirm = page.locator('[data-dialog="delete"]');
  await expect(confirm.getByRole("heading", { name: "هل أنت متأكد من حذف الصفقة؟" })).toBeVisible();
  await snap(page, "deals-delete");
  await confirm.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toBeVisible();
  expect((await one(`SELECT deleted_at FROM deals WHERE id = $1`, [dealId])).deleted_at).not.toBeNull();
  await expect(rowA.locator("[data-deal-timer]")).toHaveText("00:00:00");
  await expect(rowA.locator("[data-set-price]")).toHaveText("اضافة سعر الصفقة");
  await snap(page, "deals-after-delete");
});

test("phone width and English", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "/en/business/pricing/coupons", EN_PHONE);
  await seedUnits();
  expect(
    (await api("POST", "business/PriceInterfaceSection/addCoupon", {
      name: "Weekend", code: `EN${STAMP}`, num_usage: 3, type_coupon: "percent", value_coupon: 10, from: day(0), to: day(3),
    })).status,
  ).toBe(201);
  expect(
    (await api("POST", "business/PriceInterfaceSection/addOffer", {
      name: "Weekend offer", num_usage: 2, unit_id: ids.unitA, type_offer: "fixed", value_offer: 30, from: day(1), to: day(2),
    })).status,
  ).toBe(201);
  expect((await api("POST", "business/deal/add", { unit_id: ids.unitB, price: 350 })).status).toBe(201);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Discount codes" })).toBeVisible();
  await expect(page.locator("thead")).toContainText("Coupon code");
  await snap(page, "en-phone-coupons");
  await page.locator('[data-add="coupons"]').click();
  await expect(dialogOf(page, "coupons").getByRole("heading", { name: "Add coupon" })).toBeVisible();
  await snap(page, "en-phone-coupon-add");
  await page.goto("/en/business/pricing/offers");
  await expect(page.locator("thead")).toContainText("Offer value");
  await snap(page, "en-phone-offers");
  await page.goto("/en/business/pricing/deals");
  await expect(page.locator("thead")).toContainText("Deal price");
  await snap(page, "en-phone-deals");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/ar/business/pricing/deals");
  await snap(page, "ar-desktop-deals");
});
