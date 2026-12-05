import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { JOURNAL_SOURCE } from '../../src/accounting/posting/source-types';
import { entryOf } from '../accounting/accounting-fixture';
import {
  createEInvoiceFixture,
  invoiceBody,
  type EInvoiceFixture,
} from './e-invoice-fixture';

const BANKS = '/api/v1/business/ERP/bankAccounts';
const NOTES = '/api/v1/business/ERP/creditorInvoices';
const INVOICES = '/api/v1/business/ERP/electronicInvoices';

describe('ERP bank accounts', () => {
  let f: EInvoiceFixture;
  const bank = {
    bank_name: 'Al Rajhi',
    account_name: 'Main',
    account_number: '123456',
    iban_number: 'SA0380000000608010167519',
  };

  beforeAll(async () => {
    f = await createEInvoiceFixture();
  });
  afterAll(() => f.dispose());

  it('creates, lists, updates and deletes a bank account', async () => {
    const created = await request(f.server())
      .post(BANKS)
      .set(f.business.headers)
      .send(bank)
      .expect(201);
    expect(created.body.message).toBe('Data created successfully');
    expect(created.body.data).toMatchObject({
      ...bank,
      user_id: f.business.id,
    });
    const id = created.body.data.id as string;

    const list = await request(f.server())
      .get(BANKS)
      .set(f.business.headers)
      .expect(200);
    expect(list.body.message).toBe('Data displayed successfully');
    expect(list.body.data).toMatchObject({ per_page: 8, total: 1 });
    expect(list.body.data.data[0].id).toBe(id);

    const updated = await request(f.server())
      .put(`${BANKS}/${id}`)
      .set(f.business.headers)
      .send({ account_name: 'Renamed', bank_name: null })
      .expect(201);
    expect(updated.body.message).toBe('Data created successfully');
    expect(updated.body.data).toMatchObject({
      account_name: 'Renamed',
      bank_name: null,
      account_number: '123456',
    });

    const removed = await request(f.server())
      .delete(`${BANKS}/${id}`)
      .set(f.business.headers)
      .expect(200);
    expect(removed.body).toMatchObject({ message: 'successfully', data: null });
    const after = await request(f.server()).get(BANKS).set(f.business.headers);
    expect(after.body.data.total).toBe(0);
    const row = await f.prisma.bankAccount.findUniqueOrThrow({ where: { id } });
    expect(row.deletedAt).not.toBeNull();
  });

  it('links the bank and network accounts of the chart', async () => {
    const account = await f.prisma.accountTree.findFirstOrThrow({
      where: { userId: f.business.id },
    });
    const ok = await request(f.server())
      .post(BANKS)
      .set(f.business.headers)
      .send({
        ...bank,
        account_tree_bank: account.id,
        account_tree_network: account.id,
      })
      .expect(201);
    expect(ok.body.data.account_tree_bank).toBe(account.id);
    const bad = await request(f.server())
      .post(BANKS)
      .set(f.business.headers)
      .send({ ...bank, account_tree_bank: randomUUID() })
      .expect(400);
    expect(bad.body.message).toBe('The selected account tree bank is invalid.');
  });

  it('validates the body', async () => {
    const missing = await request(f.server())
      .post(BANKS)
      .set(f.business.headers)
      .send({ bank_name: 'x' })
      .expect(400);
    expect(missing.body.message).toContain('account name field is required');
    const long = await request(f.server())
      .post(BANKS)
      .set(f.business.headers)
      .send({ ...bank, iban_number: 'S'.repeat(35) })
      .expect(400);
    expect(long.body.message).toContain('iban number');
    const format = await request(f.server())
      .post(BANKS)
      .set(f.business.headers)
      .send({ ...bank, iban_number: '12345' })
      .expect(400);
    expect(format.body.message).toBe('The iban number format is invalid.');
    const spaced = await request(f.server())
      .post(BANKS)
      .set(f.business.headers)
      .send({ ...bank, iban_number: 'sa03 8000 0000 6080 1016 7519' })
      .expect(201);
    expect(spaced.body.data.iban_number).toBe('SA0380000000608010167519');
    const badUpdate = await request(f.server())
      .put(`${BANKS}/${spaced.body.data.id}`)
      .set(f.business.headers)
      .send({ iban_number: 'not an iban' })
      .expect(400);
    expect(badUpdate.body.message).toBe('The iban number format is invalid.');
  });

  it('searches, shows one account and refuses another business chart account', async () => {
    const created = await request(f.server())
      .post(BANKS)
      .set(f.business.headers)
      .send({ ...bank, bank_name: 'Riyad Bank', account_number: '9003758' })
      .expect(201);
    const id = created.body.data.id as string;
    const search = async (text: string) =>
      (
        await request(f.server())
          .get(`${BANKS}?search=${encodeURIComponent(text)}`)
          .set(f.business.headers)
          .expect(200)
      ).body.data.data.map((row: { id: string }) => row.id);
    expect(await search('riyad')).toContain(id);
    expect(await search('9003758')).toContain(id);
    expect(await search(`#${created.body.data.unique_id}`)).toEqual([id]);
    expect(await search('no-such-bank')).toEqual([]);

    const shown = await request(f.server())
      .get(`${BANKS}/${id}`)
      .set(f.business.headers)
      .expect(200);
    expect(shown.body.data).toMatchObject({ id, bank_name: 'Riyad Bank' });
    const foreign = await request(f.server())
      .get(`${BANKS}/${id}`)
      .set(f.other.headers)
      .expect(200);
    expect(foreign.body.data).toBeNull();

    const otherAccount = await f.prisma.accountTree.findFirstOrThrow({
      where: { userId: f.other.id },
    });
    const refused = await request(f.server())
      .post(BANKS)
      .set(f.business.headers)
      .send({ ...bank, account_tree_network: otherAccount.id })
      .expect(400);
    expect(refused.body.message).toBe(
      'The selected account tree network is invalid.',
    );
    const refusedUpdate = await request(f.server())
      .put(`${BANKS}/${id}`)
      .set(f.business.headers)
      .send({ account_tree_bank: otherAccount.id })
      .expect(400);
    expect(refusedUpdate.body.message).toBe(
      'The selected account tree bank is invalid.',
    );
  });

  it('offers bank accounts for transfers and settlement (mada / card) accounts for the network', async () => {
    const codes = async (context: string) =>
      (
        await request(f.server())
          .get(
            `/api/v1/business/ERP/Accounting/COA/account-tree/add/available-accounts?context=${context}`,
          )
          .set(f.business.headers)
          .expect(200)
      ).body.data.map((row: { code: string }) => row.code);
    const bank = await codes('bank_account');
    const network = await codes('network_account');
    expect(bank).toContain('01.02.02.01');
    expect(bank).not.toContain('01.02.01.03');
    expect(network).toContain('01.02.01.03');
    expect(network).not.toContain('01.02.02.01');
  });

  it('keeps businesses apart', async () => {
    const created = await request(f.server())
      .post(BANKS)
      .set(f.business.headers)
      .send(bank)
      .expect(201);
    const id = created.body.data.id as string;
    const update = await request(f.server())
      .put(`${BANKS}/${id}`)
      .set(f.other.headers)
      .send({ account_name: 'Hijack' })
      .expect(400);
    expect(update.body.message).toBe(
      'The selected record does not belong to the authenticated user.',
    );
    await request(f.server())
      .delete(`${BANKS}/${id}`)
      .set(f.other.headers)
      .expect(200);
    const row = await f.prisma.bankAccount.findUniqueOrThrow({ where: { id } });
    expect(row.deletedAt).toBeNull();
    const unknown = await request(f.server())
      .put(`${BANKS}/${randomUUID()}`)
      .set(f.business.headers)
      .send({})
      .expect(400);
    expect(unknown.body.message).toBe('The selected id is invalid.');
    const other = await request(f.server()).get(BANKS).set(f.other.headers);
    expect(other.body.data.total).toBe(0);
  });
});

describe('Credit notes', () => {
  let f: EInvoiceFixture;
  let invoiceId: string;
  const note = (extra: Record<string, unknown> = {}) => {
    const { invoice_type: _type, ...body } = invoiceBody(f);
    return {
      ...body,
      electronic_invoice_id: invoiceId,
      payment_method: [{ id: f.methods.Cash, amount: 115 }],
      items: [{ ...body.items[0], quantity: 1 }],
      ...extra,
    };
  };
  const post = (body: object, headers = f.business.headers) =>
    request(f.server()).post(NOTES).set(headers).send(body);

  beforeAll(async () => {
    f = await createEInvoiceFixture();
    invoiceId = (
      await request(f.server())
        .post(INVOICES)
        .set(f.business.headers)
        .send(invoiceBody(f))
        .expect(201)
    ).body.data.id;
  });
  afterAll(() => f.dispose());

  it('creates a credit note, books the reverse entry and keeps the old stock behaviour', async () => {
    const stockBefore = (
      await f.prisma.product.findUniqueOrThrow({ where: { id: f.productId } })
    ).count;
    const res = await post(note()).expect(201);
    expect(res.body.message).toBe('Data created successfully');
    expect(res.body.data).toMatchObject({
      electronic_invoice_id: invoiceId,
      total_taxable: '100.00',
      total_VAT: '15.00',
      total_including_VAT: '115.00',
      user_id: f.business.id,
    });
    const lines = await f.prisma.electronicInvoiceProduct.findMany({
      where: { invoiceableId: res.body.data.id },
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      type: 'returned',
      electronicInvoiceId: invoiceId,
    });

    const [entry] = await entryOf(
      f.prisma,
      JOURNAL_SOURCE.CREDITOR_EINVOICE,
      res.body.data.id,
    );
    expect(entry.debit.toFixed(2)).toBe('115.00');
    expect(entry.credit.toFixed(2)).toBe('115.00');

    // The old code decrements the stock again on a return (kept, see the report).
    const stockAfter = (
      await f.prisma.product.findUniqueOrThrow({ where: { id: f.productId } })
    ).count;
    expect(stockAfter).toBe(stockBefore - 1);

    const document = await f.prisma.zatcaDocument.findFirstOrThrow({
      where: { creditorEInvoiceId: res.body.data.id },
    });
    expect(document.status).toBe('notOnboarded');
  });

  it('applies the discount of the note', async () => {
    const res = await post(
      note({ discount_percent: 10, discount_type: 'percent' }),
    ).expect(201);
    expect(res.body.data).toMatchObject({
      discount_percent: '10.00',
      discount_amount: '11.50',
      finalPriceAfterDiscount: '103.50',
      discount_type: 'percent',
    });
  });

  it('validates the request', async () => {
    const unknown = await post(
      note({ electronic_invoice_id: randomUUID() }),
    ).expect(400);
    expect(unknown.body.message).toBe(
      'The selected electronic invoice id is invalid.',
    );
    const foreign = await post(note(), f.other.headers).expect(400);
    expect(foreign.body.message).toContain(
      'The selected electronic invoice id is invalid.',
    );
    const percent = await post(note({ discount_type: 'percent' })).expect(400);
    expect(percent.body.message).toContain(
      'discount percent field is required',
    );
    const noProduct = await post(
      note({
        items: [
          {
            price: 1,
            quantity: 1,
            unit: 'x',
            item_name: 'a',
            tax_id: f.taxId,
            category_name: 'c',
          },
        ],
      }),
    ).expect(400);
    expect(noProduct.body.message).toContain('product id');
    const noItems = await post({ ...note(), items: undefined }).expect(500);
    expect(noItems.body.message).toBe('Some problem please try again');
  });
});
