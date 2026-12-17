import { expect, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/** Shared pieces of the booking requests (job 1) and reception booking v2 scenarios. */

export const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
export const OTP = process.env.OTP_FIXED_CODE ?? "0000";
/** The fake gateway's webhook secret of back/.env.ci.example. */
const WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET ?? "ci-fake-payment-webhook-secret";
/** The backend (built, with its .env) whose unpaid job the deadline scenario runs. */
const BACK_DIR = path.resolve(process.env.BACK_DIR ?? path.join(__dirname, "..", "..", "..", "back"));
/** Screenshots and videos of each spec in their own folder (`useShots`; job 1's by default). */
export let SHOTS = path.resolve(__dirname, "..", "shots", "booking-requests");
export let VIDEOS = path.resolve(__dirname, "..", "videos", "booking-requests");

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

/** A tenant account through the normal OTP login (created on its first login). */
export async function guestAccount(phone: string): Promise<Account> {
  const sent = await api("", "POST", "ordinaries/login", { phone, type_message: "sms" });
  expect([200, 201], JSON.stringify(sent.body)).toContain(sent.status);
  const checked = await api("", "POST", "ordinaries/checkCode", { phone, code: OTP });
  const token = (checked.body?.data as { access_token?: string } | undefined)?.access_token;
  expect(token, JSON.stringify(checked.body)).toBeTruthy();
  return { phone, token: String(token), id: subOf(String(token)) };
}

/**
 * The guest asks for `nights` nights from `from` on a unit that books on request (quote, then
 * `add` with nothing paid now, as the web checkout's "طلب حجز" does): a `pending` booking.
 */
export async function requestStay(guest: Account, unitId: string, from: string, nights = 3) {
  const quote = await api(guest.token, "POST", "ordinaries/reservation/CalculateTheReservationPrice", {
    reservation_source: "with_u",
    status: "day",
    unit_ids: [unitId],
    additional_services: [],
    from,
    to: addDays(from, nights),
    escorts: 2,
    escorts_child: 0,
  });
  expect(quote.status, JSON.stringify(quote.body)).toBe(200);
  const snapshot = String((quote.body?.data as Json).reservation_price_id);
  const added = await api(guest.token, "POST", "ordinaries/reservation/add", {
    reservationPrice_id: snapshot,
    escorts: 2,
    escorts_child: 0,
    received_amount_tenant: 0,
  });
  expect(added.status, JSON.stringify(added.body)).toBe(201);
  const data = added.body?.data as Json;
  expect(data.status).toBe("pending");
  return String(data.id);
}

/** The owner accepts through the business API (the GET that changes state). */
export async function acceptByApi(owner: Account, id: string) {
  const res = await api(owner.token, "GET", `business/reservation/accept/${id}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

/** The reservation row as the database has it. */
export const reservation = (id: string) =>
  one(
    `SELECT status, received_amount, remaining_amount, final_price, payment_due_at, refused_at,
       refusal_reason, price_calculation_details->>'partial_amount' AS partial
     FROM reservations WHERE id = $1`,
    [id],
  );

/**
 * Runs the backend's unpaid job once (what the API runs every 15 minutes), with the backend's own
 * code and .env, in a separate process: `{ cancelled }`.
 */
export function runUnpaidJob(): { cancelled: number } {
  const out = execFileSync(process.execPath, [path.join(__dirname, "unpaid-job.cjs")], {
    env: { ...process.env, BACK_DIR },
    timeout: 120_000,
    encoding: "utf8",
  });
  const line = out.trim().split("\n").pop() ?? "{}";
  return JSON.parse(line) as { cancelled: number };
}

/* ---------- browser ---------- */

/** A page in its own context (its own session) that records its own video. */
export async function newPage(
  browser: Browser,
  name: string,
  options: { viewport?: { width: number; height: number }; locale?: "ar" | "en" } = {},
): Promise<Page> {
  const size = options.viewport ?? { width: 1440, height: 900 };
  const context: BrowserContext = await browser.newContext({
    locale: options.locale === "en" ? "en-US" : "ar-SA",
    timezoneId: "Asia/Riyadh",
    viewport: size,
    recordVideo: { dir: path.join(VIDEOS, name), size },
  });
  return context.newPage();
}

const LOGIN = {
  ar: { send: "أرسل الرمز", verify: "تحقق ودخول" },
  en: { send: "Send code", verify: "Verify and sign in" },
};

/** The sign-in form (user or business) with OTP 0000, landing on `nextPath` (path + query). */
export async function signIn(
  page: Page,
  kind: "user" | "business",
  phone: string,
  nextPath: string,
  locale: "ar" | "en" = "ar",
) {
  await page.goto(`/${locale}/login/${kind}?next=${encodeURIComponent(nextPath)}`);
  if (kind === "business") {
    // header-business-auth (B03-B04): an account without a profile gets the sign-up form first, so
    // name it (an existing name is kept); then phone, SMS and the four code boxes (sent when full).
    await rows("UPDATE users SET username = COALESCE(NULLIF(username, ''), $2) WHERE phone = $1", [
      `966${phone.replace(/^0/, "")}`,
      `e2e ${phone}`,
    ]);
    await page.locator("#business-phone").fill(phone);
    await page.locator('[data-send="sms"]').click();
    await page.locator('input[name="code_1"]').click();
    await page.keyboard.type(OTP, { delay: 120 });
  } else {
    await page.locator("#phone").fill(phone);
    await page.getByRole("button", { name: LOGIN[locale].send }).click();
    await page.locator("#code").fill(OTP);
    await page.getByRole("button", { name: LOGIN[locale].verify }).click();
  }
  const [pathname] = nextPath.split("?");
  await page.waitForURL((url) => url.pathname === pathname);
}

/* ---------- the fake payment provider ---------- */

/**
 * The fake gateway's checkout page (https://pay.fake.local/checkout/<id>?ref=&return_url=) does
 * not exist: the browser gets this stand-in, with the provider payment id and a link back to the
 * return URL the backend gave the provider.
 */
export async function fakeGateway(page: Page) {
  await page.context().route("https://pay.fake.local/**", async (route) => {
    const url = new URL(route.request().url());
    const back = url.searchParams.get("return_url") ?? "";
    const id = url.pathname.split("/").pop() ?? "";
    await route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>بوابة الدفع التجريبية</title></head>
<body style="font-family:sans-serif;background:#f4f2fb;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0">
<main style="background:#fff;border-radius:16px;padding:32px;width:420px;box-shadow:0 8px 24px #0002;text-align:center">
<h1 style="font-size:20px">بوابة الدفع التجريبية (Fake)</h1>
<p data-provider-id="${id}" style="color:#666;font-size:13px">${id}</p>
<p style="color:#666;font-size:13px">صفحة اختبار تقوم مقام مزوّد الدفع. الاختبار يرسل إشعار المزوّد الموقّع ثم يعود للموقع.</p>
<a id="back" href="${back.replace(/"/g, "&quot;")}" style="display:inline-block;margin-top:16px;background:#5b3fa0;color:#fff;padding:12px 24px;border-radius:10px;text-decoration:none">العودة إلى With U</a>
</main></body></html>`,
    });
  });
}

/** Waits for the provider's page; its payment id and the return URL (with the booking's ids). */
export async function atGateway(page: Page) {
  await page.waitForURL(/^https:\/\/pay\.fake\.local\/checkout\//);
  const url = new URL(page.url());
  const back = new URL(url.searchParams.get("return_url") ?? "");
  return {
    providerId: url.pathname.split("/").pop() ?? "",
    back,
    reservationId: back.searchParams.get("reservation_id") ?? "",
    paymentId: back.searchParams.get("payment_id") ?? "",
  };
}

/** What the provider tells the backend: a webhook signed like the fake gateway expects. */
export async function providerSays(
  providerId: string,
  status: "paid" | "failed" | "cancelled",
  extra: Json = {},
) {
  const body = JSON.stringify({ provider_payment_id: providerId, status, ...extra });
  const res = await fetch(`${API}/api/v1/payments/webhook`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-fake-signature": createHmac("sha256", WEBHOOK_SECRET).update(body).digest("hex"),
    },
    body,
  });
  expect(res.status, await res.clone().text()).toBe(200);
}

/* ---------- screenshots ---------- */

let shot = 0;

/** The spec's own screenshot and video folders (`shots/<name>`, `videos/<name>`), numbered from 01. */
export function useShots(name: string) {
  SHOTS = path.resolve(__dirname, "..", "shots", name);
  VIDEOS = path.resolve(__dirname, "..", "videos", name);
  mkdirSync(SHOTS, { recursive: true });
  shot = 0;
}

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

/* ---------- dates (app time zone Asia/Riyadh, UTC+3) ---------- */

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Today in the app time zone, `YYYY-MM-DD`. */
export const localToday = () => new Date(Date.now() + 3 * HOUR_MS).toISOString().slice(0, 10);
/** `YYYY-MM-DD` plus `n` days. */
export const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
