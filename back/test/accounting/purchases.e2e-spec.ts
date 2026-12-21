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

describe('Purchase invoices and bill payments (e2e)', () => {
  let f: Fixture;
  let H: Record<string, string>;
  let supplier: { id: string; name: string };
  let otherSupplier: { id: string };
  let product: { id: string };
  let otherProduct: { id: string };
  let term: { id: string };
  let rent: string;
  let cash: string;
  let invoiceId: string;
  let invoiceUnique: string;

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
    otherSupplier = await createSupplier(f.prisma, f.other.id);
    product = await createProduct(f.prisma, f.business.id);
    otherProduct = await createProduct(f.prisma, f.other.id);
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

  it('needs a business login and lists the payment terms', async () => {
    await request(f.server())
      .get(`${BASE}/accountingInvoice/purchases`)
      .expect(401);
    const res = await request(f.server())
      .get(`${BASE}/accountingInvoice/payment-terms`)
      .set(H)
      .expect(200);
    expect(res.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: term.id, num_days: 30 }),
      ]),
    );
  });

  describe('purchase invoice', () => {
    it('stores it, adds stock and books a balanced entry', async () => {
      const res = await purchases().send(invoice()).expect(201);
      expect(res.body.message).toBe('Data created successfully');
      // line 1: 2 x 50 = 100, 10% off = 90, VAT 13.50 -> 103.50; line 2: 20 + 3 = 23
      expect(res.body.data.productInvoice).toEqual({
        total_discount: 10,
        total_taxable: 110,
        total_VAT: 16.5,
        total_balance: 126.5,
      });
      const row = res.body.data.invoice;
      expect(row).toMatchObject({
        invoice_number: 'INV-1',
        status: 'approved',
        type: 'purchase',
        release_date: '2025-06-01',
        total_balance: '126.50',
        remaining_balance: '126.50',
        supplier_name: supplier.name,
        have_returned: 0,
      });
      invoiceId = row.id;
      invoiceUnique = row.unique_id;
      expect(invoiceUnique).toMatch(/^BIL\d{6}$/);
      expect(
        (
          await f.prisma.product.findUniqueOrThrow({
            where: { id: product.id },
          })
        ).count,
      ).toBe(3);

      const [entry] = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.ACCOUNTING_INVOICE,
        invoiceId,
      );
      expect(entry.lines).toEqual({
        rent_expenses: '90.00/0.00',
        inventory: '20.00/0.00',
        value_added_tax_payable: '16.50/0.00',
        creditors: '0.00/126.50',
      });
      expect(entry.debit.eq(entry.credit)).toBe(true);
      expect(entry.journal.userId).toBe(f.business.id);
    });

    it('refuses what the old request refused', async () => {
      const dup = await purchases().send(invoice()).expect(400);
      expect(dup.body.message).toBe(
        'The invoice number must be unique for this user.',
      );
      const foreignSupplier = await purchases()
        .send(invoice({ invoice_number: 'X', supplier_id: otherSupplier.id }))
        .expect(400);
      expect(foreignSupplier.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );
      const foreignProduct = await purchases()
        .send(
          invoice({
            invoice_number: 'X',
            products: [
              { product_id: otherProduct.id, count: 1, price_unit: 1 },
            ],
          }),
        )
        .expect(400);
      expect(foreignProduct.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );
      const empty = await purchases().send({}).expect(400);
      expect(empty.body.message).toBe(
        'The invoice number field is required. \n The payment term id field is required. \n The supplier id field is required. \n The products field is required.',
      );
      const badLine = await purchases()
        .send(
          invoice({
            invoice_number: 'Y',
            products: [
              { product_id: product.id, count: 'two', price_unit: -1 },
            ],
          }),
        )
        .expect(400);
      expect(badLine.body.message).toContain(
        'The products.0.count must be an integer.',
      );
      expect(
        await f.prisma.accountingInvoice.count({
          where: { userId: f.business.id },
        }),
      ).toBe(1);
    });

    it('lists, paginates and shows its own invoices only', async () => {
      const plain = await request(f.server())
        .get(`${BASE}/accountingInvoice/purchases`)
        .set(H)
        .expect(200);
      expect(plain.body.data).toHaveLength(1);
      expect(plain.body.data[0]).toMatchObject({
        id: invoiceId,
        supplier: { id: supplier.id },
        user: { id: f.business.id },
        products: expect.any(Array),
      });
      expect(plain.body.data[0].products).toHaveLength(2);
      expect(plain.body.data[0].products[0]).toHaveProperty(
        'priceAfterDiscount',
      );
      const paged = await request(f.server())
        .get(`${BASE}/accountingInvoice/purchases?per_page=1`)
        .set(H)
        .expect(200);
      expect(paged.body.data).toMatchObject({
        current_page: 1,
        per_page: 1,
        total: 1,
      });

      const shown = await request(f.server())
        .get(`${BASE}/accountingInvoice/purchases/${invoiceId}`)
        .set(H)
        .expect(200);
      expect(shown.body.message).toBe('successfully');
      expect(shown.body.data.payment_term).toMatchObject({ id: term.id });
      const theirs = await request(f.server())
        .get(`${BASE}/accountingInvoice/purchases/${invoiceId}`)
        .set(f.other.headers)
        .expect(200);
      expect(theirs.body.data).toBeNull();
      const none = await request(f.server())
        .get(`${BASE}/accountingInvoice/purchases`)
        .set(f.other.headers)
        .expect(200);
      expect(none.body.data).toEqual([]);
    });

    it('searches by invoice number, readable id or supplier name', async () => {
      const search = (text: string, headers = H) =>
        request(f.server())
          .get(`${BASE}/accountingInvoice/purchases`)
          .query({ search: text })
          .set(headers)
          .expect(200);
      for (const text of [
        'inv-1',
        invoiceUnique,
        `#${invoiceUnique}`,
        supplier.name,
      ]) {
        const res = await search(text);
        expect(res.body.data.map((row: { id: string }) => row.id)).toEqual([
          invoiceId,
        ]);
      }
      expect((await search('no-such-invoice')).body.data).toEqual([]);
      expect((await search('INV-1', f.other.headers)).body.data).toEqual([]);
    });

    it('lists the product lines of an invoice', async () => {
      const res = await request(f.server())
        .get(`${BASE}/accountingInvoice/productInvoices/${invoiceId}`)
        .set(H)
        .expect(200);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.data[0]).toEqual(
        expect.objectContaining({
          product_name: expect.objectContaining({ id: product.id }),
          total: expect.any(String),
        }),
      );
      const theirs = await request(f.server())
        .get(`${BASE}/accountingInvoice/productInvoices/${invoiceId}`)
        .set(f.other.headers)
        .expect(200);
      expect(theirs.body.data).toEqual([]);
    });

    it('updates it (201) and re-books the same entry instead of adding one', async () => {
      const res = await request(f.server())
        .put(`${BASE}/accountingInvoice/purchases/${invoiceId}`)
        .set(H)
        .send({
          supplier_id: supplier.id,
          note: 'changed',
          products: [
            {
              product_id: product.id,
              count: 4,
              price_unit: '10.00',
              VAT_percent: 15,
            },
          ],
        })
        .expect(201);
      expect(res.body.message).toBe('ok');
      expect(res.body.data).toMatchObject({
        note: 'changed',
        total_balance: '46.00',
        remaining_balance: '46.00',
      });
      expect(
        await f.prisma.productInvoice.count({ where: { invoiceId } }),
      ).toBe(1);
      // 3 bought before, replaced by 4: the stock holds the new quantity only.
      expect(
        (
          await f.prisma.product.findUniqueOrThrow({
            where: { id: product.id },
          })
        ).count,
      ).toBe(4);
      const entries = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.ACCOUNTING_INVOICE,
        invoiceId,
      );
      expect(entries).toHaveLength(1);
      expect(entries[0].lines).toEqual({
        inventory: '40.00/0.00',
        value_added_tax_payable: '6.00/0.00',
        creditors: '0.00/46.00',
      });
      const foreign = await request(f.server())
        .put(`${BASE}/accountingInvoice/purchases/${invoiceId}`)
        .set(f.other.headers)
        .send({ supplier_id: otherSupplier.id })
        .expect(400);
      expect(foreign.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );
    });
  });

  describe('bill payments', () => {
    let paymentId: string;
    const pay = (amount: number | string, over: object = {}) =>
      request(f.server())
        .post(`${BASE}/billPayments`)
        .set(H)
        .send({
          account_tree_id: cash,
          accounting_invoice_id: invoiceId,
          supplier_id: supplier.id,
          amount_paid: amount,
          remaining_balance: 0,
          date: '2025-06-10',
          description: 'part',
          ...over,
        });

    it('pays part of the invoice: status, balance, voucher and one entry', async () => {
      const res = await pay('16.00').expect(201);
      expect(res.body.message).toBe('Data created successfully');
      expect(res.body.data).toMatchObject({
        amount_paid: '16.00',
        remaining_balance: '30.00',
        status: 'partially_paid',
        date: '2025-06-10',
      });
      expect(res.body.data.amount_word).toContain('ريال');
      paymentId = res.body.data.id;

      const row = await f.prisma.accountingInvoice.findUniqueOrThrow({
        where: { id: invoiceId },
      });
      expect(row.status).toBe('partially_paid');
      expect(row.remainingBalance.toFixed(2)).toBe('30.00');

      const bond = await f.prisma.financialBond.findFirstOrThrow({
        where: { userId: f.business.id, bondType: 'exchange' },
      });
      expect(bond).toMatchObject({
        destinationId: supplier.id,
        accountTreeId: cash,
      });
      expect(bond.amount?.toFixed(2)).toBe('16.00');
      // The voucher has no entry of its own: the payment's entry is the only one.
      expect(
        await entryOf(f.prisma, JOURNAL_SOURCE.FINANCIAL_BOND, bond.id),
      ).toHaveLength(0);
      const [entry] = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.BILL_PAYMENT,
        paymentId,
      );
      expect(entry.lines).toEqual({
        creditors: '16.00/0.00',
        cash_in_treasury: '0.00/16.00',
      });
    });

    it('refuses to pay more than is left, or nothing', async () => {
      const over = await pay('30.01').expect(400);
      expect(over.body).toEqual({
        success: false,
        message: 'the amount paid is wrong',
      });
      await pay(0).expect(400);
      await pay(-5).expect(400);
      const row = await f.prisma.accountingInvoice.findUniqueOrThrow({
        where: { id: invoiceId },
      });
      expect(row.remainingBalance.toFixed(2)).toBe('30.00');
    });

    it('checks the request fields', async () => {
      const noInvoice = await request(f.server())
        .post(`${BASE}/billPayments`)
        .set(H)
        .send({ account_tree_id: cash, amount_paid: 1, remaining_balance: 0 })
        .expect(400);
      expect(noInvoice.body.message).toBe(
        'The accounting invoice id field is required.',
      );
      const empty = await request(f.server())
        .post(`${BASE}/billPayments`)
        .set(H)
        .send({})
        .expect(400);
      expect(empty.body.message).toBe(
        'The account tree id field is required. \n The amount paid field is required. \n The remaining balance field is required.',
      );
      const foreign = await request(f.server())
        .post(`${BASE}/billPayments`)
        .set(f.other.headers)
        .send({
          account_tree_id: await f.account('cash_in_treasury', f.other.id),
          accounting_invoice_id: invoiceId,
          amount_paid: 1,
          remaining_balance: 0,
        })
        .expect(400);
      expect(foreign.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );
    });

    it('does not let a paid-on invoice be changed or deleted', async () => {
      const del = await request(f.server())
        .delete(`${BASE}/accountingInvoice/purchases/${invoiceId}`)
        .set(H)
        .expect(400);
      expect(del.body).toEqual({
        success: false,
        message: 'invoice_delete_restricted_after_payment',
      });
      await request(f.server())
        .put(`${BASE}/accountingInvoice/purchases/${invoiceId}`)
        .set(H)
        .send({ supplier_id: supplier.id })
        .expect(400);
    });

    it('pays the rest and marks the invoice paid; lists and shows payments', async () => {
      const res = await pay('30.00').expect(201);
      expect(res.body.data).toMatchObject({ remaining_balance: '0.00' });
      expect(
        (
          await f.prisma.accountingInvoice.findUniqueOrThrow({
            where: { id: invoiceId },
          })
        ).status,
      ).toBe('paid');

      const list = await request(f.server())
        .get(`${BASE}/billPayments`)
        .set(H)
        .expect(200);
      expect(list.body.data).toHaveLength(2);
      expect(list.body.data[0]).toMatchObject({
        invoice: { id: invoiceId },
        supplier: { id: supplier.id },
      });
      const shown = await request(f.server())
        .get(`${BASE}/billPayments/${paymentId}`)
        .set(H)
        .expect(200);
      expect(shown.body.data).toMatchObject({
        id: paymentId,
        amount_paid: '16.00',
      });
      const theirs = await request(f.server())
        .get(`${BASE}/billPayments/${paymentId}`)
        .set(f.other.headers)
        .expect(200);
      expect(theirs.body.data).toBeNull();
    });

    it('accepts a creditor notice request and stores nothing (empty old method)', async () => {
      const res = await request(f.server())
        .post(`${BASE}/accountingInvoice/creditorNotice`)
        .set(H)
        .send({
          account_tree_id: cash,
          accounting_invoice_id: invoiceId,
          amount_paid: 5,
          remaining_balance: 1,
        })
        .expect(201);
      expect(res.body).toEqual({
        success: true,
        message: 'Data created successfully',
        data: null,
      });
      await request(f.server())
        .post(`${BASE}/accountingInvoice/creditorNotice`)
        .set(H)
        .send({})
        .expect(400);
    });
  });
});
