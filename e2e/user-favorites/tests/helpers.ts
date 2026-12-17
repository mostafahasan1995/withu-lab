import { expect, test as base, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/** Shared pieces of the «المفضلة» scenarios (the same helpers as e2e/unit-host-reviews). */

export const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
export const OTP = process.env.OTP_FIXED_CODE ?? "0000";
export const SHOTS = path.resolve(__dirname, "..", "shots");
export const VIDEOS = path.resolve(__dirname, "..", "videos");

/** Saudi mobiles as typed (05 + 6 digits of the run + 2), unique per run. */
const STAMP = String(Date.now()).slice(-6);
export const mobile = (suffix: string) => `05${STAMP}${suffix.padStart(2, "0")}`;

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

/* ---------- API ---------- */

export async function api(
  token: string,
  method: string,
  route: string,
  body?: unknown,
  lang: "ar" | "en" = "ar",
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
  const json = (await res.json().catch(() => null)) as {
    data?: unknown;
    message?: string;
    errors?: Record<string, string[]>;
  } | null;
  return { status: res.status, body: json };
}

const subOf = (token: string) =>
  String(
    (JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()) as { sub: string })
      .sub,
  );

export type Account = { phone: string; token: string; id: string };

/** A business account through the normal OTP login (created on its first login). */
export async function businessAccount(phone: string): Promise<Account> {
  const sent = await api("", "POST", "business/login", { phone, type_message: "sms" });
  expect(sent.status, JSON.stringify(sent.body)).toBe(200);
  const checked = await api("", "POST", "business/checkCode", { phone, code: OTP });
  expect(checked.status, JSON.stringify(checked.body)).toBe(202);
  const token = String((checked.body?.data as { access_token: string }).access_token);
  return { phone, token, id: subOf(token) };
}

/** A guest (ordinary) account through the normal OTP login (created on its first login). */
export async function guestAccount(phone: string): Promise<Account> {
  const sent = await api("", "POST", "ordinaries/login", { phone, type_message: "sms" });
  expect([200, 201], JSON.stringify(sent.body)).toContain(sent.status);
  const checked = await api("", "POST", "ordinaries/checkCode", { phone, code: OTP });
  const token = (checked.body?.data as { access_token?: string } | undefined)?.access_token;
  expect(token, JSON.stringify(checked.body)).toBeTruthy();
  return { phone, token: String(token), id: subOf(String(token)) };
}

/* ---------- browser ---------- */

const LOGIN = {
  ar: { send: "أرسل الرمز", verify: "تحقق ودخول" },
  en: { send: "Send code", verify: "Verify and sign in" },
};

/** On the user sign-in form already: phone, OTP 0000, then wait for `nextPath`. */
export async function finishSignIn(
  page: Page,
  phone: string,
  nextPath: string,
  locale: "ar" | "en" = "ar",
) {
  await page.locator("#phone").fill(phone);
  await page.getByRole("button", { name: LOGIN[locale].send }).click();
  await page.locator("#code").fill(OTP);
  await page.getByRole("button", { name: LOGIN[locale].verify }).click();
  const [pathname] = nextPath.split("?");
  await page.waitForURL((url) => url.pathname === pathname);
}

/** The user sign-in form with OTP 0000, landing on `nextPath`. */
export async function signIn(page: Page, phone: string, nextPath: string, locale: "ar" | "en" = "ar") {
  await page.goto(`/${locale}/login/user?next=${encodeURIComponent(nextPath)}`);
  await finishSignIn(page, phone, nextPath, locale);
}

let shot = 0;
/** `NN-<name>.png` (full page by default) after a short pause, so the video shows the state too. */
export async function snap(page: Page, name: string, fullPage = true) {
  shot += 1;
  await page.waitForTimeout(400);
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage,
  });
}

/** `NN-<name>.png` of one element. */
export async function snapOf(locator: Locator, name: string) {
  shot += 1;
  await locator.page().waitForTimeout(400);
  await locator.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
  });
}

/** The API allows 60 anonymous requests a minute per client: wait for a fresh minute. */
export const freshBudget = () => new Promise((resolve) => setTimeout(resolve, 61_000));

/**
 * `page` in a context of its own that records its own video, in the locale and viewport of the
 * test (`test.use({ locale, viewport })`). Scenarios after the first wait for a fresh API minute
 * before the page opens, so the video starts with the scenario.
 */
export const test = base.extend<{ page: Page }>({
  page: async ({ browser, viewport, locale }, use, testInfo) => {
    if (!/^1\./.test(testInfo.title)) await freshBudget();
    const name = testInfo.title.split(" ")[0]?.replace(/\W/g, "") || "scenario";
    const size = viewport ?? { width: 1440, height: 900 };
    const context = await browser.newContext({
      locale: locale ?? "ar-SA",
      timezoneId: "Asia/Riyadh",
      viewport: size,
      recordVideo: { dir: path.join(VIDEOS, `scenario-${name}`), size },
    });
    const page = await context.newPage();
    await use(page);
    await context.close();
  },
});
