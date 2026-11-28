import { storageDir } from '../infra/storage-env';
import { rmSync } from 'node:fs';
import request from 'supertest';
import { JOURNAL_SOURCE } from '../../src/accounting/posting/source-types';
import {
  Fixture,
  createFixture,
  createSupplier,
  entryOf,
} from './accounting-fixture';

const URL = '/api/v1/business/ERP/Accounting/financialBond';

describe('Financial bonds (e2e)', () => {
  let f: Fixture;
  let H: Record<string, string>;
  let cash: string;
  let bank: string;
  let client: { id: string };
  let supplier: { id: string; name: string };
  let otherSupplier: { id: string };

  const store = (body: object) =>
    request(f.server()).post(URL).set(H).send(body);
  const receipt = (over: object = {}) => ({
    account_tree_id: cash,
    bond_type: 'catch',
    destination_id: client.id,
    date: '2025-09-01',
    amount: '125.50',
    description: 'deposit',
    ...over,
  });

  beforeAll(async () => {
    f = await createFixture();
    H = f.business.headers;
    cash = await f.account('cash_in_treasury');
    bank = await f.account('current_bank_account_bank_name');
    client = await f.prisma.businessTenant.create({
      data: { userId: f.business.id, username: 'Guest One' },
    });
    supplier = await createSupplier(f.prisma, f.business.id);
    otherSupplier = await createSupplier(f.prisma, f.other.id);
  });
  afterAll(async () => {
    await f.close();
    rmSync(storageDir, { recursive: true, force: true });
  });

  it('needs a business login', async () => {
    await request(f.server()).get(URL).expect(401);
  });

  describe('receipt vouchers', () => {
    let id: string;

    it('stores a receipt for a client: words, destination and a balanced entry', async () => {
      const res = await store(receipt()).expect(201);
      expect(res.body.message).toBe('Data created successfully');
      expect(res.body.data).toMatchObject({
        bond_type: 'catch',
        amount: '125.50',
        date: '2025-09-01',
        destination_id: client.id,
        destination_name: 'Guest One',
        user_id: f.business.id,
        account_tree_id: cash,
      });
      expect(res.body.data.unique_id).toMatch(/^PYT\d{6}$/);
      expect(res.body.data.destination_type).toBe(
        'App\\Models\\Authentication\\BusinessTenant',
      );
      expect(res.body.data.amount_word).toContain('مائة وخمسة وعشرون');
      id = res.body.data.id;

      const [entry] = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.FINANCIAL_BOND,
        id,
      );
      expect(entry.lines).toEqual({
        cash_in_treasury: '125.50/0.00',
        debtors: '0.00/125.50',
      });
      expect(entry.debit.eq(entry.credit)).toBe(true);
      expect(entry.journal.date.toISOString().slice(0, 10)).toBe('2025-09-01');
    });

    it('refuses a client that is not the business', async () => {
      const foreign = await f.prisma.businessTenant.create({
        data: { userId: f.other.id, username: 'Other' },
      });
      const res = await store(receipt({ destination_id: foreign.id })).expect(
        400,
      );
      expect(res.body).toEqual({
        success: false,
        message: 'client_not_for_you',
      });
      expect(
        await f.prisma.financialBond.count({
          where: { userId: f.business.id },
        }),
      ).toBe(1);
    });

    it('shows, lists and filters vouchers of the business only', async () => {
      const shown = await request(f.server())
        .get(`${URL}/${id}`)
        .set(H)
        .expect(200);
      expect(shown.body.message).toBe('successfully');
      expect(shown.body.data.id).toBe(id);
      const list = await request(f.server()).get(URL).set(H).expect(200);
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].account_tree).toMatchObject({
        id: cash,
        code: '01.02.01.01',
      });
      expect(list.body.data[0].account_tree).not.toHaveProperty('created_at');
      const clients = await request(f.server())
        .get(`${URL}?bond_model=clients`)
        .set(H)
        .expect(200);
      expect(clients.body.data).toHaveLength(1);
      const suppliers = await request(f.server())
        .get(`${URL}?bond_model=suppliers`)
        .set(H)
        .expect(200);
      expect(suppliers.body.data).toHaveLength(0);
      const paged = await request(f.server())
        .get(`${URL}?per_page=1`)
        .set(H)
        .expect(200);
      expect(paged.body.data).toMatchObject({ total: 1, per_page: 1 });
      const theirs = await request(f.server())
        .get(`${URL}/${id}`)
        .set(f.other.headers)
        .expect(200);
      expect(theirs.body.data).toBeNull();
      expect(
        (await request(f.server()).get(URL).set(f.other.headers).expect(200))
          .body.data,
      ).toEqual([]);
    });

    it('updates amount and account and re-books the same entry', async () => {
      const res = await request(f.server())
        .put(`${URL}/${id}`)
        .set(H)
        .send({ amount: '200', account_tree_id: bank })
        .expect(200);
      expect(res.body.data).toMatchObject({
        amount: '200.00',
        account_tree_id: bank,
      });
      expect(res.body.data.amount_word).toContain('مئتان');
      const entries = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.FINANCIAL_BOND,
        id,
      );
      expect(entries).toHaveLength(1);
      expect(entries[0].lines).toEqual({
        current_bank_account_bank_name: '200.00/0.00',
        debtors: '0.00/200.00',
      });
    });

    it('keeps the words when only the description changes', async () => {
      const res = await request(f.server())
        .put(`${URL}/${id}`)
        .set(H)
        .send({ description: 'renamed' })
        .expect(200);
      expect(res.body.data.description).toBe('renamed');
      expect(res.body.data.amount_word).toContain('مئتان');
    });

    it("cannot update or delete another business's voucher", async () => {
      const upd = await request(f.server())
        .put(`${URL}/${id}`)
        .set(f.other.headers)
        .send({ description: 'x' })
        .expect(400);
      expect(upd.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );
      await request(f.server())
        .delete(`${URL}/${id}`)
        .set(f.other.headers)
        .expect(400);
    });

    it('deletes a voucher and cancels its entry', async () => {
      await request(f.server()).delete(`${URL}/${id}`).set(H).expect(200);
      expect(
        await entryOf(f.prisma, JOURNAL_SOURCE.FINANCIAL_BOND, id),
      ).toHaveLength(0);
      expect(
        (await request(f.server()).get(URL).set(H).expect(200)).body.data,
      ).toEqual([]);
      await request(f.server()).delete(`${URL}/${id}`).set(H).expect(404);
    });
  });

  describe('payment vouchers', () => {
    it('stores a payment to a supplier: creditors are debited, cash is credited', async () => {
      const res = await store({
        account_tree_id: cash,
        bond_type: 'exchange',
        destination_id: supplier.id,
        date: '2025-09-02',
        amount: 80,
      }).expect(201);
      expect(res.body.data).toMatchObject({
        destination_name: supplier.name,
        amount: '80.00',
      });
      expect(res.body.data.destination_type).toBe(
        'App\\Models\\ERP\\WareHouse\\Supplier',
      );
      const [entry] = await entryOf(
        f.prisma,
        JOURNAL_SOURCE.FINANCIAL_BOND,
        res.body.data.id,
      );
      expect(entry.lines).toEqual({
        creditors: '80.00/0.00',
        cash_in_treasury: '0.00/80.00',
      });
    });

    it('refuses a supplier of another business', async () => {
      const res = await store({
        account_tree_id: cash,
        bond_type: 'exchange',
        destination_id: otherSupplier.id,
        date: '2025-09-02',
        amount: 10,
      }).expect(400);
      expect(res.body).toEqual({
        success: false,
        message: 'supplier_not_for_you',
      });
    });

    it('allows a voucher without a destination and keeps the name sent', async () => {
      const res = await store({
        account_tree_id: cash,
        bond_type: 'exchange',
        destination_name: 'Taxi',
        date: '2025-09-03',
        amount: 12,
      }).expect(201);
      expect(res.body.data).toMatchObject({
        destination_name: 'Taxi',
        destination_id: null,
      });
    });
  });

  describe('validation', () => {
    it('lists every missing field', async () => {
      const res = await store({}).expect(400);
      expect(res.body.message).toBe(
        'The account tree id field is required. \n The bond type field is required. \n The date field is required. \n The amount field is required.',
      );
    });

    it('rejects an unknown type, bad amounts and an account of another business', async () => {
      const type = await store(receipt({ bond_type: 'other' })).expect(400);
      expect(type.body.message).toBe('The selected bond type is invalid.');
      const zero = await store(receipt({ amount: 0 })).expect(400);
      expect(zero.body.message).toBe('The amount must be at least 0.01.');
      await store(receipt({ amount: 'ten' })).expect(400);
      const stolen = await store(
        receipt({
          account_tree_id: await f.account('cash_in_treasury', f.other.id),
        }),
      ).expect(400);
      expect(stolen.body.message).toBe(
        'The selected account tree id is invalid.',
      );
    });
  });
});
