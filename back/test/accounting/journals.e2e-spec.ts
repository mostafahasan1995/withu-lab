import { storageDir } from '../infra/storage-env';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { Fixture, createFixture } from './accounting-fixture';

const BASE = '/api/v1/business/ERP/Accounting/COA';

describe('Journals (e2e)', () => {
  let f: Fixture;
  let H: Record<string, string>;
  let cash: string;
  let revenue: string;
  let foreign: string;
  const lines = (debit: number | string, credit: number | string) => [
    { account_tree_id: cash, debit, credit: 0, comment: 'cash in' },
    { account_tree_id: revenue, debit: 0, credit },
  ];
  const post = (body: object) =>
    request(f.server()).post(`${BASE}/journals`).set(H).send(body);

  beforeAll(async () => {
    f = await createFixture();
    H = f.business.headers;
    cash = await f.account('cash_in_treasury');
    revenue = await f.account('property_rental_revenue');
    foreign = await f.account('cash_in_treasury', f.other.id);
  });
  afterAll(async () => {
    await f.close();
    rmSync(storageDir, { recursive: true, force: true });
  });

  it('needs a business login', async () => {
    await request(f.server()).get(`${BASE}/journals`).expect(401);
    await request(f.server()).get(`${BASE}/JournalsEasy`).expect(401);
  });

  describe('manual journals', () => {
    let id: string;

    it('stores a balanced journal with its lines', async () => {
      const res = await post({
        type: 'manual',
        date: '2025-03-01',
        description: 'Rent',
        lines: lines('100.50', '100.50'),
      }).expect(200);
      expect(res.body).toEqual({
        success: true,
        message: 'Data created successfully',
        data: null,
      });
      const journal = await f.prisma.journal.findFirstOrThrow({
        where: { userId: f.business.id },
        include: { lines: true },
      });
      id = journal.id;
      expect(journal).toMatchObject({ type: 'manual', description: 'Rent' });
      expect(journal.amount.toFixed(2)).toBe('100.50');
      expect(journal.lines).toHaveLength(2);
      expect(journal.date.toISOString().slice(0, 10)).toBe('2025-03-01');
    });

    it('lists the business journals without pagination meta', async () => {
      const res = await request(f.server())
        .get(`${BASE}/journals`)
        .set(H)
        .expect(200);
      expect(res.body.message).toBe('Data created successfully');
      expect(res.body.data).toEqual([
        {
          id,
          unique_id: expect.stringMatching(/^\d+$|.+/),
          description: 'Rent',
          date: '2025-03-01',
          amount: '100.5',
          lines_count: '2',
        },
      ]);
      const other = await request(f.server())
        .get(`${BASE}/journals`)
        .set(f.other.headers)
        .expect(200);
      expect(other.body.data).toEqual([]);
      const typed = await request(f.server())
        .get(`${BASE}/journals?type=easy`)
        .set(H)
        .expect(200);
      expect(typed.body.data).toEqual([]);
    });

    it('validates the page size like the old request', async () => {
      const res = await request(f.server())
        .get(`${BASE}/journals?per_page=5`)
        .set(H)
        .expect(400);
      expect(res.body.message).toBe('The per page must be at least 10.');
      await request(f.server())
        .get(`${BASE}/journals?type=other`)
        .set(H)
        .expect(400);
    });

    it('shows a journal with account names and codes', async () => {
      const res = await request(f.server())
        .get(`${BASE}/journals/${id}`)
        .set(H)
        .expect(200);
      expect(res.body.data).toMatchObject({
        id,
        date: '2025-03-01',
        amount: '100.5',
        description: 'Rent',
        file: null,
      });
      expect(res.body.data.lines).toEqual([
        {
          account: { name: 'Cash in treasury', code: '01.02.01.01' },
          debit: '100.50',
          credit: '0.00',
          comment: 'cash in',
          cost_center: null,
        },
        {
          account: { name: 'Property Rental Revenue', code: '04.01.01.01' },
          debit: '0.00',
          credit: '100.50',
          comment: null,
          cost_center: null,
        },
      ]);
    });

    it('does not show a journal of another business or an unknown one (400)', async () => {
      const res = await request(f.server())
        .get(`${BASE}/journals/${id}`)
        .set(f.other.headers)
        .expect(400);
      expect(res.body.message).toBe('The selected id is invalid.');
      await request(f.server())
        .get(`${BASE}/journals/not-a-uuid`)
        .set(H)
        .expect(400);
    });

    it('rejects a journal that does not balance, with the old message', async () => {
      const res = await post({
        type: 'manual',
        date: '2025-03-01',
        lines: lines(100, 99.99),
      }).expect(400);
      expect(res.body.message).toBe('Total debit must equal total credit.');
    });

    it('checks balance after rounding each line, as stored', async () => {
      const ok = await post({
        type: 'manual',
        date: '2025-03-01',
        lines: [
          { account_tree_id: cash, debit: '33.333', credit: 0 },
          { account_tree_id: cash, debit: '33.333', credit: 0 },
          { account_tree_id: cash, debit: '33.336', credit: 0 },
          { account_tree_id: revenue, debit: 0, credit: 100 },
        ],
      });
      expect(ok.status).toBe(200);
      const thirds = await post({
        type: 'manual',
        date: '2025-03-01',
        lines: [
          { account_tree_id: cash, debit: '33.333', credit: 0 },
          { account_tree_id: cash, debit: '33.333', credit: 0 },
          { account_tree_id: cash, debit: '33.334', credit: 0 },
          { account_tree_id: revenue, debit: 0, credit: 100 },
        ],
      }).expect(400);
      expect(thirds.body.message).toBe('Total debit must equal total credit.');
    });

    it('rejects a line with neither debit nor credit', async () => {
      const res = await post({
        type: 'manual',
        date: '2025-03-01',
        lines: [
          { account_tree_id: cash, debit: 0, credit: 0 },
          { account_tree_id: revenue, debit: 0, credit: 0 },
        ],
      }).expect(400);
      expect(res.body.message).toBe(
        'Each journal line must have either debit or credit. \n Each journal line must have either debit or credit.',
      );
    });

    it('reports missing fields and bad lines', async () => {
      const empty = await post({}).expect(400);
      expect(empty.body.message).toBe(
        'The type field is required. \n The date field is required. \n The lines field is required.',
      );
      const one = await post({
        type: 'manual',
        date: '2025-03-01',
        lines: [lines(1, 1)[0]],
      }).expect(400);
      expect(one.body.message).toBe('The lines must have at least 2 items.');
      const bad = await post({
        type: 'manual',
        date: 'tomorrow-ish',
        lines: [
          { account_tree_id: 'x', debit: -1, credit: 'abc' },
          lines(1, 1)[1],
        ],
      }).expect(400);
      expect(bad.body.message).toContain('The date is not a valid date.');
    });

    it('refuses accounts that do not exist or belong to another business', async () => {
      const missing = await post({
        type: 'manual',
        date: '2025-03-01',
        lines: [
          {
            account_tree_id: '00000000-0000-4000-8000-000000000000',
            debit: 5,
            credit: 0,
          },
          { account_tree_id: revenue, debit: 0, credit: 5 },
        ],
      }).expect(400);
      expect(missing.body.message).toBe(
        'The selected lines.0.account tree id is invalid.',
      );
      const stolen = await post({
        type: 'manual',
        date: '2025-03-01',
        lines: [
          { account_tree_id: foreign, debit: 5, credit: 0 },
          { account_tree_id: revenue, debit: 0, credit: 5 },
        ],
      }).expect(400);
      expect(stolen.body.message).toBe(
        'The selected lines.0.account tree id is invalid.',
      );
    });

    it('stores a multipart journal with an attached file', async () => {
      const res = await request(f.server())
        .post(`${BASE}/journals`)
        .set(H)
        .field('type', 'manual')
        .field('date', '2025-04-01')
        .field('lines[0][account_tree_id]', cash)
        .field('lines[0][debit]', '40')
        .field('lines[0][credit]', '0')
        .field('lines[1][account_tree_id]', revenue)
        .field('lines[1][debit]', '0')
        .field('lines[1][credit]', '40')
        .attach('file', Buffer.from('%PDF-1.4'), {
          filename: 'proof.pdf',
          contentType: 'application/pdf',
        })
        .expect(200);
      expect(res.body.data).toBeNull();
      const journal = await f.prisma.journal.findFirstOrThrow({
        where: { userId: f.business.id, date: new Date('2025-04-01') },
      });
      expect(journal.file).toMatch(/^files\/Journal\/.*\.pdf$/);
      expect(existsSync(join(storageDir, journal.file!))).toBe(true);
    });

    it('refuses a file of the wrong type', async () => {
      const res = await request(f.server())
        .post(`${BASE}/journals`)
        .set(H)
        .field('type', 'manual')
        .field('date', '2025-04-01')
        .field('lines[0][account_tree_id]', cash)
        .field('lines[0][debit]', '1')
        .field('lines[0][credit]', '0')
        .field('lines[1][account_tree_id]', revenue)
        .field('lines[1][debit]', '0')
        .field('lines[1][credit]', '1')
        .attach('file', Buffer.from('x'), {
          filename: 'run.exe',
          contentType: 'application/octet-stream',
        })
        .expect(400);
      expect(res.body.message).toContain('The file must be a file of type:');
    });

    it('updates the header and replaces the lines, keeping them balanced', async () => {
      await request(f.server())
        .put(`${BASE}/journals/${id}`)
        .set(H)
        .send({ description: 'Rent March' })
        .expect(200);
      const changed = await request(f.server())
        .patch(`${BASE}/journals/${id}`)
        .set(H)
        .send({ lines: lines(250, 250), date: '2025-03-02' })
        .expect(200);
      expect(changed.body.message).toBe('Data updated successfully');
      const journal = await f.prisma.journal.findUniqueOrThrow({
        where: { id },
        include: { lines: true },
      });
      expect(journal.description).toBe('Rent March');
      expect(journal.amount.toFixed(2)).toBe('250.00');
      expect(journal.lines.map((l) => l.debit.toFixed(2)).sort()).toEqual([
        '0.00',
        '250.00',
      ]);

      const bad = await request(f.server())
        .put(`${BASE}/journals/${id}`)
        .set(H)
        .send({ lines: lines(10, 20) })
        .expect(400);
      expect(bad.body.message).toBe('Total debit must equal total credit.');
      const same = await f.prisma.journal.findUniqueOrThrow({ where: { id } });
      expect(same.amount.toFixed(2)).toBe('250.00');
    });

    it('answers 404 for an unknown journal and keeps the empty delete', async () => {
      const res = await request(f.server())
        .put(`${BASE}/journals/00000000-0000-4000-8000-000000000000`)
        .set(H)
        .send({})
        .expect(404);
      expect(res.body).toEqual({
        success: false,
        message: 'Journal not found.',
      });
      await request(f.server())
        .put(`${BASE}/journals/${id}`)
        .set(f.other.headers)
        .send({})
        .expect(404);
      await request(f.server())
        .delete(`${BASE}/journals/${id}`)
        .set(H)
        .expect(200);
      expect(
        await f.prisma.journal.count({ where: { id, deletedAt: null } }),
      ).toBe(1);
    });
  });

  describe('manual entries page (business dashboard)', () => {
    let center: string;
    let theirCenter: string;
    let entryId: string;
    const list = (query = '', headers = H) =>
      request(f.server())
        .get(`${BASE}/manual-journals${query}`)
        .set(headers)
        .expect(200);

    beforeAll(async () => {
      center = (
        await f.prisma.costCenter.create({
          data: { userId: f.business.id, name: 'Branch A', code: 'CC-A' },
        })
      ).id;
      theirCenter = (
        await f.prisma.costCenter.create({
          data: { userId: f.other.id, name: 'Theirs', code: 'CC-T' },
        })
      ).id;
    });

    it('stores a line with one of its own cost centers and shows it', async () => {
      await post({
        type: 'manual',
        date: '2026-04-24',
        description: 'Treasury cash',
        lines: [
          {
            account_tree_id: cash,
            debit: '10',
            credit: 0,
            cost_center_id: center,
          },
          { account_tree_id: revenue, debit: 0, credit: '10' },
        ],
      }).expect(200);
      const journal = await f.prisma.journal.findFirstOrThrow({
        where: { userId: f.business.id, description: 'Treasury cash' },
        include: { lines: { orderBy: { createdAt: 'asc' } } },
      });
      entryId = journal.id;
      expect(journal.lines.map((line) => line.costCenterId)).toEqual([
        center,
        null,
      ]);
      const shown = await request(f.server())
        .get(`${BASE}/journals/${entryId}`)
        .set(H)
        .expect(200);
      expect(shown.body.data.lines[0].cost_center).toEqual({
        id: center,
        name: 'Branch A',
        code: 'CC-A',
      });
    });

    it("refuses another business' or an unknown cost center", async () => {
      for (const id of [theirCenter, '00000000-0000-4000-8000-000000000000']) {
        const res = await post({
          type: 'manual',
          date: '2026-04-24',
          lines: [
            { account_tree_id: cash, debit: 5, credit: 0 },
            {
              account_tree_id: revenue,
              debit: 0,
              credit: 5,
              cost_center_id: id,
            },
          ],
        }).expect(400);
        expect(res.body.message).toBe(
          'The selected lines.1.cost center id is invalid.',
        );
      }
    });

    it('refuses a line on an account that has sub-accounts', async () => {
      const { parentId } = await f.prisma.accountTree.findUniqueOrThrow({
        where: { id: cash },
      });
      const res = await post({
        type: 'manual',
        date: '2026-04-24',
        lines: [
          { account_tree_id: parentId, debit: 5, credit: 0 },
          { account_tree_id: revenue, debit: 0, credit: 5 },
        ],
      }).expect(400);
      expect(res.body.message).toBe(
        'The selected account has sub-accounts; choose one of its sub-accounts.',
      );
      expect(
        await f.prisma.journal.count({
          where: { userId: f.business.id, date: new Date('2026-04-24') },
        }),
      ).toBe(1);
    });

    it('lists only manual entries with the paginator meta, newest first', async () => {
      const auto = await f.prisma.journal.create({
        data: {
          userId: f.business.id,
          type: 'manual',
          date: new Date('2026-04-25'),
          amount: '7',
          description: 'Posted by an invoice',
          sourceType: 'financial_bond',
          sourceId: '00000000-0000-4000-8000-000000000001',
        },
      });
      const res = await list();
      expect(res.body.message).toBe('Data displayed successfully');
      expect(res.body.data).toMatchObject({ current_page: 1, per_page: 10 });
      const ids = res.body.data.data.map((row: { id: string }) => row.id);
      expect(ids[0]).toBe(entryId);
      expect(ids).not.toContain(auto.id);
      expect(res.body.data.total).toBe(ids.length);
      expect(res.body.data.data[0]).toEqual({
        id: entryId,
        unique_id: expect.any(String),
        description: 'Treasury cash',
        date: '2026-04-24',
        amount: '10.00',
        lines_count: 2,
        file: null,
      });
      expect((await list('', f.other.headers)).body.data.total).toBe(0);
    });

    it('searches by number, description or day', async () => {
      const { uniqueId } = await f.prisma.journal.findUniqueOrThrow({
        where: { id: entryId },
      });
      for (const search of [`%23${uniqueId}`, 'treasury', '2026-04-24']) {
        const res = await list(`?search=${search}`);
        expect(
          res.body.data.data.map((row: { id: string }) => row.id),
        ).toContain(entryId);
      }
      expect((await list('?search=nothing-like-this')).body.data.total).toBe(0);
      expect((await list('?per_page=1')).body.data.per_page).toBe(1);
    });

    it('deletes (archives) its own manual entry only', async () => {
      await request(f.server())
        .delete(`${BASE}/manual-journals/${entryId}`)
        .set(f.other.headers)
        .expect(404);
      await request(f.server())
        .delete(`${BASE}/manual-journals/not-a-uuid`)
        .set(H)
        .expect(404);
      const auto = await f.prisma.journal.findFirstOrThrow({
        where: { userId: f.business.id, sourceType: 'financial_bond' },
      });
      await request(f.server())
        .delete(`${BASE}/manual-journals/${auto.id}`)
        .set(H)
        .expect(404);
      const res = await request(f.server())
        .delete(`${BASE}/manual-journals/${entryId}`)
        .set(H)
        .expect(200);
      expect(res.body.data).toBeNull();
      const archived = await f.prisma.journal.findUniqueOrThrow({
        where: { id: entryId },
      });
      expect(archived.deletedAt).not.toBeNull();
      expect(
        (await list()).body.data.data.map((row: { id: string }) => row.id),
      ).not.toContain(entryId);
      await request(f.server())
        .delete(`${BASE}/manual-journals/${entryId}`)
        .set(H)
        .expect(404);
    });

    it('needs a business login', async () => {
      await request(f.server()).get(`${BASE}/manual-journals`).expect(401);
    });
  });

  describe('easy journals', () => {
    const body = (over: object = {}) => ({
      date: '2025-05-17',
      from_account: cash,
      to_account: revenue,
      type: 'Transfer_Money',
      amount: '75.5',
      description: 'Move',
      ...over,
    });
    let easyId: string;

    it('lists the types and the accounts that fit one', async () => {
      const types = await request(f.server())
        .get(`${BASE}/JournalEasyTypes`)
        .set(H)
        .expect(200);
      expect(types.body.data).toEqual([
        'Transfer_Money',
        'Add_Capital',
        'Add_Depreciation',
        'Owners_Drawing',
        'Cash_Dividends',
        'Salary_Accounting',
      ]);
      const accounts = await request(f.server())
        .get(`${BASE}/JournalEasyTypes/Transfer_Money`)
        .set(H)
        .expect(200);
      expect(Object.keys(accounts.body.data)).toEqual(['from', 'to']);
      expect(accounts.body.data.from.length).toBeGreaterThan(0);
      expect(accounts.body.data.from[0]).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          name: expect.any(String),
          children: expect.any(Array),
        }),
      );
      await request(f.server())
        .get(`${BASE}/JournalEasyTypes/Nope`)
        .set(H)
        .expect(404);
    });

    it('creates (201) and lists easy journals with the account names', async () => {
      const created = await request(f.server())
        .post(`${BASE}/JournalsEasy`)
        .set(H)
        .send(body())
        .expect(201);
      expect(created.body.message).toBe('Data created successfully');
      expect(created.body.data).toMatchObject({
        type: 'Transfer_Money',
        date: '2025-05-17',
        year: '2025',
        month: '05',
        day: '17',
        amount: '75.5',
        owner_id: f.business.id,
      });
      easyId = created.body.data.id;

      const list = await request(f.server())
        .get(`${BASE}/JournalsEasy`)
        .set(H)
        .expect(200);
      expect(list.body.data.data[0]).toMatchObject({
        id: easyId,
        from_account: { id: cash, name: 'Cash in treasury' },
        to_account: { id: revenue, name: 'Property Rental Revenue' },
      });
      expect(list.body.data).toMatchObject({ per_page: 8, total: 1 });
      const filtered = await request(f.server())
        .get(`${BASE}/JournalsEasy?filters[type]=Add_Capital`)
        .set(H)
        .expect(200);
      expect(filtered.body.data.total).toBe(0);
      const all = await request(f.server())
        .get(`${BASE}/JournalsEasy?per_page=0`)
        .set(H)
        .expect(200);
      expect(all.body.data).toHaveLength(1);
      const theirs = await request(f.server())
        .get(`${BASE}/JournalsEasy`)
        .set(f.other.headers)
        .expect(200);
      expect(theirs.body.data.total).toBe(0);
    });

    it('updates one of its own and refuses someone else', async () => {
      const res = await request(f.server())
        .put(`${BASE}/JournalsEasy/${easyId}`)
        .set(H)
        .send(body({ amount: 90 }))
        .expect(200);
      expect(res.body.message).toBe('successfully');
      expect(res.body.data.amount).toBe('90');
      await request(f.server())
        .put(`${BASE}/JournalsEasy/${easyId}`)
        .set(f.other.headers)
        .send(body())
        .expect(404);
    });

    it('validates the body', async () => {
      const empty = await request(f.server())
        .post(`${BASE}/JournalsEasy`)
        .set(H)
        .send({})
        .expect(400);
      expect(empty.body.message).toBe(
        'The date field is required. \n The from account field is required. \n The to account field is required. \n The type field is required. \n The amount field is required.',
      );
      const bad = await request(f.server())
        .post(`${BASE}/JournalsEasy`)
        .set(H)
        .send(body({ type: 'Other', amount: -1 }))
        .expect(400);
      expect(bad.body.message).toContain('The selected type is invalid.');
      const stranger = await request(f.server())
        .post(`${BASE}/JournalsEasy`)
        .set(H)
        .send(body({ from_account: foreign }))
        .expect(400);
      expect(stranger.body.message).toBe(
        'The selected from account is invalid.',
      );
    });

    it('has no show or delete (they crashed in the old API)', async () => {
      await request(f.server())
        .get(`${BASE}/JournalsEasy/${easyId}`)
        .set(H)
        .expect(404);
      await request(f.server())
        .delete(`${BASE}/JournalsEasy/${easyId}`)
        .set(H)
        .expect(404);
    });
  });
});
