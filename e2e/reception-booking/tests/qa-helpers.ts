import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/** Shared pieces of the QA batch scenarios (here: the batch 1 add-booking B14 and offers B11). */

export const API = process.env.API_URL ?? "http://localhost:4000";
export const ADMIN_URL = process.env.ADMIN_URL ?? "http://localhost:3001";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
export const OTP = process.env.OTP_FIXED_CODE ?? "0000";
export const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@withu.test";
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "Admin@12345";
const PHOTOS =
  process.env.PHOTOS_DIR ?? path.resolve(__dirname, "../../../front/apps/web/public/mock");
export const SHOTS = path.resolve(__dirname, "..", "shots", "qa-batch-1");
export const VIDEOS = path.resolve(__dirname, "..", "videos", "qa-batch-1");

/** Saudi mobiles as typed (05 + 7 digits of the run + 1), unique per run. */
export const STAMP = String(Date.now()).slice(-7);
export const mobile = (suffix: string) => `05${STAMP}${suffix}`;

export type Json = Record<string, unknown>;

/* ---------- database ---------- */

let db: Client | null = null;

export async function openDb() {
  mkdirSync(SHOTS, { recursive: true });
  if (db) return;
  db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
  await db.connect();
}
export async function closeDb() {
  await db?.end();
  db = null;
}
export async function rows(sql: string, params: unknown[] = []) {
  if (!db) throw new Error("database not open");
  return (await db.query(sql, params)).rows as Json[];
}
export async function one(sql: string, params: unknown[] = []) {
  const found = await rows(sql, params);
  expect(found, sql).toHaveLength(1);
  return found[0] as Json;
}

/** A row with the given columns (plus id and updated_at); its id. */
export async function insert(table: string, values: Json): Promise<string> {
  const id = String((await one("SELECT gen_random_uuid() AS id")).id);
  const keys = Object.keys(values);
  const columns = ["id", ...keys.map((k) => `"${k}"`), "updated_at"];
  const params = ["$1", ...keys.map((_, i) => `$${i + 2}`), "now()"];
  await rows(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${params.join(", ")})`, [
    id,
    ...keys.map((k) => values[k]),
  ]);
  return id;
}

/* ---------- API ---------- */

export async function api(
  token: string,
  method: string,
  route: string,
  body?: unknown,
  lang = "ar",
) {
  const res = await fetch(`${API}/api/v1/${route}`, {
    method,
    headers: {
      "content-type": "application/json",
      lang,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as { data?: unknown; message?: string } | null;
  return { status: res.status, body: json };
}

const subOf = (token: string) =>
  String(
    (JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()) as { sub: string })
      .sub,
  );

/** A business token through the normal OTP login (creates the account on its first login). */
export async function businessToken(phone: string): Promise<{ token: string; id: string }> {
  const sent = await api("", "POST", "business/login", { phone, type_message: "sms" });
  expect(sent.status, JSON.stringify(sent.body)).toBe(200);
  const checked = await api("", "POST", "business/checkCode", { phone, code: OTP });
  expect(checked.status, JSON.stringify(checked.body)).toBe(202);
  const token = String((checked.body?.data as { access_token: string }).access_token);
  return { token, id: subOf(token) };
}

/** The cover (and gallery photos) through the owner's unit route, as the apps upload them. */
export async function uploadPhotos(
  token: string,
  unitId: string,
  cover: string,
  gallery: string[],
) {
  const form = new FormData();
  const blob = (name: string) =>
    new Blob([readFileSync(path.join(PHOTOS, name))], { type: "image/webp" });
  form.append("main-image", blob(cover), cover);
  for (const name of gallery) form.append("newImages[]", blob(name), name);
  const res = await fetch(`${API}/api/v1/business/unit/updateImages/${unitId}`, {
    method: "PUT",
    headers: { authorization: `Bearer ${token}`, lang: "ar" },
    body: form,
  });
  expect(res.status, await res.clone().text()).toBe(200);
}

/* ---------- sign in (browser) ---------- */

/** The business sign-in form (phone + OTP 0000), landing on `nextPath`. */
export async function signInBusiness(page: Page, phone: string, nextPath: string) {
  // Since header-business-auth a business account without a profile gets the sign-up form first:
  // name it (an existing name is kept), so the code opens `nextPath` as before.
  await rows("UPDATE users SET username = COALESCE(NULLIF(username, ''), $2) WHERE phone = $1", [
    `966${phone.replace(/^0/, "")}`,
    `e2e ${phone}`,
  ]);
  await page.goto(`/ar/login/business?next=${encodeURIComponent(nextPath)}`);
  // The business sign-in of header-business-auth (B03-B04): phone, SMS, then the four code boxes (sent when full).
  await page.locator("#business-phone").fill(phone);
  await page.locator('[data-send="sms"]').click();
  await page.locator('input[name="code_1"]').click();
  await page.keyboard.type(OTP, { delay: 120 });
  const [pathname] = nextPath.split("?");
  await page.waitForURL((url) => url.pathname === pathname);
}

/** The admin sign-in form of the admin app (seeded admin), landing on `nextPath`. */
export async function signInAdmin(page: Page, nextPath: string) {
  await page.goto(`${ADMIN_URL}/ar/login?next=${encodeURIComponent(nextPath)}`);
  await page.locator("#identifier").fill(ADMIN_EMAIL);
  await page.locator("#password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "دخول" }).click();
  await page.waitForURL((url) => url.pathname === nextPath.split("?")[0]);
}

/* ---------- page ---------- */

let shot = 0;
/** `NN-<name>.png` (full page by default) after a short pause, so the video shows the state too. */
export async function snap(page: Page, name: string, fullPage = true) {
  shot += 1;
  await page.waitForTimeout(300);
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage,
  });
}

/** `NN-<name>.png` of one element. */
export async function snapOf(locator: Locator, name: string) {
  shot += 1;
  await locator.page().waitForTimeout(300);
  await locator.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
  });
}

/* ---------- dates (app time zone Asia/Riyadh, UTC+3) ---------- */

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Today in the app time zone, `YYYY-MM-DD`. */
export const localToday = () => new Date(Date.now() + 3 * HOUR_MS).toISOString().slice(0, 10);
/** `YYYY-MM-DD` plus `n` days. */
export const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
/** `YYYY-MM-DD` -> `DD/MM/YYYY` (the business area's days). */
export const shownDay = (day: string) => day.split("-").reverse().join("/");

/** The backend allows 60 requests a minute per client: wait for a fresh minute (no page yet). */
export const freshBudget = () => new Promise((resolve) => setTimeout(resolve, 61_000));

/** The first scenario of the run (both spec files share this worker) needs no wait. */
let firstScenario = true;

/**
 * `page` in a context that records its own video. Scenarios after the first wait for a fresh API
 * minute before the page opens, so the video starts with the scenario, not with the wait.
 */
export const test = base.extend<{ page: Page }>({
  page: async ({ browser, viewport }, use, testInfo) => {
    if (!firstScenario) await freshBudget();
    firstScenario = false;
    const name = testInfo.title.split(" ")[0]?.replace(/[^\w-]/g, "") || "scenario";
    const size = viewport ?? { width: 1440, height: 900 };
    const context = await browser.newContext({
      locale: "ar-SA",
      timezoneId: "Asia/Riyadh",
      viewport: size,
      recordVideo: { dir: path.join(VIDEOS, `scenario-${name}`), size },
    });
    const page = await context.newPage();
    await use(page);
    await context.close();
  },
});
