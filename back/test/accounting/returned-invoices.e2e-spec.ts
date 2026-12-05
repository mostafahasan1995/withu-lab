import { storageDir } from '../infra/storage-env';
import { rmSync } from 'node:fs';
import request from 'supertest';
import { JOURNAL_SOURCE } from '../../src/accounting/posting/source-types';
import {
  Fixture,
  createFixture,
  createPaymentTerm,
  createProduct,
  createSupplier,
  entryOf,
} from './accounting-fixture';

const BASE = '/api/v1/business/ERP/Accounting';

describe('Returned invoices and invoice Excel (e2e)', () => {
  let f: Fixture;
  let H: Record<string, string>;
  let supplier: { id: string; name: string };
  let product: { id: string };
  let term: { id: string };
  let rent: string;
  let cash: string;

  const invoice = (over: object = {}) => ({
    invoice_number: 'INV-1',
    payment_term_id: term.id,
    supplier_id: supplier.id,
    release_date: '2025-06-01',
    due_date: '2025-07-01',
    note: 'first',
    products: [
      {
        product_id: product.id,
        count: 2,
        price_unit: '50.00',
        discount_value: 10,
        discount_type: 'percent',
        VAT_percent: 15,
        account_tree_id: rent,
      },
      {
        product_id: product.id,
        count: 1,
        price_unit: '20.00',
        VAT_percent: 15,
      },
    ],
    ...over,
  });
  const purchases = () =>
    request(f.server()).post(`${BASE}/accountingInvoice/purchases`).set(H);

  beforeAll(async () => {
    f = await createFixture();
    H = f.business.headers;
    supplier = await createSupplier(f.prisma, f.business.id);
    product = await createProduct(f.prisma, f.business.id);
    term = await createPaymentTerm(f.prisma);
    rent = await f.account('rent_expenses');
    cash = await f.account('cash_in_treasury');
  });
  afterAll(async () => {
    await f.close(async () => {
      await f.prisma.paymentTerm.delete({ where: { id: term.id } });
    });
    rmSync(storageDir, { recursive: true, force: true });
  });

  describe('returned invoices', () => {
    let parentId: string;
    let parentUnique: string;
    const returned = (over: object = {}) =>
      request(f.server())
        .post(`${BASE}/accountingInvoice/returned`)
        .set(H)
        .send({
          invoice_number: 'RET-1',
          payment_term_id: term.id,
          supplier_id: supplier.id,
          release_date: '2025-06-15',
          parent_invoice_id: parentUnique,
          account_paid_id: cash,
          products: [
            {
              product_id: product.id,
              count: 1,
              price_unit: '30.00',
              VAT_percent: 15,
            },
          ],
          ...over,
        });

    beforeAll(async () => {
      const res = await purchases()
        .send(
          invoice({
            invoice_number: 'INV-2',
            products: [
              {
                product_id: product.id,
                count: 5,
                price_unit: '20.00',
                VAT_percent: 15,
              },
            ],
          }),
        )
        .expect(201);
      parentId = res.body.data.invoice.id;
      parentUnique = res.body.data.invoice.unique_id;
    });

    it('returns goods against the invoice: balance, stock, notice and a reversed entry', async () => {
      const stock = (
        await f.prisma.product.findUniqueOrThrow({ where: { id: product.id } })
      ).count;
      const res = await returned().expect(201);
      expect(res.body.message).toBe('Data created successfully');
      expect(res.body.data).toMatchObject({
        type: 'returned',
        status: null,
        parent_invoice_id: parentUnique,
        total_balance: '34.50',
        account_paid_id: cash,
      });

      const parent = await f.prisma.accountingInvoice.findUniqueOrThrow({
        where: { id: parentId },
      });
      expect(parent.haveReturned).toBe(true);
      expect(parent.remainingBalance.toFixed(2)).toBe('80.50');
      expect(
        (
          await f.prisma.product.findUniqueOrThrow({
            where: { id: product.id },
          })
        ).count,
      ).toBe(stock - 1);
      expect(
        await f.prisma.creditorNotice.count({
          where: { to: f.business.id, parentInvoiceId: parentUnique },
        }),
      ).toBe(1);

      const [entry] = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.ACCOUNTING_INVOICE,
        res.body.data.id,
      );
      expect(entry.lines).toEqual({
        creditors: '34.50/0.00',
        inventory: '0.00/30.00',
        value_added_tax_payable: '0.00/4.50',
      });
    });

    it('refuses a return that is too big or for another supplier ("data wrong")', async () => {
      const big = await returned({
        invoice_number: 'RET-2',
        products: [{ product_id: product.id, count: 100, price_unit: '30.00' }],
      }).expect(400);
      expect(big.body).toEqual({ success: false, message: 'data wrong' });
      const wrongSupplier = await request(f.server())
        .post(`${BASE}/accountingInvoice/returned`)
        .set(H)
        .send({
          invoice_number: 'RET-3',
          payment_term_id: term.id,
          supplier_id: (await createSupplier(f.prisma, f.business.id)).id,
          parent_invoice_id: parentUnique,
          account_paid_id: cash,
          products: [{ product_id: product.id, count: 1, price_unit: 1 }],
        })
        .expect(400);
      expect(wrongSupplier.body.message).toBe('data wrong');
      const unknown = await returned({
        invoice_number: 'RET-4',
        parent_invoice_id: 'BIL999999',
      }).expect(400);
      expect(unknown.body.message).toBe(
        'The selected parent invoice id is invalid.',
      );
    });

    it('lists returned invoices (plain array) and has an empty show', async () => {
      const list = await request(f.server())
        .get(`${BASE}/accountingInvoice/returned`)
        .set(H)
        .expect(200);
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0]).toMatchObject({
        type: 'returned',
        parent_invoice_id: parentUnique,
      });
      const show = await request(f.server())
        .get(`${BASE}/accountingInvoice/returned/${list.body.data[0].id}`)
        .set(H)
        .expect(200);
      expect(show.body.data).toBeNull();
      const found = await request(f.server())
        .get(`${BASE}/accountingInvoice/returned`)
        .query({ search: list.body.data[0].invoice_number })
        .set(H)
        .expect(200);
      expect(found.body.data).toHaveLength(1);
      const missing = await request(f.server())
        .get(`${BASE}/accountingInvoice/returned`)
        .query({ search: 'no-such-invoice' })
        .set(H)
        .expect(200);
      expect(missing.body.data).toEqual([]);
      await request(f.server())
        .delete(`${BASE}/accountingInvoice/returned/${list.body.data[0].id}`)
        .set(H)
        .expect(404);
    });

    it('deletes an unpaid purchase invoice, takes its goods out of the stock and cancels its entry', async () => {
      const stock = async () =>
        (
          await f.prisma.product.findUniqueOrThrow({
            where: { id: product.id },
          })
        ).count;
      let expected = await stock();
      for (const line of await f.prisma.productInvoice.findMany({
        where: { invoiceId: parentId, deletedAt: null },
      })) {
        if (line.productId === product.id && expected >= line.count) {
          expected -= line.count;
        }
      }
      await request(f.server())
        .delete(`${BASE}/accountingInvoice/purchases/${parentId}`)
        .set(H)
        .expect(200);
      expect(await stock()).toBe(expected);
      expect(
        await entryOf(f.prisma, JOURNAL_SOURCE.ACCOUNTING_INVOICE, parentId),
      ).toHaveLength(0);
      const gone = await request(f.server())
        .get(`${BASE}/accountingInvoice/purchases/${parentId}`)
        .set(H)
        .expect(200);
      expect(gone.body.data).toBeNull();
      const again = await request(f.server())
        .delete(`${BASE}/accountingInvoice/purchases/${parentId}`)
        .set(H)
        .expect(400);
      expect(again.body.message).toBe('The selected id is invalid.');
    });
  });

  describe('Excel', () => {
    it('exports the invoices, serves the template and imports rows', async () => {
      const exported = await request(f.server())
        .get(`${BASE}/accountingInvoice/export`)
        .set(H)
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(exported.headers['content-disposition']).toContain(
        encodeURIComponent('فاتورة مشتريات.xlsx'),
      );
      await request(f.server())
        .get('/api/v1/business/export')
        .set(H)
        .expect(200);
      await request(f.server())
        .get(`${BASE}/accountingInvoice/export3`)
        .set(H)
        .expect(200);

      const ExcelJS = (await import('exceljs')).default;
      const book = new ExcelJS.Workbook();
      const sheet = book.addWorksheet('S');
      sheet.addRow(['فواتير المشتريات']);
      sheet.addRow([
        'ref',
        'no',
        'supplier',
        'due',
        'release',
        'total',
        'remaining',
        'status',
      ]);
      sheet.addRow([
        'R1',
        'IMP-1',
        supplier.name,
        '2025-08-01',
        '2025-07-01',
        500,
        200,
        'partially_paid',
      ]);
      const buffer = Buffer.from(await book.xlsx.writeBuffer());
      await request(f.server())
        .post(`${BASE}/accountingInvoice/import`)
        .set(H)
        .attach('file', buffer, { filename: 'in.xlsx' })
        .expect(200);
      const imported = await f.prisma.accountingInvoice.findFirstOrThrow({
        where: { userId: f.business.id, invoiceNumber: 'IMP-1' },
      });
      expect(imported).toMatchObject({
        status: 'partially_paid',
        supplierId: supplier.id,
      });
      expect(imported.totalBalance.toFixed(2)).toBe('500.00');
      await request(f.server())
        .post(`${BASE}/accountingInvoice/import`)
        .set(H)
        .expect(400);
    });
  });
});
