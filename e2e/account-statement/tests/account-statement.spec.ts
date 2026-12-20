import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business account statement page (كشف الحسابات, design A15) against the real backend and web
 * app, in Arabic. The report is read-only, so its rows are seeded straight into Postgres (one
 * reservation with a 10% lessor commission + three account_statements linked to it):
 * 1. a business sees the empty report, then after seeding sees the four tiles with the summed
 *    amounts, the three rows with the % pill and the totals row; the API returns the same rows and
 *    sums; search by booking number and by phone narrows the rows; the from/to date filter narrows
 *    them; copy / Excel / print export the shown rows + the totals;
 * 2. a second business never sees the first business's statements (UI empty + API zero rows).
 * Every amount shown is checked against what was seeded.
 *
 * Login uses the business OTP flow (/login/business, B03). A business is created first through the
 * API (which registers the account on its first login) and given a profile field, so the UI login
 * lands on the dashboard instead of the sign-up step.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

// Saudi mobiles as typed without the leading 0 (`5` + 8 digits), unique per run.
const STAMP = String(Date.now()).slice(-6);
const PHONE = `5${STAMP}11`;
const OTHER_PHONE = `5${STAMP}22`;
const STATEMENT = "/ar/business/account-statement";

// Booking numbers (letters + digits → the search treats them as a booking number, not a phone).
const BN1 = `BN1${STAMP}`;
const BN2 = `BN2${STAMP}`;
const BN3 = `BN3${STAMP}`;
// Guest phones as stored (9665XXXXXXXX); rows 2 and 3 share one, to test the phone filter.
const GUEST_PHONE_1 = "966500000001";
const GUEST_PHONE_2 = "966500000002";

type Json = Record<string, unknown>;

let db: Client;

async function api(method: string, route: string, body?: unknown, bearer = "") {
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

const subOf = (jwt: string) =>
  String(
    (JSON.parse(Buffer.from(jwt.split(".")[1] ?? "", "base64url").toString()) as { sub: string })
      .sub,
  );

/** A business token through the OTP login, which creates the account on its first login. */
async function businessToken(phone: string): Promise<{ token: string; id: string }> {
  const sent = await api("POST", "business/login", { phone: `0${phone}`, type_message: "sms" });
  expect([200, 201]).toContain(sent.status);
  const checked = await api("POST", "business/checkCode", { phone: `0${phone}`, code: OTP });
  expect([200, 201, 202]).toContain(checked.status);
  const access = (checked.body?.data as { access_token?: string } | undefined)?.access_token;
  expect(access, JSON.stringify(checked.body)).toBeTruthy();
  const token = String(access);
  return { token, id: subOf(token) };
}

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

/**
 * Registers the business through the API, gives it a profile (so the UI login reaches the
 * dashboard, not the sign-up step), then signs in through the B03 OTP flow.
 */
async function registerAndLogin(page: Page, phone: string): Promise<string> {
  const { id } = await businessToken(phone);
  await db.query(
    `UPDATE users SET username = COALESCE(NULLIF(username, ''), $2), company_name = $3 WHERE id = $1`,
    [id, `مالك ${phone}`, `مؤسسة ${phone}`],
  );
  await page.goto("/ar/login/business");
  await page.locator("#business-phone").fill(phone);
  await page.locator('[data-send="sms"]').click();
  await expect(page.locator('[data-step="code"]')).toBeVisible();
  await page.locator('input[name="code_1"]').click();
  await page.keyboard.type(OTP, { delay: 120 });
  await page.waitForURL((url) => url.pathname.startsWith("/ar/business"), { timeout: 60_000 });
  return id;
}

/** One reservation (10% lessor commission) and three linked account statements, owned by `userId`. */
async function seedStatements(userId: string) {
  const reservation = await one(
    `INSERT INTO reservations (id, user_id, status, lessor_commission, tenant_commission, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, 'pending', 10, 15, now(), now())
     RETURNING id`,
    [userId],
  );
  const reservationId = String(reservation.id);
  const seed = [
    { bn: BN1, name: "سالم السالم", phone: GUEST_PHONE_1, total: 100, net: 80, recv: 90, tax: 10, at: "2026-11-10 12:00:00" },
    { bn: BN2, name: "نورة العتيبي", phone: GUEST_PHONE_2, total: 200, net: 160, recv: 180, tax: 20, at: "2026-11-20 12:00:00" },
    { bn: BN3, name: "خالد القحطاني", phone: GUEST_PHONE_2, total: 50, net: 40, recv: 45, tax: 5, at: "2026-11-25 12:00:00" },
  ];
  for (const r of seed) {
    await db.query(
      `INSERT INTO account_statements
         (id, user_id, reservation_id, unique_reservation, tenant_name, tenant_phone,
          total_price, net_price, received_amount_lessor, lessor_commission_tax_amount,
          created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())`,
      [userId, reservationId, r.bn, r.name, r.phone, r.total, r.net, r.recv, r.tax, r.at],
    );
  }
}

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
  await db.connect();
});
test.afterAll(async () => {
  await db?.end();
});

test.describe.serial("account statement", () => {
  test("1. tiles, table, totals, API sums, filters and export", async ({ page }) => {
    const ownerId = await registerAndLogin(page, PHONE);
    await page.goto(STATEMENT);
    await expect(page.locator("h1")).toHaveText("كشف الحسابات");
    // Empty before anything is seeded.
    await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد حسابات بعد");
    await snap(page, "statement-empty");

    await seedStatements(ownerId);

    // The API returns the seeded rows and the matching sums.
    const { token } = await businessToken(PHONE);
    const resp = await api("GET", "business/accountStatements/myAccountStatements", undefined, token);
    expect(resp.status).toBe(200);
    const payload = resp.body?.data as { data: Json[]; sums: Json };
    expect(payload.data).toHaveLength(3);
    expect(payload.data.every((r) => Number(r.lessor_commission) === 10)).toBe(true);
    expect(payload.sums).toMatchObject({
      total_price: "350.00",
      net_price: "280.00",
      received_amount_lessor: "315.00",
      lessor_commission_tax_amount: "35.00",
    });

    await page.reload();

    // The four tiles show the summed amounts.
    await expect(page.locator('[data-tile="commissionTax"]')).toContainText("35.00");
    await expect(page.locator('[data-tile="receivedForOwner"]')).toContainText("315.00");
    await expect(page.locator('[data-tile="net"]')).toContainText("280.00");
    await expect(page.locator('[data-tile="totalBookings"]')).toContainText("350.00");

    // The three rows, the % pill and the booking numbers / guests.
    await expect(tableRows(page)).toHaveCount(3);
    await expect(page.getByText("سالم السالم")).toBeVisible();
    await expect(page.getByText(BN2)).toBeVisible();
    await expect(page.locator("[data-percent]").first()).toHaveText("10%");
    await expect(page.locator("[data-percent]")).toHaveCount(3);

    // The totals row matches the sums.
    const totals = page.locator('tr[data-row="totals"]');
    await expect(totals).toContainText("المجموع");
    await expect(totals.locator('[data-total="total"]')).toHaveText("350.00 SAR");
    await expect(totals.locator('[data-total="commissionTax"]')).toHaveText("35.00 SAR");
    await expect(totals.locator('[data-total="net"]')).toHaveText("280.00 SAR");
    await expect(totals.locator('[data-total="receivedForOwner"]')).toHaveText("315.00 SAR");
    await snap(page, "statement-report");

    // Search by booking number: one row.
    await page.locator('input[name="search"]').fill(BN2);
    await page.locator('input[name="search"]').press("Enter");
    await page.waitForURL((url) => url.searchParams.get("search") === BN2);
    await expect(tableRows(page)).toHaveCount(1);
    await expect(tableRows(page).first()).toContainText(BN2);
    await snap(page, "statement-search-booking");

    // Search by phone (shared by two guests): two rows.
    await page.locator('input[name="search"]').fill(GUEST_PHONE_2);
    await page.locator('input[name="search"]').press("Enter");
    await page.waitForURL((url) => url.searchParams.get("search") === GUEST_PHONE_2);
    await expect(tableRows(page)).toHaveCount(2);
    await snap(page, "statement-search-phone");

    // Clear the search; the from-date filter (submits on change) narrows to the later two rows.
    await page.goto(STATEMENT);
    await expect(tableRows(page)).toHaveCount(3);
    await page.locator('input[name="from"]').fill("2026-11-15");
    await page.waitForURL((url) => url.searchParams.get("from") === "2026-11-15");
    await expect(tableRows(page)).toHaveCount(2);
    await snap(page, "statement-from-date");

    // from + to together (via the URL): one row inside the window.
    await page.goto(`${STATEMENT}?from=2026-11-15&to=2026-11-22`);
    await expect(tableRows(page)).toHaveCount(1);
    await expect(tableRows(page).first()).toContainText(BN2);

    // Export: print, Excel file and copy, from the ⋮ menu.
    await page.goto(STATEMENT);
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => {
        (window as unknown as { printed: number }).printed += 1;
      };
    });
    await page.locator('[data-dropdown="export"] > summary').click();
    await snap(page, "statement-export-menu");
    await page.locator('[data-export="print"]').click();
    expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);

    await page.locator('[data-dropdown="export"] > summary').click();
    const download = page.waitForEvent("download");
    await page.locator('[data-export="excel"]').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("account-statement.csv");
    const csv = readFileSync(await file.path(), "utf8");
    expect(csv).toContain("رقم الحجز");
    expect(csv).toContain("سالم السالم");
    expect(csv).toContain("المجموع");
    expect(csv).toContain("350.00 SAR");

    await page.locator('[data-dropdown="export"] > summary').click();
    await page.locator('[data-export="copy"]').click();
    await expect(page.getByText("تم النسخ")).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain("سالم السالم");
    expect(copied).toContain("المجموع");
  });

  test("2. a second business never sees the first business's statements", async ({ page }) => {
    await registerAndLogin(page, OTHER_PHONE);
    const { token: otherToken } = await businessToken(OTHER_PHONE);
    const theirs = await api(
      "GET",
      "business/accountStatements/myAccountStatements",
      undefined,
      otherToken,
    );
    expect(theirs.status).toBe(200);
    expect((theirs.body?.data as { data: Json[] }).data).toHaveLength(0);

    await page.goto(STATEMENT);
    await expect(page.locator("h1")).toHaveText("كشف الحسابات");
    await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد حسابات بعد");
    await expect(page.locator("tbody tr[data-row]")).toHaveCount(0);
    await expect(page.getByText("سالم السالم")).toHaveCount(0);
    // The tiles stand at zero for a business with no statements.
    await expect(page.locator('[data-tile="totalBookings"]')).toContainText("0.00");
    await snap(page, "statement-second-business-empty");
  });
});
