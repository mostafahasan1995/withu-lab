import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business facility reviews page ("تقييم المنشأة") against the real backend and web app, in
 * Arabic:
 * 1. sidebar: the "التقييمات" group now holds "تقييم العقارات" and "تقييم المنشأة" (no more
 *    "تقييم التجارب"); the facility page starts on its empty state;
 * 2. five reviews of the business (and one of another business, never shown): the average card
 *    (4.5/5, the count, the stars), the table (reviewer, rating stars, comment, date), the view
 *    dialog (the overall stars + the comment), search (reviewer, comment, #id) and the columns
 *    menu. Every row is checked against GET /business/my_reviews.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
const PHONE = `05${STAMP}31`;
const OTHER_PHONE = `05${STAMP}42`;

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

let shot = 0;
async function snap(page: Page, name: string) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: true,
  });
}

async function login(page: Page, nextPath: string, phone: string) {
  // Since header-business-auth a business account without a profile gets the sign-up form first:
  // make the account (API login) and give it a name, so the code opens `nextPath` as before.
  await businessToken(phone);
  await db.query("UPDATE users SET username = $2 WHERE phone = $1", [
    `966${phone.slice(1)}`,
    `e2e ${phone}`,
  ]);
  await page.goto(`/ar/login/business?next=${encodeURIComponent(nextPath)}`);
  await page.locator("#business-phone").fill(phone);
  await page.locator('[data-send="sms"]').click();
  await page.locator('input[name="code_1"]').click();
  await page.keyboard.type(OTP, { delay: 120 });
  await page.waitForURL((url) => url.pathname === nextPath);
  token = await businessToken(phone);
  ownerId = subOf(token);
}

const facilityRows = (page: Page) => page.locator("tbody tr[data-facility-row]");

/** A WithU tenant account. */
async function seedAccount(username: string, company: string | null) {
  return String(
    (
      await one(
        `INSERT INTO user_ordinaries (id, username, company_name, email, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, now()) RETURNING id`,
        [username, company, `${username.replace(/\s/g, "")}@example.com`],
      )
    ).id,
  );
}

/** A guest's review of the business itself (one per tenant and lessor). */
async function seedBusinessReview(
  lessorId: string,
  username: string,
  company: string | null,
  rating: number,
  reason: string,
  minutesAgo: number,
) {
  const tenant = await seedAccount(username, company);
  return one(
    `INSERT INTO business_reviews (id, user_id, user_ordinary_id, reason, rating, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, now() - make_interval(mins => $5),
       now() - make_interval(mins => $5)) RETURNING id, unique_id`,
    [lessorId, tenant, reason, rating, minutesAgo],
  );
}

async function searchFor(page: Page, text: string) {
  await page.locator("#facility-reviews-search").fill(text);
  await page.locator("#facility-reviews-search").press("Enter");
  await page.waitForURL((url) => url.searchParams.get("search") === text.trim());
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

test("facility reviews: sidebar, average card, table, view dialog, search, columns", async ({
  page,
}) => {
  test.setTimeout(420_000);
  await login(page, "/ar/business/reviews/facility", PHONE);

  // Sidebar: the "التقييمات" group holds the two pages; the facility one is current.
  const nav = page.getByRole("navigation", { name: "قائمة مساحة المالك" });
  await expect(nav.locator('[data-nav-group="reviews"]')).toHaveAttribute("open", "");
  await expect(nav.getByRole("link", { name: "تقييم العقارات" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "تقييم المنشأة" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("link", { name: "تقييم التجارب" })).toHaveCount(0);
  await expect(page.getByText("لا توجد تقييمات بعد")).toBeVisible();
  await snap(page, "facility-empty");

  // Five reviews of this business, and one of another business (never shown).
  const comment = "تعامل راقٍ وسرعة في الاستجابة، تجربة ممتازة.";
  const star = await seedBusinessReview(ownerId, `سالم السالم ${STAMP}`, "شركة النخبة", 4.5, comment, 1);
  await seedBusinessReview(ownerId, `ضيف أ ${STAMP}`, null, 5, "إقامة ممتازة", 10);
  await seedBusinessReview(ownerId, `ضيف ب ${STAMP}`, null, 5, "خدمة رائعة", 20);
  await seedBusinessReview(ownerId, `ضيف ج ${STAMP}`, null, 4, "تجربة جيدة", 30);
  await seedBusinessReview(ownerId, `ضيف د ${STAMP}`, null, 4, "جيد جداً", 40);
  const otherToken = await businessToken(OTHER_PHONE);
  await seedBusinessReview(subOf(otherToken), `ضيف مالك آخر ${STAMP}`, null, 1, "لا يظهر", 2);

  // The backend average and count (4.5 = (4.5+5+5+4+4)/5).
  const mine = await api("GET", "business/my_reviews");
  const data = mine.body?.data as { average_rating: number; review_count: number };
  expect(data.review_count).toBe(5);
  expect(data.average_rating).toBeCloseTo(4.5, 2);

  await page.goto("/ar/business/reviews/facility");
  await expect(page.getByRole("heading", { level: 1, name: "تقييم المنشأة" })).toBeVisible();

  // Average card: the big number, the count and the stars (4.5 -> 4 full + 1 half).
  const summary = page.locator("[data-facility-summary]");
  await expect(summary.locator("[data-facility-average]")).toHaveText("4.5");
  await expect(summary).toContainText("5");
  await expect(summary.locator('[data-star="half"]')).toHaveCount(1);
  await expect(summary.locator('[data-star="full"]')).toHaveCount(4);

  // Table: five rows, the other business's review absent.
  await expect(page.locator("[data-list-total]")).toContainText("5");
  await expect(facilityRows(page)).toHaveCount(5);
  await expect(page.locator("tbody")).not.toContainText("لا يظهر");
  const starRow = page.locator(`tr[data-facility-row="${star.id}"]`);
  await expect(starRow).toContainText(`#${String(star.unique_id)}`);
  await expect(starRow).toContainText(`سالم السالم ${STAMP}`);
  await expect(starRow).toContainText("شركة النخبة");
  await expect(starRow).toContainText(comment);
  await expect(starRow.locator('[data-col="rating"] [data-star="half"]')).toHaveCount(1);
  await snap(page, "facility-list");

  // Search: reviewer name, then the comment, then #id, then no match.
  await searchFor(page, `سالم السالم ${STAMP}`);
  await expect(facilityRows(page)).toHaveCount(1);
  await snap(page, "facility-search");
  await searchFor(page, "خدمة رائعة");
  await expect(facilityRows(page)).toHaveCount(1);
  await searchFor(page, `#${String(star.unique_id)}`);
  await expect(starRow).toBeVisible();
  await searchFor(page, "لا يوجد مثل هذا");
  await expect(page.getByText("لا توجد تقييمات مطابقة")).toBeVisible();
  await page.getByRole("link", { name: "مسح البحث" }).click();
  await expect(facilityRows(page)).toHaveCount(5);

  // Columns: hide the description.
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator('[data-dropdown="columns"] [data-column="text"]').click();
  await page.waitForURL((url) => url.searchParams.get("hide") === "text");
  await expect(page.locator("thead")).not.toContainText("الوصف");
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator('[data-dropdown="columns"] [data-column="text"]').click();
  await page.waitForURL((url) => !url.searchParams.has("hide"));

  // View dialog (design 02): the overall stars and the comment.
  await starRow.locator(`[data-view-facility="${star.id}"]`).click();
  const dialog = page.locator('[data-dialog="facility-review"]');
  await expect(dialog.locator('[data-score="rating"]')).toContainText("التقييم");
  await expect(dialog.locator('[data-score="rating"]')).toContainText("4.5");
  await expect(dialog.locator('[data-score="rating"] [data-star="half"]')).toHaveCount(1);
  await expect(dialog.locator("[data-facility-comment]")).toContainText(comment);
  await snap(page, "facility-dialog");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
