import { expect, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/** Shared by desktop.spec.ts and phone.spec.ts. */

export const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
export const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

/**
 * Saudi mobiles as typed (05 + 8 digits), unique per run. The API stores business phones as
 * 9665..., ordinary phones as typed.
 */
const STAMP = String(Date.now()).slice(-6);
export const mobile = (suffix: string) => `05${STAMP}${suffix}`;
export const stored = (phone: string) => `966${phone.slice(1)}`;
export const stamp = STAMP;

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

/** The business account row of a phone (as typed), with the sign-up fields. */
export const businessRow = (phone: string) =>
  one(
    `SELECT id, phone, username, company_name, email, city_id, commercial_registration_no,
            status_account, deleted_at, updated_at
       FROM users WHERE phone = $1`,
    [stored(phone)],
  );

/** Two cities to choose (a fresh database has none); returns their ids by Arabic name. */
export async function seedCities(): Promise<Record<string, string>> {
  const ids: Record<string, string> = {};
  for (const [name, en] of [
    ["الرياض", "Riyadh"],
    ["جدة", "Jeddah"],
  ] as const) {
    const found =
      (await rows(`SELECT id FROM cities WHERE name = $1 AND deleted_at IS NULL LIMIT 1`, [name]))[0] ??
      (await one(
        `INSERT INTO cities (id, name, name_en, updated_at) VALUES (gen_random_uuid(), $1, $2, now()) RETURNING id`,
        [name, en],
      ));
    ids[name] = String(found.id);
  }
  // The cached translated city list (if any) must not hide the new cities.
  await rows(`DELETE FROM temp_data WHERE key LIKE 'Cities.%'`);
  return ids;
}

/* ---------- backend ---------- */

export async function api(method: string, route: string, body?: unknown, bearer = "") {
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

/** A business token through the normal OTP login (business/login + checkCode with 0000). */
export async function businessToken(phone: string): Promise<string> {
  const sent = await api("POST", "business/login", { phone, type_message: "sms" });
  expect(sent.status).toBe(200);
  const checked = await api("POST", "business/checkCode", { phone, code: OTP });
  expect(checked.status).toBe(202);
  return String((checked.body?.data as { access_token: string }).access_token);
}

/* ---------- page ---------- */

const counters: Record<string, number> = {};

/** Screenshot `NN-<prefix>-<name>.png` after a short pause (so the video shows the state). */
export async function snap(
  page: Page,
  prefix: string,
  name: string,
  { full = true, target }: { full?: boolean; target?: Locator } = {},
) {
  await page.waitForTimeout(600);
  counters[prefix] = (counters[prefix] ?? 0) + 1;
  const out = path.join(SHOTS, `${prefix}-${String(counters[prefix]).padStart(2, "0")}-${name}.png`);
  if (target) await target.screenshot({ path: out });
  else await page.screenshot({ path: out, fullPage: full });
}

/** Content-Security-Policy violations reported in the console (inline styles are refused). */
export function watchCsp(page: Page) {
  const violations: string[] = [];
  page.on("console", (msg) => {
    if (/Content Security Policy|Refused to (apply|load|execute)/i.test(msg.text())) {
      violations.push(msg.text());
    }
  });
  return violations;
}

export const signInButton = (page: Page) => page.locator("header [data-sign-in-menu] > button");
export const signInMenu = (page: Page) => page.locator('header [data-sign-in-menu] [role="menu"]');
export const authCard = (page: Page, form: string) => page.locator(`[data-auth-form="${form}"]`);
export const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });

/** The phone step and the code step of a sign-in form, ending on `landing`. */
export async function signInByPhone(page: Page, phone: string, landing: string, prefix?: string) {
  await page.locator("#phone").fill(phone);
  await page.getByRole("button", { name: "أرسل الرمز" }).click();
  await expect(page.getByText(`أرسلنا رمزًا من 4 أرقام إلى`)).toBeVisible();
  await page.locator("#code").fill(OTP);
  if (prefix) await snap(page, prefix, "code-step");
  await page.getByRole("button", { name: "تحقق ودخول" }).click();
  await page.waitForURL((url) => url.pathname === landing);
}

export type SignupInput = {
  fullName: string;
  establishment: string;
  phone: string;
  email: string;
  city: string;
  cr?: string;
  channel?: "sms" | "whatsapp";
};

/** Fills the sign-up fields (the city by its shown name). */
export async function fillSignup(page: Page, input: SignupInput) {
  await page.locator("#signup-fullName").fill(input.fullName);
  await page.locator("#signup-establishment").fill(input.establishment);
  await page.locator("#signup-phone").fill(input.phone);
  await page.locator("#signup-email").fill(input.email);
  await page.locator("#signup-city").selectOption({ label: input.city });
  await page.locator("#signup-cr").fill(input.cr ?? "");
  if (input.channel === "whatsapp") await page.getByLabel("واتساب").check();
}

export const sendSignupCode = (page: Page) =>
  page.getByRole("button", { name: "أرسل رمز التحقق" }).click();
export const fieldError = (page: Page, field: string) =>
  page.locator(`[data-field-error="${field}"]`);
