import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { JOURNAL_SOURCE } from '../../src/accounting/posting/source-types';
import { entryOf } from '../accounting/accounting-fixture';
import {
  createEInvoiceFixture,
  invoiceBody,
  type EInvoiceFixture,
} from './e-invoice-fixture';

const BASE = '/api/v1/business/ERP/electronicInvoices';

/** `YYYY-MM-DD`, `days` from now (UTC; a margin of days keeps it on the right side of today). */
const dayFromNow = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

describe('Electronic invoices', () => {
  let f: EInvoiceFixture;
  const post = (body: object, headers = f.business.headers) =>
    request(f.server()).post(BASE).set(headers).send(body);
  const get = (path: string, headers = f.business.headers) =>
    request(f.server()).get(`${BASE}${path}`).set(headers);

  beforeAll(async () => {
    f = await createEInvoiceFixture();
  });
  afterAll(() => f.dispose());

  describe('create', () => {
    it('prices the lines, books the journal, takes stock out and marks ZATCA not onboarded', async () => {
      const res = await post(invoiceBody(f)).expect(201);
      expect(res.body.message).toBe('Data created successfully');
      const invoice = res.body.data;
      expect(invoice).toMatchObject({
        status: 'paid',
        total_taxable: '200.00',
        total_VAT: '30.00',
        total_including_VAT: '230.00',
        client_name: 'Customer Co',
        client_tax_number: '311111111100003',
        invoice_type: 'simplified',
        from: f.business.id,
        is_draft: 0,
      });
      expect(invoice.payment_methods).toEqual([
        { id: f.methods.Cash, amount: 230, name: 'Cash' },
      ]);

      const product = await f.prisma.product.findUniqueOrThrow({
        where: { id: f.productId },
      });
      expect(product.count).toBe(48);

      const [entry] = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.EINVOICE,
        invoice.id,
      );
      expect(entry.debit.toFixed(2)).toBe('230.00');
      expect(entry.credit.toFixed(2)).toBe('230.00');

      const document = await f.prisma.zatcaDocument.findFirstOrThrow({
        where: { electronicInvoiceId: invoice.id },
      });
      expect(document.status).toBe('notOnboarded');
      expect(document.signedXml).toBeNull();
      expect(f.queue.jobs).toHaveLength(0);
    });

    it('is unpaid without amounts and partially paid with some', async () => {
      const unpaid = await post(
        invoiceBody(f, {
          payment_method: [{ id: f.methods.Bank, bank_id: randomUUID() }],
        }),
      ).expect(201);
      expect(unpaid.body.data.status).toBe('unpaid');
      const partial = await post(
        invoiceBody(f, {
          payment_method: [{ id: f.methods.Cash, amount: 50 }],
        }),
      ).expect(201);
      expect(partial.body.data.status).toBe('partiallyPaid');
    });

    it('takes the form fields: dates, customer, no VAT, insurance, unpaid without payment lines', async () => {
      const res = await post(
        invoiceBody(f, {
          invoice_type: 'tax',
          date: dayFromNow(3),
          supply_date: '2026-11-19',
          client_name: 'Typed Name',
          client_phone: '966500000001',
          client_tax_number: '322222222200003',
          client_email: 'typed@example.com',
          has_vat: false,
          discount: 10,
          discount_type: 'percent',
          insurance: 75.5,
          payment_method: undefined,
        }),
      ).expect(201);
      expect(res.body.data).toMatchObject({
        status: 'unpaid',
        date: dayFromNow(3),
        supply_date: '2026-11-19',
        client_name: 'Typed Name',
        client_phone: '966500000001',
        client_tax_number: '322222222200003',
        client_email: 'typed@example.com',
        total_taxable: '180.00',
        total_VAT: '0.00',
        total_including_VAT: '180.00',
        total_discount: '20.00',
        partial_payment: '0.00',
        remaining_balance: '180.00',
        insurance_amount: '75.50',
        coupon_code: null,
        payment_methods: [],
      });
      const lines = await f.prisma.electronicInvoiceProduct.findMany({
        where: { invoiceableId: res.body.data.id },
      });
      expect(lines).toHaveLength(1);
      expect(lines[0].taxId).toBeNull();
      expect(lines[0].taxPercent.toFixed(2)).toBe('0.00');
    });

    it('takes a percent discount off before VAT', async () => {
      const res = await post(
        invoiceBody(f, { discount: 10, discount_type: 'percent' }),
      ).expect(201);
      expect(res.body.data).toMatchObject({
        total_taxable: '180.00',
        total_VAT: '27.00',
        total_including_VAT: '207.00',
        discount_type: 'percent',
      });
    });

    it('uses the line price for a service that is not a product of the business', async () => {
      const other = await f.prisma.product.create({
        data: {
          userId: f.business.id,
          name: 'Service',
          code: 'SRV',
          count: 5,
          forSale: false,
          sellingPrice: 999,
        },
      });
      const res = await post(
        invoiceBody(f, {
          items: [
            {
              product_id: other.id,
              price: 40,
              quantity: 1,
              unit: 'x',
              item_name: 'Service',
              tax_id: f.taxId,
              category_name: 'Services',
            },
          ],
          payment_method: [{ id: f.methods.Cash, amount: 46 }],
        }),
      ).expect(201);
      expect(res.body.data.total_including_VAT).toBe('46.00');
    });

    it('saves a sales line without a product (a service): line price, no stock moves', async () => {
      const before = await f.prisma.product.findUniqueOrThrow({
        where: { id: f.productId },
      });
      const res = await post(
        invoiceBody(f, {
          items: [
            {
              price: 50,
              quantity: 2,
              unit: 'x',
              item_name: 'Cleaning',
              tax_id: f.taxId,
              category_name: 'Services',
            },
          ],
          payment_method: [{ id: f.methods.Cash, amount: 115 }],
        }),
      ).expect(201);
      expect(res.body.data.total_including_VAT).toBe('115.00');
      const lines = await f.prisma.electronicInvoiceProduct.findMany({
        where: { invoiceableId: res.body.data.id },
      });
      expect(lines.map((line) => [line.itemId, line.itemName])).toEqual([
        [null, 'Cleaning'],
      ]);
      const after = await f.prisma.product.findUniqueOrThrow({
        where: { id: f.productId },
      });
      expect(after.count).toEqual(before.count);
    });
  });

  describe('validation (400 messages)', () => {
    it('asks for the customer data of a tax invoice', async () => {
      const res = await post(invoiceBody(f, { invoice_type: 'tax' })).expect(
        400,
      );
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('client tax number field is required');
      expect(res.body.message).toContain('client name field is required');
    });

    it('rejects a bad tax number', async () => {
      const res = await post(
        invoiceBody(f, {
          invoice_type: 'tax',
          client_tax_number: '123',
          client_name: 'A',
          client_phone: '1',
        }),
      ).expect(400);
      expect(res.body.message).toContain('الرقم الضريبي');
    });

    it('requires the bank for a Bank payment and amount for Cash', async () => {
      const bank = await post(
        invoiceBody(f, { payment_method: [{ id: f.methods.Bank }] }),
      ).expect(400);
      expect(bank.body.message).toBe(
        'The payment_method.0.bank_id field is required when payment method is Bank.',
      );
      const cash = await post(
        invoiceBody(f, { payment_method: [{ id: f.methods.Cash }] }),
      ).expect(400);
      expect(cash.body.message).toContain('payment_method.0.amount');
    });

    it('rejects a customer that is not yours or does not exist', async () => {
      const foreign = await post(invoiceBody(f), f.other.headers).expect(400);
      expect(foreign.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );
      const missing = await post(invoiceBody(f, { to: randomUUID() })).expect(
        400,
      );
      expect(missing.body.message).toBe('The selected to is invalid.');
    });

    it('rejects a product that is out of stock', async () => {
      const empty = await f.prisma.product.create({
        data: { userId: f.business.id, name: 'Empty', code: 'E0', count: 0 },
      });
      const body = invoiceBody(f);
      body.items[0].product_id = empty.id;
      const res = await post(body).expect(400);
      expect(res.body.message).toBe(
        'المنتج المحدد لا يحتوي على كمية كافية للبيع.',
      );
    });

    it('needs a discount type with a discount, and the required fields of each line', async () => {
      const res = await post(invoiceBody(f, { discount: 5 })).expect(400);
      expect(res.body.message).toContain('discount type field is required');
      const line = await post(
        invoiceBody(f, { items: [{ product_id: f.productId }] }),
      ).expect(400);
      expect(line.body.message).toContain('price');
      const type = await post(invoiceBody(f, { invoice_type: 'x' })).expect(
        400,
      );
      expect(type.body.message).toBe('The selected invoice type is invalid.');
    });

    it('needs the tax of each line unless the invoice has no VAT', async () => {
      const body = invoiceBody(f);
      delete (body.items[0] as { tax_id?: string }).tax_id;
      const res = await post(body).expect(400);
      expect(res.body.message).toBe('The items.0.tax id field is required.');
      await post({ ...body, has_vat: false }).expect(201);
    });

    it('checks the new optional fields', async () => {
      const date = await post(invoiceBody(f, { date: 'soon' })).expect(400);
      expect(date.body.message).toContain('date');
      // The invoice date is today or later; the supply date may be earlier.
      const past = await post(
        invoiceBody(f, { date: dayFromNow(-3), supply_date: dayFromNow(-3) }),
      ).expect(400);
      expect(past.body.message).toContain('after or equal to');
      await post(
        invoiceBody(f, { date: dayFromNow(1), supply_date: dayFromNow(-3) }),
      ).expect(201);
      const insurance = await post(invoiceBody(f, { insurance: -1 })).expect(
        400,
      );
      expect(insurance.body.message).toContain('insurance');
    });

    it('answers the old 500 when the lines are missing', async () => {
      const res = await post({
        invoice_type: 'simplified',
        to: f.tenantId,
      }).expect(500);
      expect(res.body.message).toBe('Some problem please try again');
    });

    it('needs a business token', async () => {
      await request(f.server()).post(BASE).send(invoiceBody(f)).expect(401);
    });
  });

  describe('read', () => {
    let invoiceId: string;

    beforeAll(async () => {
      invoiceId = (await post(invoiceBody(f)).expect(201)).body.data.id;
    });

    it('lists as a plain array with the lines (per_page defaults to 0)', async () => {
      const res = await get('').expect(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      const found = res.body.data.find(
        (row: { id: string }) => row.id === invoiceId,
      );
      expect(found.products).toHaveLength(1);
      expect(found.products[0]).toMatchObject({
        item_name: 'Room night',
        total_price: '200.00',
        final_with_VAT: '230.00',
        type: 'selling',
      });
      expect(found.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('filters by status, invoice type and invoice date', async () => {
      const ids = async (query: string) =>
        (await get(`?${query}`).expect(200)).body.data.map(
          (row: { id: string }) => row.id,
        );
      const today = new Date().toISOString().slice(0, 10);

      expect(await ids('status=paid')).toContain(invoiceId);
      expect(await ids('status=unpaid')).not.toContain(invoiceId);
      expect(await ids('invoice_type=simplified')).toContain(invoiceId);
      expect(await ids('invoice_type=tax')).not.toContain(invoiceId);
      expect(await ids('from_date=2999-01-01')).toEqual([]);
      expect(await ids('to_date=2000-01-01')).toEqual([]);
      expect(await ids(`from_date=${today}&to_date=2999-01-01`)).toContain(
        invoiceId,
      );
      expect(await ids('status=nope')).toEqual([]);
      const row = await f.prisma.electronicInvoice.findUniqueOrThrow({
        where: { id: invoiceId },
      });
      expect(await ids(`search=%23${row.uniqueId}`)).toEqual([invoiceId]);
      expect(await ids(`search=${row.uniqueId}`)).toContain(invoiceId);
      expect(await ids('search=customer%20co')).toContain(invoiceId);
      expect(await ids('search=nobody-like-this')).toEqual([]);
      expect(
        (await get(`?search=${row.uniqueId}`, f.other.headers)).body.data,
      ).toEqual([]);
      expect(await ids('from_date=soon')).toEqual([]);
    });

    it('paginates with per_page and keeps businesses apart', async () => {
      const page = await get('?per_page=2').expect(200);
      expect(page.body.data).toMatchObject({ per_page: 2, current_page: 1 });
      expect(page.body.data.data).toHaveLength(2);
      const other = await get('', f.other.headers).expect(200);
      expect(other.body.data).toEqual([]);
    });

    it('shows one invoice, or null data for an unknown or foreign id', async () => {
      const own = await get(`/${invoiceId}`).expect(200);
      expect(own.body.data.id).toBe(invoiceId);
      expect(own.body.data.products).toHaveLength(1);
      const foreign = await get(`/${invoiceId}`, f.other.headers).expect(200);
      expect(foreign.body.data).toBeNull();
      // Shadowed in the old routes: these paths are answered by `show`.
      const shadowed = await get('/payment-methods').expect(200);
      expect(shadowed.body).toMatchObject({ message: 'ok', data: null });
    });

    it('lists the invoices that contain a product', async () => {
      const res = await get(`/product/${f.productId}`).expect(200);
      const row = res.body.data.find(
        (line: { invoiceable_id: string }) => line.invoiceable_id === invoiceId,
      );
      expect(row).toMatchObject({
        item_id: f.productId,
        from: f.business.id,
        total_VAT: '30.00',
        electronic_invoice_id: null,
        is_draft: 0,
      });
      expect(row.id).not.toBe(invoiceId);
      const foreign = await get(`/product/${f.productId}`, f.other.headers);
      expect(foreign.body.data).toEqual([]);
    });
  });

  describe('payment', () => {
    let invoiceId: string;
    const pay = (id: string, body: object, headers = f.business.headers) =>
      request(f.server()).put(`${BASE}/pay/${id}`).set(headers).send(body);

    beforeAll(async () => {
      const created = await post(
        invoiceBody(f, {
          payment_method: [{ id: f.methods.Cash, amount: 30 }],
        }),
      ).expect(201);
      invoiceId = created.body.data.id;
      // The paid part and the balance are filled when the invoice is created.
      expect(created.body.data).toMatchObject({
        partial_payment: '30.00',
        remaining_balance: '200.00',
      });
    });

    it('shows the payment details with the receiving accounts', async () => {
      const res = await get(`/payment-details/${invoiceId}`).expect(200);
      expect(res.body.message).toBe('Payment details retrieved successfully.');
      expect(res.body.data['0']).toMatchObject({
        entity: 'Customer Co',
        remaining_balance: '200.00',
      });
      expect(Array.isArray(res.body.data.accounts)).toBe(true);
      expect(res.body.data.accounts.length).toBeGreaterThan(0);
      expect(res.body.data.accounts[0]).toEqual({
        id: expect.any(String),
        name: expect.any(String),
      });
    });

    it('refuses an unknown or foreign invoice', async () => {
      const unknown = await get(`/payment-details/${randomUUID()}`).expect(400);
      expect(unknown.body.message).toBe('The selected id is invalid.');
      const foreign = await get(
        `/payment-details/${invoiceId}`,
        f.other.headers,
      ).expect(400);
      expect(foreign.body.message).toBe(
        'The attribute does not belong to the authenticated user',
      );
    });

    it('records a payment and updates status and balances', async () => {
      const account = (await get(`/payment-details/${invoiceId}`)).body.data
        .accounts[0].id as string;
      const part = await pay(invoiceId, {
        account_tree_id: account,
        date: '2026-03-01',
        amount: 50,
      }).expect(200);
      expect(part.body).toMatchObject({
        message: 'Payment has been successfully processed.',
        data: true,
      });
      let row = await f.prisma.electronicInvoice.findUniqueOrThrow({
        where: { id: invoiceId },
      });
      expect(row.status).toBe('partiallyPaid');
      expect(row.remainingBalance.toFixed(2)).toBe('150.00');
      // A receipt voucher of the customer, booked: Dr the receiving account, Cr debtors.
      const voucher = await f.prisma.financialBond.findFirstOrThrow({
        where: { electronicInvoiceId: invoiceId },
      });
      expect(voucher).toMatchObject({
        userId: f.business.id,
        bondType: 'catch',
        accountTreeId: account,
        destinationId: f.tenantId,
        destinationName: 'Customer Co',
        deletedAt: null,
      });
      expect(voucher.amount?.toFixed(2)).toBe('50.00');
      const [entry] = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.FINANCIAL_BOND,
        voucher.id,
      );
      expect(entry.debit.toFixed(2)).toBe('50.00');
      expect(entry.credit.toFixed(2)).toBe('50.00');
      expect(entry.lines.debtors).toBe('0.00/50.00');
      expect(Object.values(entry.lines)).toContain('50.00/0.00');
      await pay(invoiceId, {
        account_tree_id: account,
        date: '2026-03-01',
        amount: 150,
      }).expect(200);
      row = await f.prisma.electronicInvoice.findUniqueOrThrow({
        where: { id: invoiceId },
      });
      expect(row.status).toBe('paid');
      expect(row.partialPayment.toFixed(2)).toBe('230.00');
      expect(row.remainingBalance.toFixed(2)).toBe('0.00');
    });

    it('refuses more than the remaining balance and bad input', async () => {
      const account = (await get(`/payment-details/${invoiceId}`)).body.data
        .accounts[0].id as string;
      const over = await pay(invoiceId, {
        account_tree_id: account,
        date: '2026-03-01',
        amount: 1,
      }).expect(400);
      expect(over.body.message).toBe(
        'The amount cannot exceed the remaining balance of the invoice.',
      );
      const small = await pay(invoiceId, {
        account_tree_id: account,
        date: '2026-03-01',
        amount: 0,
      }).expect(400);
      expect(small.body.message).toBe('The amount must be at least 0.01.');
      const noAccount = await pay(invoiceId, {
        date: '2026-03-01',
        amount: 1,
      }).expect(400);
      expect(noAccount.body.message).toBe(
        'The account tree id field is required.',
      );
      const noId = await request(f.server())
        .put(`${BASE}/pay`)
        .set(f.business.headers)
        .send({ account_tree_id: account, date: '2026-03-01', amount: 1 })
        .expect(400);
      expect(noId.body.message).toBe('The id field is required.');
    });
  });
});
