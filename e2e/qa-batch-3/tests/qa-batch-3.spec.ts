import { expect, type Locator, type Page } from "@playwright/test";
import {
  api,
  businessToken,
  closeDb,
  freshBudget,
  insert,
  localToday,
  mobile,
  one,
  openDb,
  rows,
  signInBusiness,
  snap,
  snapOf,
  STAMP,
  test,
  type Json,
} from "./helpers";

/**
 * Proof of the QA batch 3 work (owner-approved, tester report 2026-12-13), in the browser against
 * the real backend, in Arabic at 1440 px (English where a text is new):
 * B3-1. B17 social insurance (GOSI): a plan is added on the insurance page, linked to an employee
 *       in step 05 of the employee dialog; payroll takes the plan's employee share of basic +
 *       housing (9.75% of 5000 + 1250 = 609.38) in its own column «التأمينات الاجتماعية», also
 *       with an advance instalment; an older free-text value means no plan.
 * B3-2. B18 products: the purchase invoice hint links to the new products page; its add dialog
 *       says what is missing; a unit, a category and a brand are added in the product settings;
 *       the product is added (every required field, the checks) and listed with its names.
 * B3-3. B18 products: search, edit, the product on a purchase invoice line (stock 0 -> 10),
 *       delete (the invoice keeps it), English.
 */

const GOSI_PHONE = mobile("4");
const PRODUCTS_PHONE = mobile("6");
const PRODUCT_NAME = `مياه معدنية ${STAMP}`;
const PRODUCT_CODE = `WATER-${STAMP}`;
const today = localToday();

let gosiOwner: { token: string; id: string };
let productsOwner: { token: string; id: string };
let productId = "";

/** A cell of a list row (`data-row` / `data-cell`). */
const cellOf = (page: Page, rowId: string, column: string): Locator =>
  page.locator(`tr[data-row="${rowId}"] [data-cell="${column}"]`);

/** `1,234.56` (with any currency around it) -> 1234.56. */
const amountIn = (text: string) => Number((/\d[\d,]*(\.\d+)?/.exec(text)?.[0] ?? "").replace(/,/g, ""));

const monthAfter = (offset: number) => {
  const [y, m] = today.split("-").map(Number) as [number, number];
  const index = y * 12 + (m - 1) + offset;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
};
const firstDay = ({ year, month }: { year: number; month: number }) =>
  `${year}-${String(month).padStart(2, "0")}-01`;
/** Payroll columns hidden for the screenshots, so the social insurance column is in view. */
const SHOT_HIDE = "commission,delayTime,delayAmount,workHours,overtime,overtimeAmount,rewards,pledges";

test.beforeAll(async () => {
  await openDb();
  gosiOwner = await businessToken(GOSI_PHONE);
  productsOwner = await businessToken(PRODUCTS_PHONE);
  await rows("UPDATE users SET username = $2 WHERE id = ANY($1)", [
    [gosiOwner.id, productsOwner.id],
    "مالك الدفعة الثالثة",
  ]);
});

test.afterAll(closeDb);

test("B3-1. B17 social insurance (GOSI): plan, employee step 05, payroll column and net", async ({
  page,
}) => {
  const type = (await rows("SELECT id FROM employee_types LIMIT 1"))[0] as Json | undefined;
  const typeId = type ? String(type.id) : await insert("employee_types", { name: "موظف" });
  // Transport and commission are paid but not counted in social insurance.
  const employee = await api(
    gosiOwner.token,
    "POST",
    "business/humanResourcesSection/employee/add",
    {
      first_name: "سلمان",
      last_name: `العتيبي ${STAMP}`,
      employee_type_id: typeId,
      salary: 5000,
      housing_allowance: 1250,
      transportation_allowance: 500,
    },
  );
  expect(employee.status, JSON.stringify(employee.body)).toBe(201);
  const employeeId = String((employee.body?.data as Json).id);
  // The tester's B17 case on top: 1500 lent today, 500 a month from next month.
  const advance = await api(gosiOwner.token, "POST", "business/humanResourcesSection/advance", {
    employee_name: "سلمان العتيبي",
    employee_id: employeeId,
    job_name: "محاسب",
    phone: mobile("8"),
    advance_amount: 1500,
    discount_amount: 500,
    date: today,
    start_date: firstDay(monthAfter(1)),
    end_date: firstDay(monthAfter(4)),
  });
  expect(advance.status, JSON.stringify(advance.body)).toBe(201);
  // An employee with an older free-text value (a percent typed before plans were linked).
  const older = await api(gosiOwner.token, "POST", "business/humanResourcesSection/employee/add", {
    first_name: "منى",
    last_name: `القديمة ${STAMP}`,
    employee_type_id: typeId,
    salary: 4000,
    housing_allowance: 1000,
    social_welfare: "9.75",
  });
  expect(older.status, JSON.stringify(older.body)).toBe(201);
  const olderId = String((older.body?.data as Json).id);

  // 1. The plan, on the existing insurance page.
  await signInBusiness(page, GOSI_PHONE, "/ar/business/hr/insurance");
  await page.locator('[data-add="insurance"]').click();
  const planForm = page.locator('[data-hr-form="insurance"]');
  await planForm.locator("#hr-name").fill(`التأمينات السعودية ${STAMP}`);
  await planForm.locator("#hr-employeeShare").fill("9.75");
  await planForm.locator("#hr-companyShare").fill("11.75");
  const account = await planForm.locator("#hr-deductionsAccount option").nth(1).getAttribute("value");
  await planForm.locator("#hr-deductionsAccount").selectOption(String(account));
  await planForm.locator("#hr-expensesAccount").selectOption(String(account));
  await snapOf(page.locator('[role="dialog"]'), "b17-gosi-plan-add");
  await planForm.locator("[data-save-hr]").click();
  await expect(page.locator('[data-notice="created"]')).toBeVisible();
  const plan = await one("SELECT id, employee_share FROM social_insurance_plans WHERE user_id = $1", [
    gosiOwner.id,
  ]);
  expect(Number(plan.employee_share)).toBe(9.75);
  const planId = String(plan.id);

  // 2. Step 05 of the employee dialog picks the plan.
  await page.goto(`/ar/business/hr/employees?edit=${employeeId}`);
  const dialog = page.locator('[data-dialog="employee-form"]');
  for (let step = 2; step <= 5; step += 1) await dialog.locator("[data-next]").click();
  await expect(dialog.locator("[data-step-count]")).toHaveText("الخطوة 5 من 6");
  const select = dialog.locator("#employee-socialWelfare");
  await expect(dialog.locator('label[for="employee-socialWelfare"]')).toHaveText(
    "خطة التأمينات الاجتماعية",
  );
  await expect(select.locator("option").first()).toHaveText("بدون تأمينات اجتماعية");
  await expect(dialog.locator('[data-plan-hint="none"]')).toBeVisible();
  await select.selectOption(planId);
  await expect(select.locator("option:checked")).toHaveText(
    `التأمينات السعودية ${STAMP} (9.75%)`,
  );
  await expect(dialog.locator('[data-plan-hint="plan"]')).toContainText("9.75%");
  await snapOf(dialog, "b17-gosi-employee-step-05");
  await dialog.locator("[data-next]").click();
  await dialog.locator("[data-save]").click();
  await expect(page.locator('[data-notice="updated"]')).toBeVisible();
  const saved = await one("SELECT social_welfare FROM employees WHERE id = $1", [employeeId]);
  expect(saved.social_welfare).toBe(planId);

  // The older value shows as no plan in step 05.
  await page.goto(`/ar/business/hr/employees?edit=${olderId}`);
  for (let step = 2; step <= 5; step += 1) await dialog.locator("[data-next]").click();
  await expect(dialog.locator("#employee-socialWelfare")).toHaveValue("");
  await expect(dialog.locator('[data-plan-hint="none"]')).toBeVisible();

  // 3. Payroll: the column next to the deductions and the net.
  await page.goto("/ar/business/hr/salaries");
  const columns = await page
    .locator(`tr[data-row="${employeeId}"] td[data-cell]`)
    .evaluateAll((cells) => cells.map((c) => c.getAttribute("data-cell")));
  const at = columns.indexOf("socialInsurance");
  expect(at).toBe(columns.indexOf("discounts") + 1);
  // The header cells are in the same order.
  const header = page.locator("thead th").nth(at);
  await expect(header).toHaveText("التأمينات الاجتماعية");
  // 9.75% of (5000 + 1250) = 609.375 -> 609.38; transport 500 is paid but not counted.
  expect(amountIn(await cellOf(page, employeeId, "socialInsurance").innerText())).toBe(609.38);
  expect(amountIn(await cellOf(page, employeeId, "advances").innerText())).toBe(0);
  // 5000 + 1250 + 500 - 609.38
  expect(amountIn(await cellOf(page, employeeId, "net").innerText())).toBe(6140.62);
  // The older free-text value: no plan, nothing taken.
  expect(amountIn(await cellOf(page, olderId, "socialInsurance").innerText())).toBe(0);
  expect(amountIn(await cellOf(page, olderId, "net").innerText())).toBe(5000);
  await page.goto(`/ar/business/hr/salaries?hide=${SHOT_HIDE}`);
  await expect(cellOf(page, employeeId, "socialInsurance")).toBeVisible();
  await snap(page, "b17-gosi-payroll-this-month");

  // Next month the advance instalment is taken too: 6750 - 609.38 - 500.
  const next = monthAfter(1);
  await page.goto(`/ar/business/hr/salaries?year=${next.year}&month=${next.month}`);
  expect(amountIn(await cellOf(page, employeeId, "socialInsurance").innerText())).toBe(609.38);
  expect(amountIn(await cellOf(page, employeeId, "advances").innerText())).toBe(500);
  expect(amountIn(await cellOf(page, employeeId, "net").innerText())).toBe(5640.62);
  await page.goto(
    `/ar/business/hr/salaries?year=${next.year}&month=${next.month}&hide=${SHOT_HIDE}`,
  );
  await expect(cellOf(page, employeeId, "socialInsurance")).toBeVisible();
  await snap(page, "b17-gosi-payroll-with-advance");

  // The API says the same.
  const payroll = await api(
    gosiOwner.token,
    "GET",
    `business/humanResourcesSection/payroll?year=${next.year}&month=${next.month}`,
  );
  const line = (payroll.body?.data as Json[]).find(
    (row) => (row.employee as Json).id === employeeId,
  ) as Json;
  expect(line).toMatchObject({ total_social_insurance: "609.38", total_salary: "5640.62" });

  // English.
  await page.goto(`/en/business/hr/salaries?year=${next.year}&month=${next.month}`);
  await expect(header).toHaveText("Social insurance");
  await page.goto(
    `/en/business/hr/salaries?year=${next.year}&month=${next.month}&hide=${SHOT_HIDE}`,
  );
  await expect(cellOf(page, employeeId, "socialInsurance")).toBeVisible();
  await snap(page, "b17-gosi-payroll-en");
  await page.goto(`/en/business/hr/employees?edit=${employeeId}`);
  for (let step = 2; step <= 5; step += 1) await dialog.locator("[data-next]").click();
  await expect(dialog.locator("#employee-socialWelfare")).toHaveValue(planId);
  await expect(dialog.locator('label[for="employee-socialWelfare"]')).toHaveText(
    "Social insurance plan",
  );
  await snapOf(dialog, "b17-gosi-employee-step-05-en");
});

test("B3-2. B18 products: hint link, what is missing, unit, category, brand, add product", async ({
  page,
}) => {
  // 1. The purchase invoice hint (batch 1) links to the products page.
  await signInBusiness(page, PRODUCTS_PHONE, "/ar/business/accounting/purchases/new");
  const hint = page.locator("[data-no-products]");
  await expect(hint).toContainText("أضف المنتجات أولاً");
  await expect(hint.locator("[data-add-product]")).toHaveText("أضف منتجًا");
  await snapOf(hint, "b18-purchase-hint-link");
  await hint.locator("[data-add-product]").click();
  await page.waitForURL((url) => url.pathname === "/ar/business/inventory/items");

  // 2. The add dialog opens; it says what is missing and links to each page.
  const dialog = page.locator('[data-dialog="product-form"]');
  await expect(dialog.locator('[role="dialog"]')).toBeVisible();
  await expect(dialog.locator("[data-product-needs]")).toHaveAttribute(
    "data-product-needs",
    "units,categories,brands,warehouses",
  );
  await snap(page, "b18-add-dialog-needs");
  await dialog.locator('[data-need="units"]').click();
  await page.waitForURL((url) => url.pathname === "/ar/business/inventory/products/units");

  // 3. A unit (and a second one for purchases), a category and a brand, in the product settings.
  const lookup = async (kind: string, values: Record<string, string>) => {
    await page.goto(`/ar/business/inventory/products/${kind}?add=1`);
    const form = page.locator(`[data-lookup-form="add"]`);
    for (const [field, value] of Object.entries(values)) {
      await form.locator(`#${kind}-${field}`).fill(value);
    }
    await form.locator(`[data-save="${kind}"]`).click();
    await expect(page.locator('[data-notice="created"]')).toBeVisible();
  };
  await lookup("units", { name: "قطعة", symbol: "pc" });
  await lookup("units", { name: "كرتون", symbol: "ctn" });
  await lookup("categories", { name: "مشروبات" });
  await lookup("brands", { name: "نوفا", description: "مياه نوفا" });
  // The warehouse (its page is another design, with a city and contacts): straight in the database.
  const warehouseId = await insert("ware_houses", {
    name: "المستودع الرئيسي",
    user_id: productsOwner.id,
  });
  await page.goto(`/ar/business/inventory/warehouses/${warehouseId}?tab=products`);
  await expect(page.locator('[data-state="empty"] [data-add-product]')).toHaveAttribute(
    "href",
    "/ar/business/inventory/items?add=1",
  );
  await snap(page, "b18-warehouse-products-empty-link");
  const ids = async (table: string) =>
    Object.fromEntries(
      (await rows(`SELECT id, name FROM ${table} WHERE user_id = $1`, [productsOwner.id])).map(
        (row) => [String(row.name), String(row.id)],
      ),
    );
  const units = await ids("product_units");
  const category = (await ids("product_categories"))["مشروبات"];
  const brand = (await ids("product_brands"))["نوفا"];
  expect(units["قطعة"] && units["كرتون"] && category && brand).toBeTruthy();

  // 4. A fresh API minute: the page and its dialog read six lists.
  await freshBudget();
  await page.goto("/ar/business/inventory/items");
  await expect(page.locator('[data-list="products"] [data-state="empty"]')).toContainText(
    "لا توجد منتجات بعد",
  );
  await snap(page, "b18-products-empty");
  await page.locator('[data-add="product"]').click();
  await expect(dialog.locator("[data-product-needs]")).toHaveCount(0);
  const form = dialog.locator('[data-product-form="add"]');
  // The checks: every required field.
  await form.locator('[data-save="product"]').click();
  for (const field of ["name", "code", "details", "categoryId", "warehouseId", "purchasePrice"]) {
    await expect(form.locator(`#product-${field}-error`)).toHaveText("هذا الحقل مطلوب.");
  }
  await expect(page.locator("#product-name")).toBeFocused();
  await snapOf(dialog.locator('[role="dialog"]'), "b18-add-dialog-checks");

  await form.locator("#product-name").fill(PRODUCT_NAME);
  await expect(form.locator("#product-name-error")).toHaveCount(0);
  await form.locator("#product-code").fill(PRODUCT_CODE);
  await form.locator("#product-details").fill("عبوة 330 مل، كرتون 24 قطعة");
  await form.locator("#product-categoryId").selectOption(String(category));
  await form.locator("#product-brandId").selectOption(String(brand));
  await form.locator("#product-purchaseUnitId").selectOption(String(units["كرتون"]));
  await form.locator("#product-unitId").selectOption(String(units["قطعة"]));
  await form.locator("#product-warehouseId").selectOption(warehouseId);
  const accountId = String(
    await form.locator("#product-accountId option").nth(1).getAttribute("value"),
  );
  await form.locator("#product-accountId").selectOption(accountId);
  await form.locator("#product-purchasePrice").fill("1.50");
  await form.locator("#product-alertQuantity").fill("5");
  // For sale: the selling price becomes required.
  await form.locator("#product-forSale").check();
  await expect(form.locator('[data-selling-hint]')).toContainText("سعر البيع مطلوب");
  await form.locator('[data-save="product"]').click();
  await expect(form.locator("#product-sellingPrice-error")).toHaveText("هذا الحقل مطلوب.");
  await expect(form.locator("#product-taxId-error")).toHaveText("هذا الحقل مطلوب.");
  await form.locator("#product-sellingPrice").fill("2.75");
  const vat = await one("SELECT id FROM taxes WHERE name = 'ضريبة القيمة المضافة'");
  await form.locator("#product-taxId").selectOption(String(vat.id));
  await form.locator("#product-taxType").selectOption("included");
  await snapOf(dialog.locator('[role="dialog"]'), "b18-add-dialog-filled");
  await form.locator('[data-save="product"]').click();

  // 5. Saved: the notice, the row with its names, the database row.
  await expect(page.locator('[data-notice="created"]')).toContainText("تمت إضافة المنتج.");
  const product = await one("SELECT * FROM products WHERE user_id = $1 AND deleted_at IS NULL", [
    productsOwner.id,
  ]);
  productId = String(product.id);
  expect(product).toMatchObject({
    name: PRODUCT_NAME,
    code: PRODUCT_CODE,
    details: "عبوة 330 مل، كرتون 24 قطعة",
    product_category_id: category,
    product_brand_id: brand,
    purchase_unit_id: units["كرتون"],
    product_unit_id: units["قطعة"],
    ware_house_id: warehouseId,
    account_tree_id: accountId,
    tax_id: String(vat.id),
    tax_type: "included",
    for_sale: true,
    alert_quantity: 5,
    count: 0,
    product_type: "product",
  });
  expect(Number(product.purchase_price)).toBe(1.5);
  expect(Number(product.selling_price)).toBe(2.75);
  const row = page.locator(`tr[data-row="${productId}"]`);
  await expect(row.locator('[data-cell="number"]')).toHaveText(`#${String(product.unique_id)}`);
  await expect(row.locator('[data-cell="name"]')).toHaveText(PRODUCT_NAME);
  await expect(row.locator('[data-cell="code"]')).toHaveText(PRODUCT_CODE);
  await expect(row.locator('[data-cell="category"]')).toHaveText("مشروبات");
  await expect(row.locator('[data-cell="brand"]')).toHaveText("نوفا");
  await expect(row.locator('[data-cell="unit"]')).toHaveText("قطعة (pc)");
  await expect(row.locator('[data-cell="warehouse"]')).toHaveText("المستودع الرئيسي");
  await expect(row.locator('[data-cell="purchasePrice"]')).toHaveText("1.50 ر.س");
  await expect(row.locator('[data-cell="sellingPrice"]')).toHaveText("2.75 ر.س");
  await expect(row.locator('[data-cell="quantity"]')).toHaveText("0");
  await snap(page, "b18-products-list");
});

test("B3-3. B18 products: search, edit, purchase invoice line, stock, delete, English", async ({
  page,
}) => {
  expect(productId, "B3-2 adds the product").not.toBe("");
  // 1. Search by code, then a search that finds nothing.
  await signInBusiness(page, PRODUCTS_PHONE, "/ar/business/inventory/items");
  await page.locator("#products-search").fill(PRODUCT_CODE.toLowerCase());
  await page.locator("#products-search").press("Enter");
  await page.waitForURL((url) => url.searchParams.get("search") === PRODUCT_CODE.toLowerCase());
  await expect(page.locator("tr[data-row]")).toHaveCount(1);
  await page.locator("#products-search").fill("لا يوجد منتج بهذا الاسم");
  await page.locator("#products-search").press("Enter");
  await expect(page.locator('[data-list="products"] [data-state="empty"]')).toContainText(
    "لا توجد نتائج مطابقة للبحث",
  );
  await snap(page, "b18-products-search-empty");

  // 2. Edit from the row menu: a new selling price and name.
  await page.goto("/ar/business/inventory/items");
  await page.locator(`[data-dropdown="actions-${productId}"] summary`).click();
  await page.locator(`tr[data-row="${productId}"] [data-action="edit"]`).click();
  const dialog = page.locator('[data-dialog="product-form"]');
  const form = dialog.locator('[data-product-form="edit"]');
  await expect(form.locator("#product-name")).toHaveValue(PRODUCT_NAME);
  await expect(form.locator("#product-unitId option:checked")).toHaveText("قطعة (pc)");
  await form.locator("#product-sellingPrice").fill("3");
  await form.locator("#product-name").fill(`${PRODUCT_NAME} مبردة`);
  await snapOf(dialog.locator('[role="dialog"]'), "b18-edit-dialog");
  await form.locator('[data-save="product"]').click();
  await expect(page.locator('[data-notice="updated"]')).toContainText("تم حفظ تعديلات المنتج.");
  const edited = await one("SELECT name, selling_price FROM products WHERE id = $1", [productId]);
  expect(edited.name).toBe(`${PRODUCT_NAME} مبردة`);
  expect(Number(edited.selling_price)).toBe(3);
  await expect(page.locator(`tr[data-row="${productId}"] [data-cell="sellingPrice"]`)).toHaveText(
    "3.00 ر.س",
  );

  // 3. The product on a purchase invoice line: 10 cartons in, the stock follows.
  const supplier = await api(productsOwner.token, "POST", "business/ERP/Inventory/supplier", {
    name: "مورد المياه",
    company_name: "مؤسسة مورد المياه",
    phone: mobile("9"),
    email: `water-${STAMP}@example.com`,
    address: "الرياض",
    payment_method: "cache",
  });
  expect(supplier.status, JSON.stringify(supplier.body)).toBe(201);
  const supplierId = String((supplier.body?.data as Json).id);
  const term = await one("SELECT id FROM payment_terms WHERE num_days = 0");
  const vat = await one("SELECT id FROM taxes WHERE name = 'ضريبة القيمة المضافة'");
  await page.goto("/ar/business/accounting/purchases/new");
  const invoice = page.locator('[data-invoice-form="purchases"]');
  await expect(invoice.locator("[data-no-products]")).toHaveCount(0);
  await invoice.locator("#inv-invoiceNumber").fill(`PUR-${STAMP}`);
  await invoice.locator("#inv-supplierId").selectOption(supplierId);
  await invoice.locator("#inv-paymentTermId").selectOption(String(term.id));
  await invoice.locator("#inv-releaseDate").fill(today);
  await invoice.locator("#inv-lines-0-productId").selectOption(productId);
  await expect(invoice.locator("#inv-lines-0-productId option:checked")).toContainText(PRODUCT_CODE);
  await expect(invoice.locator("#inv-lines-0-categoryName")).toHaveValue(`${PRODUCT_NAME} مبردة`);
  await expect(invoice.locator("#inv-lines-0-priceUnit")).toHaveValue("1.50");
  await invoice.locator("#inv-lines-0-count").fill("10");
  await invoice.locator("#inv-lines-0-taxId").selectOption(String(vat.id));
  await snap(page, "b18-purchase-invoice-line");
  await invoice.locator('[data-save="invoice"]').click();
  await page.waitForURL(/\/purchases\?notice=created/);
  const saved = await one(
    `SELECT l.product_id, l.count FROM product_invoices l
       JOIN accounting_invoices i ON i.id = l.invoice_id
      WHERE i.user_id = $1 AND i.type = 'purchase'`,
    [productsOwner.id],
  );
  expect(saved).toMatchObject({ product_id: productId, count: 10 });
  expect((await one("SELECT count FROM products WHERE id = $1", [productId])).count).toBe(10);
  await page.goto("/ar/business/inventory/items");
  await expect(page.locator(`tr[data-row="${productId}"] [data-cell="quantity"]`)).toHaveText("10");
  await snap(page, "b18-products-list-stock");
  // The warehouse details (where the tester looked for products) list it too.
  const warehouse = await one("SELECT id FROM ware_houses WHERE user_id = $1", [productsOwner.id]);
  await page.goto(`/ar/business/inventory/warehouses/${String(warehouse.id)}?tab=products`);
  await expect(page.locator(`[data-product-row="${productId}"]`)).toContainText(PRODUCT_CODE);
  await snap(page, "b18-warehouse-products-tab");

  // 4. English (a fresh API minute: the edit dialog reads six lists).
  await freshBudget();
  await page.goto(`/en/business/inventory/items?edit=${productId}`);
  await expect(page.locator("h1")).toHaveText("Products");
  await expect(dialog.locator("#product-dialog-title")).toHaveText("Edit product");
  await snap(page, "b18-products-edit-en");

  // 5. Delete: gone from the list, the invoice keeps its line.
  await page.goto(`/ar/business/inventory/items?delete=${productId}`);
  await expect(page.locator("#product-delete-title")).toHaveText("هل أنت متأكد من حذف المنتج؟");
  await snapOf(page.locator('[role="alertdialog"]'), "b18-delete-dialog");
  await page.locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toContainText("تم حذف المنتج.");
  await expect(page.locator(`tr[data-row="${productId}"]`)).toHaveCount(0);
  const gone = await one("SELECT deleted_at FROM products WHERE id = $1", [productId]);
  expect(gone.deleted_at).not.toBeNull();
  expect(
    await rows("SELECT id FROM product_invoices WHERE product_id = $1", [productId]),
  ).toHaveLength(1);
  await snap(page, "b18-products-after-delete");
});
