import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business products screen (A19) against the real backend and web app, in Arabic:
 * 1. prerequisites (a unit, category, brand and warehouse) are created via the API for a fresh
 *    business account;
 * 2. the products list shows the design's columns (المعرف، المنتج، النوع، المستودع، سعر الشراء،
 *    سعر البيع، الكمية الحالية، الحالة) and the Excel import/export buttons;
 * 3. "اضافة منتج": fill the form and save; the product then shows in the table with its status
 *    badge, and is verified via the API (GET product) and in the database (products row);
 * 4. the row ⋮ menu → "عرض" opens the read-only "تفاصيل المنتج" modal;
 * 5. "تصدير EXCEL" (GET exportProduct) returns a 200 .xlsx, and "استيراد EXCEL" (POST
 *    importProduct, and the real toolbar button) returns 200 and refreshes the list.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
const PHONE = `05${STAMP}19`;
const ITEMS = "/ar/business/inventory/items";
const PRODUCT_API = "business/ERP/Inventory/product";
const CODE = `A19-${STAMP}`;
const NAME = `قهوة عربية ${STAMP}`;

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

/** A unit, category, brand and warehouse for the fresh owner, so the add form's selects fill. */
async function createPrerequisites(token: string) {
  const unit = await api("POST", "business/ERP/Inventory/productUnit", token, {
    name: `علبة ${STAMP}`,
    symbol: `بكس${STAMP.slice(-2)}`,
  });
  expect([200, 201]).toContain(unit.status);
  const category = await api("POST", "business/ERP/Inventory/productCategory", token, {
    name: `مشروبات ${STAMP}`,
  });
  expect([200, 201]).toContain(category.status);

  // The brand endpoint uses a file interceptor on "image"; post it as multipart (no image).
  const brandForm = new FormData();
  brandForm.set("name", `أريج ${STAMP}`);
  brandForm.set("description", `وصف ${STAMP}`);
  const brandRes = await fetch(`${API}/api/v1/business/ERP/Inventory/productBrand`, {
    method: "POST",
    headers: { lang: "ar", authorization: `Bearer ${token}` },
    body: brandForm,
  });
  expect([200, 201]).toContain(brandRes.status);

  // A warehouse needs a real city id. The CI seed ships no cities, so make one if needed.
  const existing = await rows("SELECT id FROM cities LIMIT 1");
  const city =
    existing[0] ??
    (await one(
      "INSERT INTO cities (id, name, name_en, updated_at) VALUES (gen_random_uuid(), 'الرياض', 'Riyadh', now()) RETURNING id",
    ));
  const warehouse = await api("POST", "business/ERP/Inventory/wareHouse", token, {
    name: `المستودع الرئيسي ${STAMP}`,
    phone: `05${STAMP}00`,
    country: "السعودية",
    city_id: String(city.id),
    street: "شارع الملك",
    email: `wh${STAMP}@example.com`,
  });
  expect([200, 201]).toContain(warehouse.status);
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

let ownerToken = "";
let ownerId = "";

test("list design, add a product, and the read-only details modal", async ({ page }) => {
  const session = await login(page, ITEMS, PHONE);
  ownerToken = session.token;
  ownerId = session.ownerId;
  await createPrerequisites(ownerToken);

  // Reload so the newly created lookups are available to the add form.
  await page.goto(ITEMS);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("المنتجات");
  // The toolbar: Excel export + import, columns and add.
  await expect(page.locator('[data-export="products"]')).toBeVisible();
  await expect(page.locator('[data-import-open="products"]')).toBeVisible();
  await expect(page.locator('[data-add="product"]')).toBeVisible();
  await snap(page, "list-empty");

  // Open "اضافة منتج" and fill the form.
  await page.locator('[data-add="product"]').click();
  const form = page.locator('[data-product-form="add"]');
  await expect(form).toBeVisible();
  // The add dialog shows the design's sections.
  for (const section of ["معلومات المنتج", "المستودع والتصنيف", "الأسعار والضريبة"]) {
    await expect(form.getByText(section, { exact: true })).toBeVisible();
  }
  await page.locator("#product-name").fill(NAME);
  await page.locator("#product-code").fill(CODE);
  await page.locator("#product-details").fill("قهوة عربية محمصة، عبوة 500 غرام.");
  await page.locator("#product-categoryId").selectOption({ index: 1 });
  await page.locator("#product-brandId").selectOption({ index: 1 });
  await page.locator("#product-purchaseUnitId").selectOption({ index: 1 });
  await page.locator("#product-unitId").selectOption({ index: 1 });
  await page.locator("#product-warehouseId").selectOption({ index: 1 });
  await page.locator("#product-accountId").selectOption({ index: 1 });
  await page.locator("#product-purchasePrice").fill("25");
  await page.locator("#product-alertQuantity").fill("10");
  const forSale = page.locator("#product-forSale");
  if (!(await forSale.isChecked())) await forSale.check();
  await page.locator("#product-sellingPrice").fill("40");
  await page.locator("#product-taxId").selectOption({ index: 1 });
  await page.locator("#product-taxType").selectOption("included");
  await snap(page, "add-form");

  await page.locator('[data-save="product"]').click();
  // The dialog closes and the list comes back with the created notice.
  await page.waitForURL((url) => url.pathname === ITEMS && url.searchParams.get("notice") === "created");

  // The product is verified in the database …
  const dbRow = await one(
    "SELECT id, for_sale, selling_price, product_type FROM products WHERE user_id = $1 AND code = $2 AND deleted_at IS NULL",
    [ownerId, CODE],
  );
  const productId = String(dbRow.id);
  expect(dbRow.for_sale).toBe(true);
  expect(Number(dbRow.selling_price)).toBe(40);
  expect(dbRow.product_type).toBe("product");

  // … and via the API.
  const apiRow = await api("GET", `${PRODUCT_API}/${productId}`, ownerToken);
  expect(apiRow.status).toBe(200);
  expect((apiRow.body?.data as Json | undefined)?.name).toBe(NAME);

  // The table shows the design's columns and the row.
  const headers = page.locator('[data-table="products"] thead th');
  await expect(headers).toContainText([
    "المعرف",
    "المنتج",
    "النوع",
    "المستودع",
    "سعر الشراء",
    "سعر البيع",
    "الكمية الحالية",
    "الحالة",
  ]);
  const row = page.locator(`tbody tr[data-row="${productId}"]`);
  await expect(row).toBeVisible();
  await expect(row.locator('[data-cell="name"]')).toContainText(NAME);
  await expect(row.locator('[data-cell="type"]')).toHaveText("منتج");
  await expect(row.locator('[data-status="for-sale"]')).toHaveText("متاح للبيع");
  await snap(page, "list-with-product");

  // The row ⋮ menu → "عرض" opens the read-only details modal.
  await page.locator(`[data-dropdown="actions-${productId}"] > summary`).click();
  await page.locator(`[data-dropdown="actions-${productId}"] [data-action="view"]`).click();
  const details = page.locator('[data-dialog="product-details"]');
  await expect(details).toBeVisible();
  await expect(details.getByText("تفاصيل المنتج")).toBeVisible();
  await expect(details).toContainText(NAME);
  await expect(details).toContainText(CODE);
  await expect(details.locator('[data-status="for-sale"]')).toBeVisible();
  await snap(page, "details-modal");
});

test("Excel export returns an xlsx, and import returns 200 and refreshes the list", async ({
  page,
}) => {
  // Export via the API (same endpoint the toolbar button downloads).
  const exportRes = await fetch(`${API}/api/v1/business/exportProduct`, {
    headers: { lang: "ar", authorization: `Bearer ${ownerToken}` },
  });
  expect(exportRes.status).toBe(200);
  expect(exportRes.headers.get("content-type") ?? "").toContain("spreadsheet");
  const xlsx = Buffer.from(await exportRes.arrayBuffer());
  expect(xlsx.byteLength).toBeGreaterThan(0);

  // Import the exported file back via the API.
  const importForm = new FormData();
  importForm.set("file", new Blob([xlsx]), "products.xlsx");
  const importRes = await fetch(`${API}/api/v1/business/importProduct`, {
    method: "POST",
    headers: { lang: "ar", authorization: `Bearer ${ownerToken}` },
    body: importForm,
  });
  expect([200, 201]).toContain(importRes.status);

  // The real toolbar button: pick the exported file and let the form submit.
  await login(page, ITEMS, PHONE);
  await page.goto(ITEMS);
  await snap(page, "toolbar-excel");
  await page.locator('[data-import-file="products"]').setInputFiles({
    name: "products.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: xlsx,
  });
  await page.waitForURL(
    (url) => url.pathname === ITEMS && url.searchParams.get("notice") === "imported",
    { timeout: 30_000 },
  );
  await expect(page.getByText("تم استيراد المنتجات من ملف Excel.")).toBeVisible();
  await snap(page, "import-done");
});
