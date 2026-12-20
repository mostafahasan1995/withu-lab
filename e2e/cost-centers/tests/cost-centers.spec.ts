import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business cost-centers page (design A26) against the real backend and web app, in Arabic:
 * 1. مراكز التكلفة: empty list, the add dialog (checks, name + code), three centers, the readable
 *    #id, a duplicate code refused by the backend (422), edit, the search box, columns, the ⋮ menu
 *    (print, Excel file, copy), delete one, bulk-delete the ticked rows. Every write is checked in
 *    the `cost_centers` table (user scoping, code uniqueness, soft-delete).
 * 2. a second owner never sees the first's centers and can reuse the same code; English UI; phone.
 *
 * NOTE (backend gap, intentionally not fixed — task: no backend change): the cost-center `index`
 * endpoint ignores the `search` query param (no server-side filtering, unlike suppliers). The
 * front search box is present per the design and submits `?search=`, but the list is not filtered.
 * The search step below exercises the box and checks the URL, not a reduced row count.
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
const CENTERS = "/ar/business/accounting/cost-centers";

let db: Client;
let token = "";
let ownerId = "";
let cityId = "";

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

/** A seeded city for the provider profile (the CI seed creates no city rows). */
async function ensureCity() {
  const existing = await rows(`SELECT id FROM cities WHERE deleted_at IS NULL LIMIT 1`);
  cityId = existing.length
    ? String(existing[0]!.id)
    : String(
        (
          await one(
            `INSERT INTO cities (id, name, updated_at) VALUES (gen_random_uuid(), 'الرياض', now())
               RETURNING id`,
          )
        ).id,
      );
}

/**
 * Give the logged-in business account a profile so sign-in opens the dashboard (design B03: a new
 * account with no profile is sent to provider sign-up first). 409 = it already has one.
 */
async function registerProfile(phone: string, bearer: string) {
  const r = await api(
    "POST",
    "business/register/profile",
    {
      username: `مالك ${phone}`,
      company_name: `منشأة ${phone}`,
      email: `${phone}@example.com`,
      city_id: cityId,
    },
    bearer,
  );
  expect([200, 201, 409]).toContain(r.status);
}

/** Sign in a business owner (new B03 flow: phone -> SMS -> 4-digit OTP) and land on `nextPath`. */
async function login(page: Page, nextPath: string, phone = PHONE) {
  const bearer = await businessToken(phone);
  await registerProfile(phone, bearer);
  await page.goto(`/ar/login/business?next=${encodeURIComponent(nextPath)}`);
  await page.locator("#business-phone").fill(phone);
  await page.locator('[data-send="sms"]').click();
  const boxes = page.locator("[data-code-boxes] input");
  await expect(boxes).toHaveCount(4);
  for (let i = 0; i < OTP.length; i += 1) await boxes.nth(i).fill(OTP[i]!);
  await page.waitForURL((url) => url.pathname === nextPath, { timeout: 60_000 });
  token = bearer;
  ownerId = subOf(bearer);
}

/** All of the owner's live cost centers, oldest first (the backend's order). */
async function liveCenters(userId: string) {
  return rows(
    `SELECT id, unique_id, name, code FROM cost_centers
       WHERE user_id = $1 AND deleted_at IS NULL ORDER BY created_at, id`,
    [userId],
  );
}

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  await ensureCity();
});
test.afterAll(async () => {
  await db?.end();
});

test.describe.serial("cost centers", () => {
  test("1. add, checks, #id, duplicate code, edit, search, columns, menu, delete, bulk delete", async ({
    page,
  }) => {
    // Another owner's center must never show up for this owner.
    const otherToken = await businessToken(OTHER_PHONE);
    const otherOwnerId = subOf(otherToken);
    const theirs = await api(
      "POST",
      "business/ERP/Accounting/cost-center",
      { name: "مركز آخر", code: "CC-01" },
      otherToken,
    );
    expect(theirs.status).toBe(201);

    await login(page, CENTERS);
    await expect(page.locator("h1")).toHaveText("مراكز التكلفة");
    await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد مراكز تكلفة بعد");
    await snap(page, "centers-empty");

    // Add dialog: the required checks, then a center with both fields.
    await page.locator('[data-add="cost-center"]').click();
    const dialog = page.locator('[data-dialog="cost-center-form"]');
    await expect(dialog.getByRole("heading", { name: "إضافة مركز تكلفة" })).toBeVisible();
    await expect(dialog.locator("#cost-center-code")).toHaveAttribute("placeholder", "مثال : CC-01");
    await snap(page, "center-add-dialog");
    await dialog.locator('[data-save="cost-center"]').click();
    await expect(dialog.locator("#cost-center-name-error")).toHaveText("هذا الحقل مطلوب.");
    await expect(dialog.locator("#cost-center-code-error")).toHaveText("هذا الحقل مطلوب.");
    await snap(page, "center-add-errors");
    await dialog.locator("#cost-center-name").fill("فرع الرياض");
    await dialog.locator("#cost-center-code").fill("CC-01");
    await dialog.locator('[data-save="cost-center"]').click();
    await expect(page.locator('[data-notice="created"]')).toHaveText(/تمت إضافة مركز التكلفة/);

    const first = await one(
      `SELECT * FROM cost_centers WHERE user_id = $1 AND deleted_at IS NULL`,
      [ownerId],
    );
    expect(first).toMatchObject({ name: "فرع الرياض", code: "CC-01" });
    expect(String(first.unique_id)).toMatch(/^CC\d+$/);
    const firstId = String(first.id);
    // The readable #id (the 'CC'-prefixed unique_id) is shown in the row.
    await expect(row(page, firstId)).toContainText(`#${String(first.unique_id)}`);
    await expect(row(page, firstId)).toContainText("فرع الرياض");
    await expect(row(page, firstId)).toContainText("CC-01");

    const addCenter = async (name: string, code: string) => {
      await page.locator('[data-add="cost-center"]').click();
      await dialog.locator("#cost-center-name").fill(name);
      await dialog.locator("#cost-center-code").fill(code);
      await dialog.locator('[data-save="cost-center"]').click();
      await expect(page.locator('[data-notice="created"]')).toBeVisible();
    };
    await addCenter("فرع جدة", "CC-02");
    await addCenter("فرع الدمام", "CC-03");
    await expect(tableRows(page)).toHaveCount(3);
    await expect(page.locator("[data-cost-centers-total]")).toHaveText("3 مراكز");
    await expect(page.locator("[data-shown-count]")).toHaveText("عرض 3 من أصل 3 مركز");
    await expect(page.getByText("مركز آخر")).toHaveCount(0);
    // Each center is a distinct DB row scoped to this owner.
    expect(await liveCenters(ownerId)).toHaveLength(3);
    await snap(page, "centers-list");

    // A code another of the owner's centers already has: the backend refuses it (422).
    await page.locator('[data-add="cost-center"]').click();
    await dialog.locator("#cost-center-name").fill("مكرر");
    await dialog.locator("#cost-center-code").fill("CC-01");
    await dialog.locator('[data-save="cost-center"]').click();
    await expect(dialog.locator("[data-form-error]")).toContainText("لم يقبل الخادم البيانات");
    await snap(page, "center-duplicate-code");
    // The duplicate was not created: CC-01 still belongs to exactly one live center.
    expect(
      await rows(
        `SELECT id FROM cost_centers WHERE user_id = $1 AND code = 'CC-01' AND deleted_at IS NULL`,
        [ownerId],
      ),
    ).toHaveLength(1);
    await dialog.getByRole("link", { name: "إلغاء" }).click();
    await expect(dialog).toHaveCount(0);

    // Edit the first center (name + code prefilled).
    await openMenu(page, firstId, "edit");
    await expect(dialog.getByRole("heading", { name: "تعديل مركز تكلفة" })).toBeVisible();
    await expect(dialog.locator("#cost-center-name")).toHaveValue("فرع الرياض");
    await expect(dialog.locator("#cost-center-code")).toHaveValue("CC-01");
    await dialog.locator("#cost-center-name").fill("فرع الرياض الرئيسي");
    await dialog.locator("#cost-center-code").fill("CC-10");
    await snap(page, "center-edit-dialog");
    await dialog.locator('[data-save="cost-center"]').click();
    await expect(page.locator('[data-notice="updated"]')).toBeVisible();
    expect(await one(`SELECT name, code FROM cost_centers WHERE id = $1`, [firstId])).toEqual({
      name: "فرع الرياض الرئيسي",
      code: "CC-10",
    });
    await expect(row(page, firstId)).toContainText("فرع الرياض الرئيسي");
    await expect(row(page, firstId)).toContainText("CC-10");

    // The search box submits `?search=` (backend filtering is a known gap: the list is unchanged).
    await page.locator("#cost-centers-search").fill("فرع جدة");
    await page.locator("#cost-centers-search").press("Enter");
    await expect(page).toHaveURL(/search=/);
    await expect(page.getByText("فرع جدة")).toBeVisible();
    await snap(page, "centers-search");
    await page.goto(CENTERS);
    await expect(tableRows(page)).toHaveCount(3);

    // Columns: hide the code column, then show it again.
    await page.locator('[data-dropdown="columns"] > summary').click();
    await page.locator('[data-column="code"]').click();
    await expect(page.locator('th[data-col="code"]')).toHaveCount(0);
    await expect(page).toHaveURL(/hide=code/);
    await snap(page, "centers-columns");
    await page.locator('[data-dropdown="columns"] > summary').click();
    await page.locator('[data-column="code"]').click();
    await expect(page.locator('th[data-col="code"]')).toHaveCount(1);

    // The ⋮ menu: print, Excel (CSV) file and copy.
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => {
        (window as unknown as { printed: number }).printed += 1;
      };
    });
    await page.locator('[data-dropdown="export"] > summary').click();
    await snap(page, "centers-export-menu");
    await page.locator('[data-export="print"]').click();
    expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
    await page.locator('[data-dropdown="export"] > summary').click();
    const download = page.waitForEvent("download");
    await page.locator('[data-export="excel"]').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("cost-centers.csv");
    const csv = readFileSync(await file.path(), "utf8");
    expect(csv).toContain("فرع الرياض الرئيسي");
    expect(csv).toContain("الكود");
    await page.locator('[data-dropdown="export"] > summary').click();
    await page.locator('[data-export="copy"]').click();
    await expect(page.getByText("تم النسخ")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("فرع جدة");

    // Delete one center from its menu (soft delete).
    const jeddah = String(
      (await one(`SELECT id FROM cost_centers WHERE user_id = $1 AND name = 'فرع جدة'`, [ownerId]))
        .id,
    );
    await openMenu(page, jeddah, "delete");
    await expect(page.getByRole("alertdialog")).toContainText("هل أنت متأكد من حذف مركز التكلفة؟");
    await expect(page.getByRole("alertdialog")).toContainText(
      "لا يمكنك استعادة مركز التكلفة بعد حذفه!",
    );
    await snap(page, "center-delete-dialog");
    await page.locator('[data-confirm-delete="true"]').click();
    await expect(page.locator('[data-notice="deleted"]')).toBeVisible();
    expect(
      (await one(`SELECT deleted_at FROM cost_centers WHERE id = $1`, [jeddah])).deleted_at,
    ).not.toBeNull();
    await expect(tableRows(page)).toHaveCount(2);

    // Bulk-delete the two remaining centers.
    const remaining = await liveCenters(ownerId);
    expect(remaining).toHaveLength(2);
    await expect(page.locator('[data-bulk-delete="true"]')).toBeHidden();
    for (const center of remaining) {
      await row(page, String(center.id)).locator('input[data-bulk="true"]').check();
    }
    await expect(page.locator('[data-bulk-delete="true"]')).toBeVisible();
    await snap(page, "centers-ticked");
    await page.locator('[data-bulk-delete="true"]').click();
    await expect(page.getByRole("alertdialog")).toContainText("هل أنت متأكد من حذف 2 مراكز؟");
    await page.locator('[data-confirm-delete="true"]').click();
    await expect(page.locator('[data-notice="deleted"]')).toBeVisible();
    await expect(page.locator('[data-state="empty"]')).toBeVisible();
    expect(await liveCenters(ownerId)).toHaveLength(0);
    await snap(page, "centers-after-delete");

    // The other owner's center is still there, untouched, and uses the same code (per-user unique).
    const other = await liveCenters(otherOwnerId);
    expect(other).toHaveLength(1);
    expect(other[0]).toMatchObject({ name: "مركز آخر", code: "CC-01" });
  });

  test("2. a second owner sees only their own centers; English UI; phone", async ({ page }) => {
    // A brand-new owner: the list is empty even though other owners have centers.
    await login(page, CENTERS, EN_PHONE);
    await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد مراكز تكلفة بعد");
    expect(await liveCenters(ownerId)).toHaveLength(0);
    // This owner may reuse a code another owner already has (@@unique is per user).
    await page.locator('[data-add="cost-center"]').click();
    const dialog = page.locator('[data-dialog="cost-center-form"]');
    await dialog.locator("#cost-center-name").fill("الإدارة");
    await dialog.locator("#cost-center-code").fill("CC-01");
    await dialog.locator('[data-save="cost-center"]').click();
    await expect(page.locator('[data-notice="created"]')).toBeVisible();
    expect(await liveCenters(ownerId)).toMatchObject([{ name: "الإدارة", code: "CC-01" }]);
    await snap(page, "centers-second-owner");

    // Phone width.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(CENTERS);
    await snap(page, "centers-phone");
    await page.setViewportSize({ width: 1440, height: 900 });

    // English.
    await page.goto("/en/business/accounting/cost-centers");
    await expect(page.locator("h1")).toHaveText("Cost centers");
    await page.goto("/en/business/accounting/cost-centers?add=1");
    await expect(page.getByRole("heading", { name: "Add cost center" })).toBeVisible();
    await snap(page, "center-add-english");
  });
});
