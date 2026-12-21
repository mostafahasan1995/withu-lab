import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business customer payments page (design A16) against the real backend and web app, in Arabic:
 * 1. المدفوعات list: the owner's receipt vouchers (seeded straight into `financial_bonds` +
 *    `electronic_invoices`), the readable #ref, payer, phone, amounts, method label, status badge
 *    (مدفوع جزئياً / مدفوعة بالكامل), booking date; every figure checked against the DB. A second
 *    owner's payment never shows. Search narrows the list.
 * 2. Payment details: the summary card (amount paid, remaining, status, progress), the data card
 *    (payer, description, copyable transfer reference, booking date, method, phone) — checked
 *    against the DB — plus copy-to-clipboard and the "download notification" (print) button.
 *
 * The customer-payments endpoint only READS financial_bonds (+ its linked e-invoice and the
 * customer's phone), so the scenarios seed those rows directly and assert the UI == DB.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
const PHONE = `05${STAMP}11`;
const OTHER_PHONE = `05${STAMP}22`;
const PAYMENTS = "/ar/business/finance/payments";

/** Old PHP class name kept in `financial_bonds.destination_type`. */
const BUSINESS_TENANT_TYPE = "App\\Models\\Authentication\\BusinessTenant";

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

/** A customer of the owner (for the phone and the voucher destination). */
async function seedCustomer(userId: string, name: string, phone: string) {
  return one(
    `INSERT INTO business_tenants (id, user_id, username, phone, type, updated_at)
       VALUES (gen_random_uuid(), $1::uuid, $2, $3, 'individual', now()) RETURNING id`,
    [userId, name, phone],
  );
}

/** A sales invoice with a paid part / remaining balance and a payment method. */
async function seedInvoice(opts: {
  from: string;
  to: string;
  status: string;
  paid: string;
  remaining: string;
  method: string;
  phone: string;
  date: string;
}) {
  return one(
    `INSERT INTO electronic_invoices
       (id, invoice_type, supply_date, date, status, client_name, client_phone,
        partial_payment, remaining_balance, "from", "to", payment_methods, updated_at)
     VALUES (gen_random_uuid(), 'tax', $1::date, $1::date, $2, $3, $4,
             $5, $6, $7::uuid, $8::uuid, $9::jsonb, now())
     RETURNING id`,
    [
      opts.date,
      opts.status,
      "عميل",
      opts.phone,
      opts.paid,
      opts.remaining,
      opts.from,
      opts.to,
      JSON.stringify([{ name: opts.method, amount: opts.paid, bank_id: null }]),
    ],
  );
}

/** A receipt voucher (customer payment). */
async function seedBond(opts: {
  userId: string;
  tenantId: string;
  name: string;
  amount: string;
  description: string;
  date: string;
  reference?: string | null;
  invoiceId?: string | null;
}) {
  return one(
    `INSERT INTO financial_bonds
       (id, destination_id, destination_type, destination_name, user_id, bond_type,
        description, date, amount, transfer_reference, electronic_invoice_id, updated_at)
     VALUES (gen_random_uuid(), $1::uuid, $2, $3, $4::uuid, 'catch',
             $5, $6::date, $7, $8, $9::uuid, now())
     RETURNING id, unique_id`,
    [
      opts.tenantId,
      BUSINESS_TENANT_TYPE,
      opts.name,
      opts.userId,
      opts.description,
      opts.date,
      opts.amount,
      opts.reference ?? null,
      opts.invoiceId ?? null,
    ],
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

// Ids shared between the two serial tests.
let partialBondId = "";
let partialRef = "";
let paidBondId = "";

test.describe.serial("customer payments", () => {
  test("1. list: rows match the DB, scoping, status badge, search", async ({ page }) => {
    // Sign in first so we know the owner id to seed against.
    await login(page, PAYMENTS);
    ownerId = subOf(token);

    // A second owner's payment, which must never show for our owner.
    const otherToken = await businessToken(OTHER_PHONE);
    const otherOwnerId = subOf(otherToken);
    const otherTenant = await seedCustomer(otherOwnerId, "زبون آخر", "0500000000");
    await seedBond({
      userId: otherOwnerId,
      tenantId: String(otherTenant.id),
      name: "زبون آخر",
      amount: "99.00",
      description: "دفعة خاصة بمالك آخر",
      date: "2026-04-23",
    });

    // Our owner's two payments: one partially paid (linked invoice), one paid in full (no invoice).
    const salim = await seedCustomer(ownerId, "سالم السالم", "+966 55 214 4578");
    const nora = await seedCustomer(ownerId, "نورة", "0551112233");
    const invoice = await seedInvoice({
      from: ownerId,
      to: String(salim.id),
      status: "partiallyPaid",
      paid: "10.00",
      remaining: "35.24",
      method: "Bank",
      phone: "+966 55 214 4578",
      date: "2026-04-23",
    });
    const partial = await seedBond({
      userId: ownerId,
      tenantId: String(salim.id),
      name: "سالم السالم",
      amount: "10.00",
      description: "تسديد دفعة للعميل وائل الديري بقيمة 200 ريال سعودي",
      date: "2026-04-23",
      reference: "121212",
      invoiceId: String(invoice.id),
    });
    partialBondId = String(partial.id);
    partialRef = String(partial.unique_id);
    const paid = await seedBond({
      userId: ownerId,
      tenantId: String(nora.id),
      name: "نورة",
      amount: "20.00",
      description: "دفعة كاملة",
      date: "2026-05-01",
    });
    paidBondId = String(paid.id);

    await page.goto(PAYMENTS);
    await expect(page.locator("h1")).toHaveText("المدفوعات");
    await expect(page.locator("[data-payments-total]")).toHaveText("2 مدفوعات");
    await expect(page.locator("[data-payments-shown]")).toHaveText("عرض 2 من أصل 2 مدفوعات");
    await expect(tableRows(page)).toHaveCount(2);
    // The other owner's payment is absent.
    await expect(page.getByText("دفعة خاصة بمالك آخر")).toHaveCount(0);

    // The partially-paid row, every figure checked against the DB.
    const dbPartial = await one(
      `SELECT fb.unique_id, fb.destination_name, fb.amount, fb.date,
              ei.remaining_balance, ei.status, ei.client_phone
         FROM financial_bonds fb
         JOIN electronic_invoices ei ON ei.id = fb.electronic_invoice_id
        WHERE fb.id = $1`,
      [partialBondId],
    );
    const r = row(page, partialBondId);
    await expect(r).toContainText(String(dbPartial.unique_id));
    await expect(r).toContainText("سالم السالم");
    await expect(r).toContainText("+966 55 214 4578");
    await expect(r.locator('[data-cell="amountPaid"]')).toContainText("10.00 SAR");
    await expect(r.locator('[data-cell="remaining"]')).toContainText("35.24 SAR");
    await expect(r.locator('[data-cell="method"]')).toHaveText("تحويل بنكي");
    await expect(r.locator('[data-cell="status"] [data-status]')).toHaveText("مدفوع جزئياً");
    await expect(r.locator('[data-cell="bookingDate"]')).toContainText("2026-04-23");
    expect(Number(dbPartial.amount)).toBeCloseTo(10, 2);
    expect(Number(dbPartial.remaining_balance)).toBeCloseTo(35.24, 2);
    expect(String(dbPartial.status)).toBe("partiallyPaid");

    // The paid-in-full row (no invoice): remaining 0, full badge.
    const rp = row(page, paidBondId);
    await expect(rp.locator('[data-cell="amountPaid"]')).toContainText("20.00 SAR");
    await expect(rp.locator('[data-cell="remaining"]')).toContainText("0.00 SAR");
    await expect(rp.locator('[data-cell="status"] [data-status]')).toHaveText("مدفوعة بالكامل");
    await snap(page, "payments-list");

    // Search narrows to the matching payer; the other row drops out.
    await page.locator("#payments-search").fill("سالم");
    await page.locator("#payments-search").press("Enter");
    await expect(page).toHaveURL(/search=/);
    await expect(tableRows(page)).toHaveCount(1);
    await expect(row(page, partialBondId)).toBeVisible();
    await expect(row(page, paidBondId)).toHaveCount(0);
    await snap(page, "payments-search");
  });

  test("2. details: figures, copy reference, download receipt", async ({ page }) => {
    await login(page, PAYMENTS);

    // Open the partially-paid payment from its row.
    await page.goto(PAYMENTS);
    await row(page, partialBondId).locator(`[data-view="${partialBondId}"]`).click();
    await page.waitForURL(new RegExp(`/payments/${partialBondId}$`));

    const db = await one(
      `SELECT fb.destination_name, fb.description, fb.transfer_reference, fb.date, fb.amount,
              ei.remaining_balance, ei.status, ei.client_phone
         FROM financial_bonds fb
         JOIN electronic_invoices ei ON ei.id = fb.electronic_invoice_id
        WHERE fb.id = $1`,
      [partialBondId],
    );
    // The on-screen cards (the print receipt duplicates these fields but is hidden).
    const view = page.locator("[data-cards]");
    await expect(page.locator("[data-amount-paid]")).toContainText("10.00 SAR");
    await expect(page.locator("[data-remaining]")).toContainText("35.24 SAR");
    await expect(page.locator('[data-page="payment-details"] [data-status]')).toHaveText(
      "مدفوع جزئياً",
    );
    await expect(view.getByText("سالم السالم")).toBeVisible();
    await expect(view.getByText(String(db.description))).toBeVisible();
    await expect(view.getByText("+966 55 214 4578")).toBeVisible();
    await expect(view.getByText("تحويل بنكي")).toBeVisible();
    // Booking date shown as DD-MM-YYYY on the details page.
    await expect(view.getByText("23-04-2026")).toBeVisible();
    // The copyable transfer reference.
    await expect(page.locator("[data-copy-reference]")).toBeVisible();
    await expect(view.getByText(String(db.transfer_reference))).toBeVisible();
    expect(String(db.transfer_reference)).toBe("121212");
    await snap(page, "payment-details");

    // Copy the reference to the clipboard.
    await page.locator("[data-copy-reference]").click();
    await expect(page.locator("[data-copied]")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("121212");

    // "تحميل الإشعار": the receipt region holds the figures and the button prints it.
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => {
        (window as unknown as { printed: number }).printed += 1;
      };
    });
    const receipt = page.locator("[data-receipt]");
    await expect(receipt).toContainText("سالم السالم");
    await expect(receipt).toContainText("10.00 SAR");
    await expect(receipt).toContainText("121212");
    await page.locator("[data-download-receipt]").click();
    expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
    await snap(page, "payment-receipt");

    // The paid-in-full payment: remaining 0, full badge.
    await page.goto(`${PAYMENTS}/${paidBondId}`);
    await expect(page.locator("[data-amount-paid]")).toContainText("20.00 SAR");
    await expect(page.locator("[data-remaining]")).toContainText("0.00 SAR");
    await expect(page.locator('[data-page="payment-details"] [data-status]')).toHaveText(
      "مدفوعة بالكامل",
    );
    await snap(page, "payment-details-paid");
  });
});
