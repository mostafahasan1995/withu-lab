import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business stock-count screen (A28 "الجرد") against the real backend and web app, in Arabic.
 * A single serial scenario proves the whole flow:
 *
 * Setup (API + direct SQL, mirroring the A19 template): a fresh business account, a city, a
 * warehouse, two products (A: purchase 35, B: purchase 45) whose system stock is set to 42 and 25
 * by SQL, and three chart-of-accounts rows for the owner (an `inventory` account the approval
 * resolves, plus a surplus-revenue and a shortage-cost account the form picks).
 *
 * 1. The list (/ar/business/inventory/stocking): h1 "الجرد" and the add button.
 * 2. The create form (/new): pick the warehouse, count product A as 10 (system 42 → diff -32, a
 *    shortage), pick the two accounts, attach an image and "حفظ كمسودة". Redirect to the list
 *    with ?notice=draft.
 * 3. The DRAFT is verified in the database: the row is is_draft=true, product A's count is STILL
 *    42 (no adjust yet) and no journal was posted for the count.
 * 4. The detail page: h1 "تفاصيل الجرد", the مسودة badge and the "اعتماد" button.
 * 5. "اعتماد" approves it; redirect to the list with ?notice=approved and the معتمد badge.
 * 6. The APPROVAL is verified in the database + the API: product A's count is now 10, a balanced
 *    journal (source_type App\Models\ERP\Warehouse\Stocking) was posted with the shortage cost
 *    account debited 32*35 = 1120.00 and the inventory account credited the same, and GET
 *    stocking/:id returns is_draft=false.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
const PHONE = `05${STAMP}28`;
const LIST = "/ar/business/inventory/stocking";
const NEW = `${LIST}/new`;
const STOCKING_API = "business/ERP/Inventory/stocking";
const STOCKING_SOURCE_TYPE = "App\\Models\\ERP\\Warehouse\\Stocking";

// Product A is counted short; product B is only there to show the warehouse holds more than one.
const A_PURCHASE = 35;
const B_PURCHASE = 45;
const A_SYSTEM = 42;
const B_SYSTEM = 25;
const A_ACTUAL = 10;
const A_DIFF = A_ACTUAL - A_SYSTEM; // -32
const SHORTAGE = Math.abs(A_DIFF) * A_PURCHASE; // 1120

// A 1x1 transparent PNG for the required count image.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

let db: Client;

type Json = Record<string, unknown>;

async function api(method: string, route: string, bearer: string, body?: unknown) {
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
  const sent = await api("POST", "business/login", "", { phone, type_message: "sms" });
  expect([200, 201]).toContain(sent.status);
  const checked = await api("POST", "business/checkCode", "", { phone, code: OTP });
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
  const token = await businessToken(phone);
  return { token, ownerId: subOf(token) };
}

/** Insert one leaf chart-of-accounts row for the owner, returning its id. */
async function account(
  ownerId: string,
  nameAr: string,
  nameEn: string,
  code: string,
  nature: "debit" | "credit",
  accountKey: string | null,
): Promise<string> {
  const row = await one(
    `INSERT INTO account_trees
       (id, position, name_en, name_ar, code, can_receive_and_pay, account_nature, account_key, user_id, updated_at)
     VALUES (gen_random_uuid(), 1, $1, $2, $3, true, $4::"AccountNature", $5, $6, now())
     RETURNING id`,
    [nameEn, nameAr, code, nature, accountKey, ownerId],
  );
  return String(row.id);
}

/** A warehouse, two products and their system stock; returns the ids the UI needs. */
async function seed(ownerId: string, token: string, inventoryAccountId: string) {
  // A city is required by the warehouse; the CI seed ships none.
  const existingCity = await rows("SELECT id FROM cities LIMIT 1");
  const city =
    existingCity[0] ??
    (await one(
      "INSERT INTO cities (id, name, name_en, updated_at) VALUES (gen_random_uuid(), 'الرياض', 'Riyadh', now()) RETURNING id",
    ));
  const warehouse = await api("POST", "business/ERP/Inventory/wareHouse", token, {
    name: `مستودع الجرد ${STAMP}`,
    phone: `05${STAMP}00`,
    country: "السعودية",
    city_id: String(city.id),
    street: "شارع الملك",
    email: `wh${STAMP}@example.com`,
  });
  expect([200, 201]).toContain(warehouse.status);
  const warehouseId = String(
    await one(
      "SELECT id FROM ware_houses WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1",
      [ownerId],
    ).then((r) => r.id),
  );

  // Unit, category and brand for the products (the brand endpoint reads `image`, so multipart).
  const unit = await api("POST", "business/ERP/Inventory/productUnit", token, {
    name: `علبة ${STAMP}`,
    symbol: `بكس${STAMP.slice(-2)}`,
  });
  expect([200, 201]).toContain(unit.status);
  const category = await api("POST", "business/ERP/Inventory/productCategory", token, {
    name: `مشروبات ${STAMP}`,
  });
  expect([200, 201]).toContain(category.status);
  const brandForm = new FormData();
  brandForm.set("name", `أريج ${STAMP}`);
  brandForm.set("description", `وصف ${STAMP}`);
  const brandRes = await fetch(`${API}/api/v1/business/ERP/Inventory/productBrand`, {
    method: "POST",
    headers: { lang: "ar", authorization: `Bearer ${token}` },
    body: brandForm,
  });
  expect([200, 201]).toContain(brandRes.status);

  const unitId = String(
    (await one("SELECT id FROM product_units WHERE user_id = $1 ORDER BY id DESC LIMIT 1", [ownerId])).id,
  );
  const categoryId = String(
    (await one("SELECT id FROM product_categories WHERE user_id = $1 ORDER BY id DESC LIMIT 1", [ownerId])).id,
  );
  const brandId = String(
    (await one("SELECT id FROM product_brands WHERE user_id = $1 ORDER BY id DESC LIMIT 1", [ownerId])).id,
  );
  const taxId = String((await one("SELECT id FROM taxes LIMIT 1")).id);

  const makeProduct = async (name: string, code: string, purchase: number) => {
    const res = await api("POST", "business/ERP/Inventory/product", token, {
      account_tree_id: inventoryAccountId,
      name,
      details: `${name} - عبوة`,
      code,
      purchase_price: purchase,
      for_sale: true,
      selling_price: purchase + 10,
      tax_id: taxId,
      tax_type: "included",
      purchase_unit_id: unitId,
      product_unit_id: unitId,
      alert_quantity: 5,
      product_brand_id: brandId,
      product_category_id: categoryId,
      ware_house_id: warehouseId,
      product_type: "product",
    });
    expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
    return String(
      (
        await one(
          "SELECT id FROM products WHERE user_id = $1 AND code = $2 AND deleted_at IS NULL",
          [ownerId, code],
        )
      ).id,
    );
  };

  const productA = await makeProduct(`شاي ${STAMP}`, `A28-A-${STAMP}`, A_PURCHASE);
  const productB = await makeProduct(`قهوة ${STAMP}`, `A28-B-${STAMP}`, B_PURCHASE);

  // The system quantity each product holds (set directly, like the A19 template).
  await db.query("UPDATE products SET count = $2 WHERE id = $1", [productA, A_SYSTEM]);
  await db.query("UPDATE products SET count = $2 WHERE id = $1", [productB, B_SYSTEM]);

  return { warehouseId, productA, productB };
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

test("draft a count, approve it, and see stock adjusted and a balanced journal posted", async ({
  page,
}) => {
  const session = await login(page, LIST, PHONE);
  const { token, ownerId } = session;

  // The three accounts: the inventory account the approval resolves (`account_key='inventory'`),
  // the surplus-revenue account and the shortage-cost account the form picks.
  const inventoryAccountId = await account(
    ownerId,
    "المخزون",
    "Inventory",
    `1130-${STAMP}`,
    "debit",
    "inventory",
  );
  const revenueAccountId = await account(
    ownerId,
    "إيراد فائض الجرد",
    "Surplus revenue",
    `4200-${STAMP}`,
    "credit",
    null,
  );
  const costAccountId = await account(
    ownerId,
    "تكلفة عجز الجرد",
    "Shortage cost",
    `5200-${STAMP}`,
    "debit",
    null,
  );

  const { warehouseId, productA, productB } = await seed(ownerId, token, inventoryAccountId);

  // The three accounts appear in the chart-of-accounts the form reads.
  const coa = await api("GET", "business/ERP/Accounting/COA/account-tree/index", token);
  expect(coa.status).toBe(200);
  const flat = JSON.stringify(coa.body?.data ?? coa.body);
  for (const id of [inventoryAccountId, revenueAccountId, costAccountId]) {
    expect(flat).toContain(id);
  }

  // ---- 1. the list ----
  await page.goto(LIST);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("الجرد");
  await expect(page.locator('[data-add="stocking"]')).toBeVisible();
  await snap(page, "list-before");

  // ---- 2. the create form ----
  await page.locator('[data-add="stocking"]').click();
  await page.waitForURL((url) => url.pathname === NEW);
  const form = page.locator('[data-stocking-form="new"]');
  await expect(form).toBeVisible();

  await page.locator("#stk-warehouse").selectOption(warehouseId);
  // Both products of the warehouse show once it is picked.
  await expect(page.locator(`[data-product="${productA}"]`)).toBeVisible();
  await expect(page.locator(`[data-product="${productB}"]`)).toBeVisible();

  // Count product A short; its live difference is -32, shown in the destructive style.
  await page.locator(`[data-actual="${productA}"]`).fill(String(A_ACTUAL));
  const diffCell = page.locator(`[data-diff="${productA}"]`);
  await expect(diffCell).toHaveText(String(A_DIFF));
  await expect(diffCell.locator("span")).toHaveClass(/text-destructive/);

  await page.locator("#stk-revenueAccount").selectOption(revenueAccountId);
  await page.locator("#stk-costAccount").selectOption(costAccountId);
  await page.locator("#stk-date").fill("2026-01-15");
  await page.locator("#stk-description").fill(`جرد اختباري ${STAMP}`);
  await page
    .locator('[data-image-file="stocking"]')
    .setInputFiles({ name: "count.png", mimeType: "image/png", buffer: PNG });
  await snap(page, "form-filled");

  await page.locator('[data-save-draft="stocking"]').click();
  await page.waitForURL(
    (url) => url.pathname === LIST && url.searchParams.get("notice") === "draft",
  );

  // ---- 3. verify the DRAFT (no stock change, no journal) ----
  const draftRow = await one(
    "SELECT id, is_draft FROM stockings WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1",
    [ownerId],
  );
  const stockingId = String(draftRow.id);
  expect(draftRow.is_draft).toBe(true);
  const stillSystem = await one("SELECT count FROM products WHERE id = $1", [productA]);
  expect(Number(stillSystem.count)).toBe(A_SYSTEM);
  const noJournal = await rows(
    "SELECT id FROM journals WHERE source_type = $1 AND source_id = $2 AND deleted_at IS NULL",
    [STOCKING_SOURCE_TYPE, stockingId],
  );
  expect(noJournal).toHaveLength(0);
  await expect(
    page.locator(`tr[data-row="${stockingId}"] [data-status="draft"]`),
  ).toBeVisible();
  await snap(page, "list-draft");

  // ---- 4. the detail page ----
  await page.goto(`${LIST}/${stockingId}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("تفاصيل الجرد");
  await expect(page.locator('[data-status="draft"]')).toBeVisible();
  await expect(page.locator('[data-approve="stocking"]')).toBeVisible();
  await snap(page, "detail-draft");

  // ---- 5. approve ----
  await page.locator('[data-approve="stocking"]').click();
  await page.waitForURL(
    (url) => url.pathname === LIST && url.searchParams.get("notice") === "approved",
  );
  await expect(
    page.locator(`tr[data-row="${stockingId}"] [data-status="approved"]`),
  ).toBeVisible();
  await snap(page, "list-approved");

  // ---- 6. verify the APPROVAL (stock adjusted + balanced journal posted) ----
  const adjusted = await one("SELECT count FROM products WHERE id = $1", [productA]);
  expect(Number(adjusted.count)).toBe(A_ACTUAL);

  const journal = await one(
    "SELECT id FROM journals WHERE source_type = $1 AND source_id = $2 AND deleted_at IS NULL",
    [STOCKING_SOURCE_TYPE, stockingId],
  );
  const lines = await rows(
    "SELECT account_tree_id, debit::float8 AS debit, credit::float8 AS credit FROM account_tree_journal WHERE journal_id = $1",
    [String(journal.id)],
  );
  const totalDebit = lines.reduce((s, l) => s + Number(l.debit), 0);
  const totalCredit = lines.reduce((s, l) => s + Number(l.credit), 0);
  expect(totalDebit).toBeCloseTo(totalCredit, 2);
  expect(totalDebit).toBeCloseTo(SHORTAGE, 2);

  // The shortage debits the cost account the form chose (stored on the count), …
  const costLine = lines.find((l) => String(l.account_tree_id) === costAccountId);
  expect(costLine, "shortage cost line").toBeTruthy();
  expect(Number(costLine!.debit)).toBeCloseTo(SHORTAGE, 2);
  // … and credits the owner's inventory account. The backend resolves the inventory account by
  // its `account_key` (a business gets a seeded chart on registration, so that is the account
  // used here — not necessarily the extra row this test inserted). Match the credit line by role.
  const inventoryLine = lines.find(
    (l) => Number(l.credit) > 0 && Number(l.debit) === 0,
  );
  expect(inventoryLine, "inventory credit line").toBeTruthy();
  expect(Number(inventoryLine!.credit)).toBeCloseTo(SHORTAGE, 2);
  const inventoryAccount = await one(
    "SELECT account_key FROM account_trees WHERE id = $1",
    [String(inventoryLine!.account_tree_id)],
  );
  expect(inventoryAccount.account_key).toBe("inventory");
  // The inventory account this test inserted still exists and carries the inventory key.
  const insertedInventory = await one(
    "SELECT account_key FROM account_trees WHERE id = $1",
    [inventoryAccountId],
  );
  expect(insertedInventory.account_key).toBe("inventory");

  const shown = await api("GET", `${STOCKING_API}/${stockingId}`, token);
  expect(shown.status).toBe(200);
  expect((shown.body?.data as Json | undefined)?.is_draft).toBe(false);
});
