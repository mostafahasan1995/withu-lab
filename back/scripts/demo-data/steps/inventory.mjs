// Inventory (units of measure, categories, brands, warehouses, products), suppliers, purchase
// invoices with their payments and returns, and one stock count.
import { deflateSync } from 'node:zlib';
import { dataOf } from '../client.mjs';
import { day, ensureEach, indexBy, norm } from '../context.mjs';
import {
  PRODUCT_BRANDS,
  PRODUCT_CATEGORIES,
  PRODUCT_UNITS,
  PRODUCTS,
  PURCHASES,
  RETURNS,
  SUPPLIERS,
  WAREHOUSES,
} from '../data.mjs';
import { account } from './setup.mjs';

const INVENTORY = 'business/ERP/Inventory';
const INVOICES = 'business/ERP/Accounting/accountingInvoice';

const vat = (ctx) =>
  ctx.refs.taxes.find((tax) => Number(tax.value) === 15) ?? ctx.refs.taxes[0];

export async function catalog(ctx) {
  await ensureEach(ctx, 'product_units', PRODUCT_UNITS, {
    keyOf: (unit) => unit.name,
    existing: indexBy(
      await ctx.list(`${INVENTORY}/productUnit`),
      (row) => row.name,
    ),
    create: async (unit) => ({
      id: dataOf(await ctx.post(`${INVENTORY}/productUnit`, unit))?.id,
      name: unit.name,
    }),
  });
  await ensureEach(ctx, 'product_categories', PRODUCT_CATEGORIES, {
    keyOf: (name) => name,
    existing: indexBy(
      await ctx.list(`${INVENTORY}/productCategory`),
      (row) => row.name,
    ),
    create: async (name) => ({
      id: dataOf(await ctx.post(`${INVENTORY}/productCategory`, { name }))?.id,
      name,
    }),
  });
  await ensureEach(ctx, 'product_brands', PRODUCT_BRANDS, {
    keyOf: (brand) => brand.name,
    existing: indexBy(
      await ctx.list(`${INVENTORY}/productBrand`),
      (row) => row.name,
    ),
    create: async (brand) => ({
      id: dataOf(await ctx.post(`${INVENTORY}/productBrand`, brand))?.id,
      name: brand.name,
    }),
  });

  if (!ctx.refs.cities?.size) {
    ctx.skipped(
      'warehouses',
      'the server has no cities and a warehouse needs one',
    );
  } else {
    await ensureEach(ctx, 'warehouses', WAREHOUSES, {
      keyOf: (warehouse) => warehouse.name,
      existing: indexBy(
        await ctx.list(`${INVENTORY}/wareHouse`),
        (row) => row.name,
      ),
      create: async (warehouse) => {
        const cityId =
          ctx.refs.cities.get(norm(warehouse.city)) ??
          [...ctx.refs.cities.values()][0];
        const row = dataOf(
          await ctx.post(`${INVENTORY}/wareHouse`, {
            name: warehouse.name,
            phone: warehouse.phone,
            country: 'السعودية',
            city_id: cityId,
            street: warehouse.street,
            email: warehouse.email,
          }),
        );
        return { id: row?.id, name: warehouse.name };
      },
    });
  }

  const config = dataOf(await ctx.get(`${INVENTORY}/wareHouse/config`)) ?? {};
  const warehouses = await ctx.list(`${INVENTORY}/wareHouse`);
  const find = (rows, name) =>
    (rows ?? []).find((row) => norm(row.name) === norm(name))?.id;
  const tax = vat(ctx);
  await ensureEach(ctx, 'products', PRODUCTS, {
    keyOf: (product) => product.code,
    existing: indexBy(
      await ctx.list(`${INVENTORY}/product`),
      (row) => row.code,
    ),
    create: async (product) => {
      const unitId = find(config.productUnits, product.unit);
      const warehouse = WAREHOUSES.find((w) => w.key === product.wh);
      const body = {
        account_tree_id: account(ctx, '01.02.06'),
        name: product.name,
        details: product.details,
        code: product.code,
        purchase_price: product.purchase,
        for_sale: product.sale !== null,
        ...(product.sale !== null && { selling_price: product.sale }),
        tax_id: tax?.id,
        purchase_unit_id: unitId,
        product_unit_id: unitId,
        alert_quantity: product.alert,
        tax_type: 'excluded',
        product_brand_id: find(config.productBrands, product.brand),
        product_category_id: find(config.productCategories, product.category),
        ware_house_id: find(warehouses, warehouse?.name),
        product_type: 'product',
      };
      const row = dataOf(await ctx.post(`${INVENTORY}/product`, body));
      return { id: row?.id, code: product.code, name: product.name };
    },
  });
}

const term = (ctx, kind) =>
  ctx.refs.paymentTerms.find((row) =>
    kind === 'cash' ? Number(row.num_days) === 0 : Number(row.num_days) > 0,
  )?.id ?? ctx.refs.paymentTerms[0]?.id;

function invoiceBody(ctx, invoice, products, suppliers) {
  const tax = vat(ctx);
  const due = invoice.term === 'cash' ? invoice.release : invoice.release + 30;
  return {
    invoice_number: invoice.number,
    payment_term_id: term(ctx, invoice.term),
    supplier_id: suppliers.get(invoice.supplier),
    release_date: day(invoice.release),
    due_date: day(due),
    supply_date: day(invoice.supply ?? invoice.release),
    products: invoice.lines.map(([code, count, price]) => {
      const product = products.get(norm(code));
      if (!product) throw new Error(`product ${code} missing`);
      return {
        product_id: product,
        count,
        price_unit: Number(price).toFixed(2),
        discount_value: null,
        discount_type: 'fixed',
        tax_id: tax?.id ?? null,
        VAT_percent: tax ? Number(tax.value) : null,
      };
    }),
  };
}

export async function purchases(ctx) {
  await ensureEach(ctx, 'suppliers', SUPPLIERS, {
    keyOf: (supplier) => supplier.phone,
    existing: indexBy(
      await ctx.list(`${INVENTORY}/supplier`),
      (row) => row.phone,
    ),
    create: async (supplier) => {
      const { key, ...body } = supplier;
      const row = dataOf(await ctx.post(`${INVENTORY}/supplier`, body));
      return { id: row?.id, key, name: supplier.company_name };
    },
  });
  const supplierRows = await ctx.list(`${INVENTORY}/supplier`);
  const suppliers = new Map(
    SUPPLIERS.map((s) => [
      s.key,
      supplierRows.find((row) => String(row.phone).endsWith(s.phone.slice(-9)))
        ?.id,
    ]),
  );
  const products = indexBy(
    await ctx.list(`${INVENTORY}/product`),
    (row) => row.code,
  );

  const existing = await ctx.list(`${INVOICES}/purchases`);
  await ensureEach(ctx, 'purchases', PURCHASES, {
    keyOf: (invoice) => invoice.number,
    existing: indexBy(existing, (row) => row.invoice_number),
    create: async (invoice) => {
      const row = dataOf(
        await ctx.post(
          `${INVOICES}/purchases`,
          invoiceBody(ctx, invoice, products, suppliers),
        ),
      );
      return { id: row?.id ?? null, number: invoice.number };
    },
  });

  // Payments of the unpaid invoices that the data marks as paid (fully or in part).
  const listed = await ctx.list(`${INVOICES}/purchases`);
  for (const invoice of PURCHASES.filter((p) => p.pay)) {
    const row = listed.find((r) => r.invoice_number === invoice.number);
    const key = `${invoice.number} payment`;
    if (!row) continue;
    if (
      row.status !== 'approved' ||
      ctx.manifest.records.purchase_payments?.[key]
    ) {
      ctx.existing('purchase_payments', key, row.id);
      continue;
    }
    try {
      const amount =
        invoice.pay === 'full' ? Number(row.remaining_balance) : invoice.pay;
      const paid = dataOf(
        await ctx.post('business/ERP/Accounting/billPayments', {
          account_tree_id: account(
            ctx,
            invoice.term === 'cash' ? '01.02.01.01' : '01.02.02.01',
          ),
          accounting_invoice_id: row.id,
          supplier_id: suppliers.get(invoice.supplier),
          amount_paid: Number(amount).toFixed(2),
          remaining_balance: 0,
          date: day(invoice.release + 1),
          description: `سداد فاتورة المورد ${invoice.number}`,
        }),
      );
      ctx.created('purchase_payments', key, {
        id: paid?.id ?? null,
        invoice: invoice.number,
        amount: Number(amount),
      });
    } catch (error) {
      ctx.failed('purchase_payments', key, error);
    }
  }

  const purchasesNow = await ctx.list(`${INVOICES}/purchases`);
  const returned = await ctx.list(`${INVOICES}/returned`);
  await ensureEach(ctx, 'purchase_returns', RETURNS, {
    keyOf: (invoice) => invoice.number,
    existing: indexBy(returned, (row) => row.invoice_number),
    create: async (invoice) => {
      const parent = purchasesNow.find(
        (row) => row.invoice_number === invoice.parent,
      );
      if (!parent?.unique_id)
        throw new Error(`purchase ${invoice.parent} missing`);
      const body = {
        ...invoiceBody(ctx, { ...invoice, term: 'cash' }, products, suppliers),
        parent_invoice_id: parent.unique_id,
        account_paid_id: account(ctx, '01.02.01.01'),
      };
      const row = dataOf(await ctx.post(`${INVOICES}/returned`, body));
      return { id: row?.id, number: invoice.number, parent: invoice.parent };
    },
  });
}

/** One stock count of the first warehouse (the API needs a scan of the count sheet). */
export async function stocking(ctx) {
  const rows = await ctx.list(`${INVENTORY}/stocking`);
  const key = 'جرد نهاية الشهر - مستودع أبحر';
  if (
    rows.some((row) => norm(row.description) === norm(key)) ||
    ctx.manifest.records.stocking?.[key]
  ) {
    ctx.existing('stocking', key, rows[0]?.id);
    return;
  }
  try {
    const warehouses = await ctx.list(`${INVENTORY}/wareHouse`);
    const warehouse = warehouses.find(
      (row) => norm(row.name) === norm(WAREHOUSES[0].name),
    );
    if (!warehouse) throw new Error('warehouse missing');
    const detail = dataOf(
      await ctx.get(`${INVENTORY}/wareHouse/${warehouse.id}`),
    );
    const stock = (detail?.products ?? []).slice(0, 3);
    if (!stock.length)
      throw new Error('the warehouse has no products to count');
    const form = new FormData();
    form.append('ware_house_id', warehouse.id);
    form.append('date', day(-1));
    form.append('revenue_excess_quantities', account(ctx, '04.02.01'));
    form.append('cost_missing_quantities', account(ctx, '05.02.14'));
    form.append('description', key);
    stock.forEach((product, i) => {
      const current = Math.max(
        0,
        Math.round(Number(product.count ?? product.quantity ?? 0)),
      );
      const actual =
        i === 0 ? Math.max(0, current - 2) : i === 1 ? current + 1 : current;
      form.append(
        `products[${i}][product_id]`,
        product.product_id ?? product.id,
      );
      form.append(`products[${i}][current_quantity]`, String(current));
      form.append(`products[${i}][actual_quantity]`, String(actual));
    });
    form.append(
      'file',
      new Blob([countSheetPng()], { type: 'image/png' }),
      'count-sheet.png',
    );
    const row = dataOf(
      await ctx.api.request('POST', `${INVENTORY}/stocking`, {
        form,
        token: ctx.business.token,
      }),
    );
    ctx.created('stocking', key, { id: row?.id });
  } catch (error) {
    ctx.failed('stocking', key, error);
  }
}

/** A small grey PNG that stands for the scanned count sheet. */
function countSheetPng(width = 64, height = 48) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 0; // greyscale
  const raw = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1)
      raw[y * (width + 1) + 1 + x] = y % 8 === 0 ? 180 : 240;
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
