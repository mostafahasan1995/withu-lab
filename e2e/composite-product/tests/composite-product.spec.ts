import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business products page composite-product flow (design A-19) against the real backend and web
 * app, in Arabic:
 * 1. Prerequisites created over the API (a category, brand, two units, a warehouse, and two simple
 *    sub-products), then in the browser: open "إضافة منتج", choose النوع = "منتج مركب", and the
 *    "مكونات المنتج المركب" section appears. Add TWO components (sub-product + quantity) with the
 *    «إضافة» button, leave the product غير متاح للبيع, and save.
 * 2. The save is checked three ways: the `products_combined` bill-of-materials table, the
 *    GET product/:id API (product_combined), and the "تفاصيل المنتج" modal re-opened in the browser
 *    (the "منتج مركب" + "غير متاح للبيع" badges and the components table).
 * 3. Editing the product replaces its components (one removed, one count changed) — the PUT path —
 *    verified again in the table.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
const PHONE = `05${STAMP}11`;
const ITEMS = "/ar/business/inventory/items";

const SUB_A = "قهوة عربية 500غ";
const SUB_B = "مياه معدنية 500غ";
const COMPOSITE = "قهوة عربية جاهزة";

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

/** The `data` of a create envelope, be it the row itself or `{ product: row }`. */
const createdId = (body: { data?: unknown } | null): string => {
  const data = (body?.data ?? {}) as Json;
  const product = (data.product ?? {}) as Json;
  return String(data.id ?? product.id ?? "");
};

/** POST and assert it was accepted, returning the new row's id (fails loudly with the route). */
async function make(route: string, body: Json): Promise<string> {
  const res = await api("POST", route, body);
  expect([200, 201], `${route} -> ${res.status} ${JSON.stringify(res.body)}`).toContain(res.status);
  const id = createdId(res.body);
  expect(id, `id from ${route}`).toBeTruthy();
  return id;
}

/** Walk the chart-of-accounts tree and return a posting (leaf) account id. */
function firstLeafAccount(tree: unknown): string {
  const leaves: string[] = [];
  const walk = (nodes: unknown) => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes) {
      if (typeof node !== "object" || node === null) continue;
      const n = node as Json;
      const children = n.children;
      if (Array.isArray(children) && children.length) walk(children);
      else if (typeof n.id === "string") leaves.push(n.id);
    }
  };
  walk(tree);
  expect(leaves.length, "a seeded chart of accounts").toBeGreaterThan(0);
  return leaves[0]!;
}

/** All live components of a combined product, oldest first. */
async function liveComponents(mainId: string) {
  return rows(
    `SELECT sub_product_id, count FROM products_combined
       WHERE main_product_id = $1 AND deleted_at IS NULL ORDER BY created_at, id`,
    [mainId],
  );
}

let accountId = "";
let taxId = "";
let categoryId = "";
let brandId = "";
let saleUnitId = "";
let purchaseUnitId = "";
let warehouseId = "";
let subAId = "";
let subBId = "";

/** A full, valid simple-product body (every required field of ProductRequest). */
function simpleProductBody(name: string, code: string): Json {
  return {
    account_tree_id: accountId,
    name,
    details: `${name} — عبوة`,
    code,
    purchase_price: 10,
    for_sale: false,
    tax_id: taxId,
    purchase_unit_id: purchaseUnitId,
    product_unit_id: saleUnitId,
    alert_quantity: 5,
    tax_type: "excluded",
    product_brand_id: brandId,
    product_category_id: categoryId,
    ware_house_id: warehouseId,
    product_type: "product",
  };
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

test.describe.serial("composite product (A-19)", () => {
  test("add a combined product with two components, verify persistence, then edit", async ({
    page,
  }) => {
    await login(page, ITEMS);

    // --- prerequisites over the API (a fresh owner starts with none) ---------------------------
    const accounts = await api("GET", "business/ERP/Accounting/COA/account-tree/index");
    accountId = firstLeafAccount(accounts.body?.data);
    const taxes = await api("GET", "business/taxes");
    taxId = String(((taxes.body?.data as Json[] | undefined)?.[0] as Json)?.id ?? "");
    expect(taxId, "a seeded tax").toBeTruthy();

    categoryId = await make("business/ERP/Inventory/productCategory", { name: "مشروبات" });
    brandId = await make("business/ERP/Inventory/productBrand", {
      name: "أريج",
      description: "علامة تجارية",
    });
    saleUnitId = await make("business/ERP/Inventory/productUnit", { name: "قطعة", symbol: "pc" });
    purchaseUnitId = await make("business/ERP/Inventory/productUnit", {
      name: "كرتون",
      symbol: "ctn",
    });
    warehouseId = await make("business/ERP/Inventory/wareHouse", {
      name: "المستودع الرئيسي",
      phone: `05${STAMP}99`,
      country: "SA",
      city_id: cityId,
      street: "شارع الملك فهد",
      email: `warehouse-${STAMP}@example.com`,
    });

    // Two simple sub-products to be the components.
    subAId = await make("business/ERP/Inventory/product", simpleProductBody(SUB_A, "P-A"));
    subBId = await make("business/ERP/Inventory/product", simpleProductBody(SUB_B, "P-B"));

    // --- the browser flow: add a combined product ----------------------------------------------
    await page.goto(`${ITEMS}?add=1`);
    const dialog = page.locator('[data-dialog="product-form"]');
    await expect(dialog.getByRole("heading", { name: "إضافة منتج" })).toBeVisible();

    await page.fill("#product-name", COMPOSITE);
    await page.fill("#product-code", "P-1001");
    await page.fill("#product-details", "قهوة عربية جاهزة التحضير مع مياه معدنية");
    await page.selectOption("#product-categoryId", { index: 1 });
    await page.selectOption("#product-brandId", { index: 1 });
    await page.selectOption("#product-unitId", { index: 1 });
    await page.selectOption("#product-purchaseUnitId", { index: 1 });
    await page.selectOption("#product-warehouseId", { index: 1 });
    await page.selectOption("#product-accountId", { index: 1 });
    await page.selectOption("#product-taxId", { index: 1 });
    await page.fill("#product-purchasePrice", "25");
    await page.fill("#product-alertQuantity", "10");

    // النوع = منتج مركب -> the components section appears.
    await page.selectOption("#product-productType", "combined");
    await expect(page.locator("[data-combined-section]")).toBeVisible();
    await snap(page, "combined-section-visible");

    // First component: SUB_A x 2.
    await page.selectOption("#product-component-0", { label: SUB_A });
    await page.fill('[data-combined-count="0"]', "2");
    // Add a second component: SUB_B x 3.
    await page.locator("[data-combined-add]").click();
    await page.selectOption("#product-component-1", { label: SUB_B });
    await page.fill('[data-combined-count="1"]', "3");
    await snap(page, "combined-two-components");

    await page.locator('[data-save="product"]').click();
    await expect(page.locator('[data-notice="created"]')).toBeVisible();

    // --- verify: DB row + bill of materials ----------------------------------------------------
    const product = await one(
      `SELECT id, product_type, for_sale FROM products
         WHERE user_id = $1 AND name = $2 AND deleted_at IS NULL`,
      [ownerId, COMPOSITE],
    );
    const productId = String(product.id);
    expect(product.product_type).toBe("combined");
    expect(product.for_sale).toBe(false);

    const components = await liveComponents(productId);
    expect(components).toHaveLength(2);
    expect(components).toEqual(
      expect.arrayContaining([
        { sub_product_id: subAId, count: 2 },
        { sub_product_id: subBId, count: 3 },
      ]),
    );

    // --- verify: GET product/:id API returns the components ------------------------------------
    const detail = await api("GET", `business/ERP/Inventory/product/${productId}`);
    const combined = (detail.body?.data as Json)?.product_combined as Json[] | undefined;
    expect(combined, "product_combined in the detail DTO").toHaveLength(2);
    const byId = Object.fromEntries(
      (combined ?? []).map((c) => [String(c.sub_product_id), Number(c.count)]),
    );
    expect(byId[subAId]).toBe(2);
    expect(byId[subBId]).toBe(3);

    // --- verify: the details modal re-opened in the browser ------------------------------------
    await page.goto(`${ITEMS}?view=${productId}`);
    const details = page.locator('[data-dialog-panel="product-details"]');
    await expect(details).toBeVisible();
    await expect(details.locator("[data-combined-badge]")).toHaveText("منتج مركب");
    await expect(details.locator('[data-status="not-for-sale"]')).toBeVisible();
    const table = details.locator("[data-combined-components]");
    await expect(table).toBeVisible();
    await expect(table.getByText(SUB_A)).toBeVisible();
    await expect(table.getByText(SUB_B)).toBeVisible();
    await expect(table.locator("[data-combined-component]")).toHaveCount(2);
    await snap(page, "details-components");

    // --- edit: replace the components (remove one, change a count) — the PUT path ---------------
    await page.goto(`${ITEMS}?edit=${productId}`);
    await expect(page.locator("[data-combined-section]")).toBeVisible();
    // The two rows are prefilled.
    await expect(page.locator("[data-combined-row]")).toHaveCount(2);
    // The product kept in the first row (prefill order can vary when the two rows share a timestamp).
    const keptId = await page.locator("#product-component-0").inputValue();
    expect([subAId, subBId]).toContain(keptId);
    // Remove the second row and bump the first component's count to 5.
    await page.locator('[data-combined-remove="1"]').click();
    await expect(page.locator("[data-combined-row]")).toHaveCount(1);
    await page.fill('[data-combined-count="0"]', "5");
    await snap(page, "edit-one-component");
    await page.locator('[data-save="product"]').click();
    await expect(page.locator('[data-notice="updated"]')).toBeVisible();

    const afterEdit = await liveComponents(productId);
    expect(afterEdit).toEqual([{ sub_product_id: keptId, count: 5 }]);
  });
});
