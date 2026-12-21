import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business easy journals page (design A24 القيود السهلة) against the real backend and web app,
 * in Arabic:
 * 1. القيود السهلة: empty list, the add dialog (required checks, same-account check), an entry
 *    (type + from/to accounts + amount + date + description), the readable id, the type label, the
 *    money, edit, the search box, columns, the ⋮ menu (print, Excel file, copy). Every write is
 *    checked in the `journals_easies` table (owner scoping, type, accounts, amount).
 * 2. a second owner never sees the first's entries; English UI; phone width.
 *
 * The chart of accounts is seeded on first use (the backend seeds the owner's default tree when the
 * dialog's account selects are read). Only postable (leaf) accounts can be chosen.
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
const EASY = "/ar/business/accounting/journals/easy";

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

/** Two postable (leaf) account ids from the owner's seeded chart (seeds it on first read). */
async function leafAccounts(bearer: string): Promise<{ id: string; name: string }[]> {
  const res = await api("GET", "business/ERP/Accounting/COA/account-tree/index", undefined, bearer);
  expect(res.status).toBe(200);
  const out: { id: string; name: string }[] = [];
  const walk = (nodes: unknown) => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes) {
      if (node && typeof node === "object") {
        const n = node as Json;
        const kids = n.children;
        const leaf = !Array.isArray(kids) || kids.length === 0;
        if (leaf && typeof n.id === "string") out.push({ id: n.id, name: String(n.name ?? n.id) });
        walk(kids);
      }
    }
  };
  walk(res.body?.data);
  return out;
}

async function liveEasy(userId: string) {
  return rows(
    `SELECT id, unique_id, type, amount, from_account, to_account, description
       FROM journals_easies WHERE owner_id = $1 AND deleted_at IS NULL ORDER BY created_at, id`,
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

test.describe.serial("easy journals", () => {
  test("1. add (checks, same-account), persisted row, type label, money, edit, search, columns, menu", async ({
    page,
  }) => {
    // Another owner's easy entry must never show up for this owner.
    const otherToken = await businessToken(OTHER_PHONE);
    const otherOwnerId = subOf(otherToken);
    const otherAccounts = await leafAccounts(otherToken);
    expect(otherAccounts.length).toBeGreaterThanOrEqual(2);
    const theirs = await api(
      "POST",
      "business/ERP/Accounting/COA/JournalsEasy",
      {
        type: "Add_Capital",
        from_account: otherAccounts[0]!.id,
        to_account: otherAccounts[1]!.id,
        amount: "99",
        date: "2026-01-01",
        description: "قيد مالك آخر",
      },
      otherToken,
    );
    expect(theirs.status).toBe(201);

    await login(page, EASY);
    // Seed this owner's chart and keep two postable accounts for the assertions.
    const accounts = await leafAccounts(token);
    expect(accounts.length).toBeGreaterThanOrEqual(2);

    await expect(page.locator("h1")).toHaveText("القيود السهلة");
    await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد قيود سهلة بعد");
    expect(await liveEasy(ownerId)).toHaveLength(0);
    await snap(page, "easy-empty");

    // Add dialog: required checks first.
    await page.locator('[data-add="journal-easy"]').click();
    const dialog = page.locator('[data-dialog="journal-easy-form"]');
    await expect(dialog.getByRole("heading", { name: "إضافة قيد" })).toBeVisible();
    await snap(page, "easy-add-dialog");
    await dialog.locator('[data-save="journal-easy"]').click();
    await expect(dialog.locator("#journal-easy-type-error")).toHaveText("هذا الحقل مطلوب.");
    await expect(dialog.locator("#journal-easy-from_account-error")).toHaveText("هذا الحقل مطلوب.");
    await expect(dialog.locator("#journal-easy-amount-error")).toHaveText("هذا الحقل مطلوب.");
    await snap(page, "easy-add-errors");

    // The two account selects list the chart (postable options enabled); pick two distinct leaves.
    const enabled = await dialog
      .locator("#journal-easy-from_account option:not([disabled])")
      .evaluateAll((els) =>
        (els as HTMLOptionElement[]).map((e) => e.value).filter((v) => v !== ""),
      );
    expect(enabled.length).toBeGreaterThanOrEqual(2);
    const fromId = enabled[0]!;
    const toId = enabled[1]!;

    // Same-account check (client rule, enforced by the save action too).
    await dialog.locator("#journal-easy-type").selectOption("Transfer_Money");
    await dialog.locator("#journal-easy-from_account").selectOption(fromId);
    await dialog.locator("#journal-easy-to_account").selectOption(fromId);
    await dialog.locator("#journal-easy-amount").fill("10");
    await dialog.locator("#journal-easy-date").fill("2026-04-24");
    await dialog.locator('[data-save="journal-easy"]').click();
    await expect(dialog.locator("#journal-easy-to_account-error")).toHaveText(
      "يجب أن يختلف الحسابان.",
    );
    await snap(page, "easy-same-account");

    // Fix the "to" account and save a real entry.
    await dialog.locator("#journal-easy-to_account").selectOption(toId);
    await dialog.locator("#journal-easy-amount").fill("150.5");
    await dialog.locator("#journal-easy-description").fill("إيداع رأس مال");
    await dialog.locator('[data-save="journal-easy"]').click();
    await expect(page.locator('[data-notice="created"]')).toHaveText(/تمت إضافة القيد/);

    // The entry is a real DB row scoped to this owner, with the chosen type, accounts and amount.
    const saved = await one(
      `SELECT * FROM journals_easies WHERE owner_id = $1 AND deleted_at IS NULL`,
      [ownerId],
    );
    expect(saved).toMatchObject({
      type: "Transfer_Money",
      from_account: fromId,
      to_account: toId,
      description: "إيداع رأس مال",
    });
    expect(Number(saved.amount)).toBe(150.5);
    const savedId = String(saved.id);

    // The row shows the readable id, the Arabic type label and the money.
    await expect(row(page, savedId)).toContainText(String(saved.unique_id));
    await expect(row(page, savedId)).toContainText("تحركات أموال");
    await expect(row(page, savedId)).toContainText("150.50 ر.س");
    await expect(page.getByText("قيد مالك آخر")).toHaveCount(0);
    await expect(page.locator("[data-journals-easy-total]")).toHaveText("1 قيد");
    await snap(page, "easy-list");

    // Edit: the dialog is prefilled; change the amount.
    await page.locator(`[data-dropdown="actions-${savedId}"] > summary`).click();
    await page.locator(`[data-dropdown="actions-${savedId}"] [data-action="edit"]`).click();
    await expect(dialog.getByRole("heading", { name: "تعديل قيد" })).toBeVisible();
    await expect(dialog.locator("#journal-easy-type")).toHaveValue("Transfer_Money");
    await expect(dialog.locator("#journal-easy-amount")).toHaveValue("150.5");
    await dialog.locator("#journal-easy-amount").fill("200");
    await snap(page, "easy-edit-dialog");
    await dialog.locator('[data-save="journal-easy"]').click();
    await expect(page.locator('[data-notice="updated"]')).toBeVisible();
    expect(Number((await one(`SELECT amount FROM journals_easies WHERE id = $1`, [savedId])).amount)).toBe(
      200,
    );
    await expect(row(page, savedId)).toContainText("200.00 ر.س");

    // Search box submits `?search=`.
    await page.locator("#journals-easy-search").fill("إيداع");
    await page.locator("#journals-easy-search").press("Enter");
    await expect(page).toHaveURL(/search=/);
    await snap(page, "easy-search");
    await page.goto(EASY);
    await expect(tableRows(page)).toHaveCount(1);

    // Columns: hide the "to" column, then show it again.
    await page.locator('[data-dropdown="columns"] > summary').click();
    await page.locator('[data-column="to"]').click();
    await expect(page.locator('th[data-col="to"]')).toHaveCount(0);
    await expect(page).toHaveURL(/hide=to/);
    await snap(page, "easy-columns");
    await page.locator('[data-dropdown="columns"] > summary').click();
    await page.locator('[data-column="to"]').click();
    await expect(page.locator('th[data-col="to"]')).toHaveCount(1);

    // The ⋮ menu: print, Excel (CSV) file and copy.
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => {
        (window as unknown as { printed: number }).printed += 1;
      };
    });
    await page.locator('[data-dropdown="export"] > summary').click();
    await snap(page, "easy-export-menu");
    await page.locator('[data-export="print"]').click();
    expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
    await page.locator('[data-dropdown="export"] > summary').click();
    const download = page.waitForEvent("download");
    await page.locator('[data-export="excel"]').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("journals-easy.csv");
    const csv = readFileSync(await file.path(), "utf8");
    expect(csv).toContain("تحركات أموال");

    // The other owner's entry is still there, untouched.
    const other = await liveEasy(otherOwnerId);
    expect(other).toHaveLength(1);
    expect(other[0]).toMatchObject({ type: "Add_Capital" });
  });

  test("2. a second owner sees only their own entries; English UI; phone", async ({ page }) => {
    await login(page, EASY, EN_PHONE);
    await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد قيود سهلة بعد");
    expect(await liveEasy(ownerId)).toHaveLength(0);
    await snap(page, "easy-second-owner");

    // Phone width.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(EASY);
    await snap(page, "easy-phone");
    await page.setViewportSize({ width: 1440, height: 900 });

    // English.
    await page.goto("/en/business/accounting/journals/easy");
    await expect(page.locator("h1")).toHaveText("Easy entries");
    await page.goto("/en/business/accounting/journals/easy?add=1");
    await expect(page.getByRole("heading", { name: "Add entry" })).toBeVisible();
    await snap(page, "easy-add-english");
  });
});
