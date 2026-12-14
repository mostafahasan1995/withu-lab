import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/** Shared pieces of the host profile scenarios (the same helpers as e2e/stay-details). */

export const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
export const OTP = process.env.OTP_FIXED_CODE ?? "0000";
export const SHOTS = path.resolve(__dirname, "..", "shots");
export const VIDEOS = path.resolve(__dirname, "..", "videos");

/** Saudi mobiles as typed (05 + 7 digits of the run + 1), unique per run. */
const STAMP = String(Date.now()).slice(-7);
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
export const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));

/* ---------- API ---------- */

export async function api(token: string, method: string, route: string, body?: unknown) {
  const res = await fetch(`${API}/api/v1/${route}`, {
    method,
    headers: {
      "content-type": "application/json",
      lang: "ar",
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

/** A tenant token through the normal OTP login (creates the account on its first login). */
export async function ordinaryToken(phone: string): Promise<{ token: string; id: string }> {
  const sent = await api("", "POST", "ordinaries/login", { phone, type_message: "sms" });
  expect([200, 201], JSON.stringify(sent.body)).toContain(sent.status);
  const checked = await api("", "POST", "ordinaries/checkCode", { phone, code: OTP });
  const token = (checked.body?.data as { access_token?: string } | undefined)?.access_token;
  expect(token, JSON.stringify(checked.body)).toBeTruthy();
  return { token: String(token), id: subOf(String(token)) };
}

/** The user sign-in form with OTP 0000, landing on `nextPath` (path + query). */
export async function signInUser(page: Page, phone: string, nextPath: string) {
  await page.goto(`/ar/login/user?next=${encodeURIComponent(nextPath)}`);
  await page.locator("#phone").fill(phone);
  await page.getByRole("button", { name: "أرسل الرمز" }).click();
  await page.locator("#code").fill(OTP);
  await page.getByRole("button", { name: "تحقق ودخول" }).click();
  const [pathname, search = ""] = nextPath.split("?");
  await page.waitForURL((url) => url.pathname === pathname && url.search === (search ? `?${search}` : ""));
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

/** `1,234.5 SAR` / `-10 SAR` -> 1234.5 / -10 (Latin or Arabic-Indic digits). */
export function amountOf(text: string): number {
  const latin = text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/٫/g, ".")
    .replace(/[٬،]/g, ",")
    .replace(/[‎‏؜]/g, "");
  const match = /[-−]?\d[\d,]*(\.\d+)?/.exec(latin);
  expect(match, `no amount in "${text}"`).not.toBeNull();
  return Number(match![0].replace(/,/g, "").replace("−", "-"));
}

/* ---------- dates (app time zone Asia/Riyadh, UTC+3) ---------- */

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Today in the app time zone, `YYYY-MM-DD`. */
export const localToday = () => new Date(Date.now() + 3 * HOUR_MS).toISOString().slice(0, 10);
/** `YYYY-MM-DD` plus `n` days. */
export const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
/** UTC instant of a local (UTC+3) `YYYY-MM-DD HH:mm`. */
export const localInstant = (day: string, time = "00:00") =>
  new Date(Date.parse(`${day}T${time}:00Z`) - 3 * HOUR_MS);
/** A date `ms` milliseconds ago. */
export const ago = (ms: number) => new Date(Date.now() - ms);
export const MINUTE = 60_000;
export const HOUR = HOUR_MS;
export const DAY = DAY_MS;

/** The backend allows 60 requests a minute per client: wait for a fresh minute (no page yet). */
export const freshBudget = () => new Promise((resolve) => setTimeout(resolve, 61_000));

/**
 * `page` in a context that records its own video. Scenarios after the first wait for a fresh API
 * minute before the page opens, so the video starts with the scenario, not with the wait.
 * `viewport` per test via `test.use({ viewport })` is honoured.
 */
export const test = base.extend<{ page: Page }>({
  page: async ({ browser, viewport }, use, testInfo) => {
    if (!/^1\./.test(testInfo.title)) await freshBudget();
    const name = testInfo.title.split(" ")[0]?.replace(/\W/g, "") || "scenario";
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
