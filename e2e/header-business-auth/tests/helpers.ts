import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/** Shared pieces of the header and business flow scenarios. */

export const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
export const OTP = process.env.OTP_FIXED_CODE ?? "0000";
/** The backend's output (the log SMS provider writes `[sms|whatsapp] to <phone>: <text>`). */
export const API_LOG = process.env.API_LOG ?? "/tmp/api.log";
export const SHOTS = path.resolve(__dirname, "..", "shots");
export const VIDEOS = path.resolve(__dirname, "..", "videos");

/** Saudi mobiles as typed without the 0 (`5` + 7 digits of the run + 1), unique per run. */
const STAMP = String(Date.now()).slice(-7);
export const mobile = (suffix: string) => `5${STAMP}${suffix}`;
/** How the backend stores a business phone. */
export const stored = (typed: string) => `966${typed.replace(/^0/, "")}`;

export type Json = Record<string, unknown>;

/* ---------- database ---------- */

let db: Client | null = null;

export async function openDb() {
  for (const dir of ["b01", "b03-b04"]) mkdirSync(path.join(SHOTS, dir), { recursive: true });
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

/** The business account rows of a phone (as typed), with the sign-up fields. */
export const businessRows = (typed: string) =>
  rows(
    `SELECT id, phone, username, company_name, email, city_id, commercial_registration_no
       FROM users WHERE phone = $1`,
    [stored(typed)],
  );

/* ---------- API ---------- */

export async function api(token: string, method: string, route: string, body?: unknown, lang = "ar") {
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
  const sent = await api("", "POST", "business/login", { phone: `0${phone}`, type_message: "sms" });
  expect(sent.status, JSON.stringify(sent.body)).toBe(200);
  const checked = await api("", "POST", "business/checkCode", { phone: `0${phone}`, code: OTP });
  expect(checked.status, JSON.stringify(checked.body)).toBe(202);
  const token = String((checked.body?.data as { access_token: string }).access_token);
  return { token, id: subOf(token) };
}

/* ---------- the backend log (which channel a code went out on) ---------- */

/** Where the log ends now; `codesSince` reads what came after. */
export const logMark = () => (existsSync(API_LOG) ? statSync(API_LOG).size : 0);

/** `[channel, phone]` of every code the backend sent since `mark`. */
export function codesSince(mark: number): Array<[string, string]> {
  if (!existsSync(API_LOG)) return [];
  const text = readFileSync(API_LOG).subarray(mark).toString("utf8");
  return [...text.matchAll(/\[(sms|whatsapp)\] to (\d+):/g)].map((m) => [m[1]!, m[2]!]);
}

/* ---------- page ---------- */

const counters: Record<string, number> = {};

/** `<area>/NN-<name>.png` (full page by default) after a short pause, so the video shows it too. */
export async function snap(
  page: Page,
  area: "b01" | "b03-b04",
  name: string,
  { full = true, target }: { full?: boolean; target?: Locator } = {},
) {
  await page.waitForTimeout(400);
  counters[area] = (counters[area] ?? 0) + 1;
  const out = path.join(SHOTS, area, `${String(counters[area]).padStart(2, "0")}-${name}.png`);
  if (target) await target.screenshot({ path: out });
  else await page.screenshot({ path: out, fullPage: full });
}

/** The visible one of the header's two pills (desktop row or the phone row). */
export const pill = (page: Page) => page.locator("[data-header-search]:visible");

/** Fills the 4 code boxes one key at a time (the form sends itself when they are full). */
export async function typeCode(page: Page, code: string) {
  const first = page.locator('input[name="code_1"]');
  await first.click();
  await page.keyboard.type(code, { delay: 120 });
}

/** The backend allows 60 requests a minute per client: wait for a fresh minute (no page yet). */
export const freshBudget = () => new Promise((resolve) => setTimeout(resolve, 61_000));

/**
 * `page` in a context that records its own video. Scenarios after the first wait for a fresh API
 * minute before the page opens, so the video starts with the scenario, not with the wait.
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
    // Inline styles are refused by the CSP: what the console reports, with the page it was on.
    page.on("console", (message) => {
      if (/Content Security Policy|Refused to (apply|load|execute)/i.test(message.text())) {
        cspErrors.push({ url: page.url(), text: message.text() });
      }
    });
    await use(page);
    await context.close();
  },
});

/** CSP violations seen by any scenario (checked at the end of each one). */
export const cspErrors: Array<{ url: string; text: string }> = [];

/** Real time passes (the backend's minute between two codes), whatever the page's clock does. */
export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
