import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/** Shared pieces of the business calendar scenarios. */

export const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
export const OTP = process.env.OTP_FIXED_CODE ?? "0000";
export const SHOTS = path.resolve(__dirname, "..", "shots");

/** Saudi mobiles as typed (05 + 7 digits of the run + 1), unique per run. */
const STAMP = String(Date.now()).slice(-7);
export const mobile = (suffix: string) => `05${STAMP}${suffix}`;

export type Json = Record<string, unknown>;

/* ---------- database ---------- */

let db: Client | null = null;

export async function openDb() {
  mkdirSync(SHOTS, { recursive: true });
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

/** A business token through the normal OTP login (creates the account on its first login). */
export async function businessToken(phone: string): Promise<{ token: string; id: string }> {
  const sent = await api("", "POST", "business/login", { phone, type_message: "sms" });
  expect(sent.status, JSON.stringify(sent.body)).toBe(200);
  const checked = await api("", "POST", "business/checkCode", { phone, code: OTP });
  expect(checked.status, JSON.stringify(checked.body)).toBe(202);
  const token = String((checked.body?.data as { access_token: string }).access_token);
  const payload = token.split(".")[1] ?? "";
  const id = String((JSON.parse(Buffer.from(payload, "base64url").toString()) as { sub: string }).sub);
  return { token, id };
}

/** The business sign-in form with OTP 0000, landing on `nextPath`. */
export async function signIn(page: Page, phone: string, nextPath: string) {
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
  await page.waitForURL((url) => url.pathname === nextPath);
}

/**
 * The backend allows 60 requests a minute per account; the browser and the checks share the
 * lessor's account and run much faster than a person, so a busy step starts in a fresh minute.
 */
export const freshMinute = (page: Page) => page.waitForTimeout(61_000);

/* ---------- page ---------- */

let shot = 0;
/** `NN-<name>.png` (full page by default) after a short pause, so the video shows the state too. */
export async function snap(page: Page, name: string, fullPage = true) {
  shot += 1;
  await page.waitForTimeout(250);
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage,
  });
}
/** An element's box in page coordinates (not the viewport's). */
const pageBox = (locator: Locator) =>
  locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + window.scrollX, y: r.y + window.scrollY, width: r.width, height: r.height };
  });

/**
 * `NN-<name>.png` of one element (or from its top to the bottom of `until`), cut out of a full
 * page shot, so the sticky dashboard header never covers it.
 */
export async function snapOf(locator: Locator, name: string, until?: Locator) {
  shot += 1;
  const page = locator.page();
  await page.waitForTimeout(250);
  const box = await pageBox(locator);
  const end = until ? await pageBox(until) : box;
  const pad = 8;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: true,
    clip: {
      x: Math.max(0, box.x - pad),
      y: Math.max(0, box.y - pad),
      width: box.width + 2 * pad,
      height: end.y + end.height - box.y + 2 * pad,
    },
  });
}

/** `1,234.5 ر.س` / `9,200` -> 1234.5. */
export function amountOf(text: string): number {
  const match = /-?\d[\d,]*(\.\d+)?/.exec(text.replace(/\s/g, " "));
  expect(match, `no amount in "${text}"`).not.toBeNull();
  return Number(match![0].replace(/,/g, ""));
}

/** The computed colour of a CSS colour value (e.g. `var(--success)`) in this page. */
export function colourOf(page: Page, value: string) {
  return page.evaluate((v) => {
    const probe = document.createElement("span");
    probe.style.color = v;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, value);
}

export const today = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};
export const ymd = (d: Date) => d.toISOString().slice(0, 10);
export const plusDays = (n: number) => ymd(new Date(today().getTime() + n * 86_400_000));

/* ---------- calendar ---------- */

const HOUR_MS = 3_600_000;
/** Today in the app time zone (Asia/Riyadh, UTC+3), `YYYY-MM-DD`. */
export const localToday = () => new Date(Date.now() + 3 * HOUR_MS).toISOString().slice(0, 10);
/** `YYYY-MM-DD` plus `n` days. */
export const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** `YYYY-MM` moved by `delta` months. */
export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export const weekdayOf = (day: string) => WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];
/** "نوفمبر 2026" / "November 2026", as the page writes the month. */
export const monthTitle = (month: string, locale: "ar" | "en") =>
  new Intl.DateTimeFormat(locale === "ar" ? "ar-u-ca-gregory-nu-latn" : "en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.parse(`${month}-01T00:00:00Z`));

/** A tenant token through the normal OTP login. */
export async function ordinaryToken(phone: string): Promise<string> {
  const sent = await api("", "POST", "ordinaries/login", { phone, type_message: "sms" });
  expect([200, 201], JSON.stringify(sent.body)).toContain(sent.status);
  const checked = await api("", "POST", "ordinaries/checkCode", { phone, code: OTP });
  const access = (checked.body?.data as { access_token?: string } | undefined)?.access_token;
  expect(access, JSON.stringify(checked.body)).toBeTruthy();
  return String(access);
}

/** Videos of the scenarios (one per test, recorded after the API budget wait). */
export const VIDEOS = path.resolve(__dirname, "..", "videos");

/** The backend allows 60 requests a minute per account: wait for a fresh minute (no page yet). */
export const freshBudget = () => new Promise((resolve) => setTimeout(resolve, 61_000));

/**
 * `page` in a context that records its own video: scenarios after the first wait for a fresh
 * API minute before the page opens, so the video starts with the scenario, not with the wait.
 */
export const test = base.extend<{ page: Page }>({
  page: async ({ browser }, use, testInfo) => {
    if (!/^1\./.test(testInfo.title)) await freshBudget();
    const name = testInfo.title.slice(0, 2).replace(/\W/g, "") || "scenario";
    const context = await browser.newContext({
      locale: "ar-SA",
      timezoneId: "Asia/Riyadh",
      viewport: { width: 1440, height: 900 },
      recordVideo: { dir: path.join(VIDEOS, `scenario-${name}`), size: { width: 1440, height: 900 } },
    });
    const page = await context.newPage();
    await use(page);
    await context.close();
  },
});
