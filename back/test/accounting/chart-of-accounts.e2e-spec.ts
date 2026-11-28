import request from 'supertest';
import ExcelJS from 'exceljs';
import { ChartSeeder } from '../../src/accounting/seed/chart-seeder.service';
import { Fixture, createFixture } from './accounting-fixture';

const BASE = '/api/v1/business/ERP/Accounting/COA/account-tree';

interface Node {
  id: string;
  name: string;
  code: string;
  type: string | null;
  can_receive_and_pay: number;
  options: Record<string, boolean>;
  position: number;
  children: Node[];
}

const flatten = (nodes: Node[]): Node[] =>
  nodes.flatMap((node) => [node, ...flatten(node.children)]);

describe('Chart of accounts (e2e)', () => {
  let f: Fixture;
  let H: Record<string, string>;
  const get = (path: string) =>
    request(f.server()).get(`${BASE}${path}`).set(H);

  beforeAll(async () => {
    f = await createFixture();
    H = f.business.headers;
  });
  afterAll(() => f.close());

  it('needs a business login', async () => {
    await request(f.server()).get(`${BASE}/index`).expect(401);
  });

  it('shows the seeded tree: shared roots, then the business accounts, ordered by code', async () => {
    const res = await get('/index').expect(200);
    expect(res.body.message).toBe('ok');
    const tree = res.body.data as Node[];
    expect(tree.map((root) => root.code)).toEqual([
      '01',
      '02',
      '03',
      '04',
      '05',
    ]);
    const all = flatten(tree);
    expect(all).toHaveLength(88);
    const cash = all.find((n) => n.code === '01.02.01.01');
    expect(cash).toMatchObject({
      name: 'Cash in treasury',
      can_receive_and_pay: 1,
      position: 4,
    });
    expect(cash?.options).toMatchObject({
      add: false,
      edit: true,
      view: true,
      move: true,
    });
    expect(tree[0]).toMatchObject({ type: 'Assets' });
    const codes = tree[0].children[1].children.map((n) => n.code);
    expect(codes).toEqual([...codes].sort());
  });

  it('answers in Arabic with the lang header', async () => {
    const res = await request(f.server())
      .get(`${BASE}/index`)
      .set({ ...H, lang: 'ar' })
      .expect(200);
    expect(res.body.data[0].name).toBe('الأصول');
  });

  it('keeps the seeding idempotent and the tree private to each business', async () => {
    const before = await f.prisma.accountTree.count({
      where: { userId: f.business.id },
    });
    await f.app.get(ChartSeeder).seedBusiness(f.business.id);
    expect(
      await f.prisma.accountTree.count({ where: { userId: f.business.id } }),
    ).toBe(before);
    expect(before).toBe(70);
  });

  it('lists accounts that can be a parent, with search and the bank context', async () => {
    const all = await get('/add/available-accounts').expect(200);
    expect(all.body.data.length).toBeGreaterThan(20);
    expect(all.body.data[0]).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        code: expect.any(String),
        name: expect.any(String),
        position: expect.any(Number),
      }),
    );
    const found = await get(
      '/add/available-accounts?search=Prepaid expenses',
    ).expect(200);
    expect(found.body.data.map((a: { code: string }) => a.code)).toEqual([
      '01.02.04',
    ]);
    await get('/add/available-accounts?context=bank_account').expect(200);
  });

  it('gives the types and the next code for a new child', async () => {
    const root = await get('/add/account-info').expect(200);
    expect(root.body.data.code).toBe('06');
    expect(root.body.data.types.length).toBeGreaterThan(0);

    const parent = await f.account('current_assets');
    const child = await get(`/add/account-info/${parent}`).expect(200);
    expect(child.body.data.code).toBe('01.02.07');

    const cash = await f.account('cash_in_treasury');
    const refused = await get(`/add/account-info/${cash}`).expect(400);
    expect(refused.body.message).toBe(
      'Cannot add a new child account because the add option is not available for this account.',
    );
  });

  describe('adding', () => {
    let newId: string;
    const typeOf = async (key: string) =>
      (
        await f.prisma.accountTreeType.findFirstOrThrow({
          where: { accountTreeId: await f.account(key), mainType: true },
        })
      ).accountTypeTreeId;

    it('adds a child account and returns the new tree', async () => {
      const parent = await f.account('prepaid_expenses');
      const res = await request(f.server())
        .post(`${BASE}/add`)
        .set(H)
        .send({
          main_account_id: parent,
          account_type_id: await typeOf('prepaid_expenses'),
          name_en: 'Prepaid insurance',
          name_ar: 'تأمين مدفوع مقدما',
          code: '01.02.04.03',
          can_receive_and_pay: false,
        })
        .expect(200);
      const created = flatten(res.body.data).find(
        (n) => n.code === '01.02.04.03',
      );
      expect(created).toMatchObject({ name: 'Prepaid insurance', position: 4 });
      newId = created!.id;
      const row = await f.prisma.accountTree.findUniqueOrThrow({
        where: { id: newId },
      });
      expect(row).toMatchObject({
        userId: f.business.id,
        accountNature: 'debit',
      });
      const parentRow = await f.prisma.accountTree.findUniqueOrThrow({
        where: { id: parent },
      });
      expect(parentRow.options).toMatchObject({ delete: false });
    });

    it('refuses a code that is taken or in the wrong place', async () => {
      const parent = await f.account('prepaid_expenses');
      const body = {
        main_account_id: parent,
        account_type_id: await typeOf('prepaid_expenses'),
        name_en: 'x',
        name_ar: 'x',
        can_receive_and_pay: true,
      };
      const taken = await request(f.server())
        .post(`${BASE}/add`)
        .set(H)
        .send({ ...body, code: '01.02.04.03' })
        .expect(400);
      expect(taken.body.message).toContain(
        'The code is invalid. It must be between 01.02.04.01 and 01.02.04.99.',
      );
      expect(taken.body.message).toContain(
        '[01.02.04.01, 01.02.04.02, 01.02.04.03]',
      );
      await request(f.server())
        .post(`${BASE}/add`)
        .set(H)
        .send({ ...body, code: '09.09.09' })
        .expect(400);
    });

    it('refuses an unknown parent and a type that does not fit', async () => {
      const res = await request(f.server())
        .post(`${BASE}/add`)
        .set(H)
        .send({
          main_account_id: '00000000-0000-4000-8000-000000000000',
          account_type_id: '00000000-0000-4000-8000-000000000000',
          name_en: 'x',
          name_ar: 'x',
          code: '01.01',
          can_receive_and_pay: false,
        })
        .expect(400);
      expect(res.body.message).toContain(
        'The selected main account ID is invalid.',
      );
      expect(res.body.message).toContain(
        'The selected account type ID is invalid.',
      );
    });

    it('lists every missing field (400)', async () => {
      const res = await request(f.server())
        .post(`${BASE}/add`)
        .set(H)
        .send({})
        .expect(400);
      expect(res.body.message).toBe(
        [
          'The account type id field is required.',
          'The name en field is required.',
          'The name ar field is required.',
          'The code field is required.',
          'The can receive and pay field is required.',
        ].join(' \n '),
      );
    });

    it('shows, updates and deletes the new account', async () => {
      const shown = await get(`/show/${newId}`).expect(200);
      expect(shown.body.data.accountTree).toMatchObject({
        name: 'Prepaid insurance',
        code: '01.02.04.03',
        balance: '0.00',
      });
      expect(shown.body.data.list.length).toBeGreaterThan(3);
      expect(
        shown.body.data.color.some(
          (c: Record<string, { isBlue: boolean }>) => c[newId]?.isBlue,
        ),
      ).toBe(true);

      const details = await get(`/update/details/${newId}`).expect(200);
      expect(details.body.data).toMatchObject({
        name_en: 'Prepaid insurance',
        code: '01.02.04.03',
      });
      expect(details.body.data.account_type_trees[0].main_type).toBe(true);

      const dup = await request(f.server())
        .put(`${BASE}/update/${newId}`)
        .set(H)
        .send({ code: '01.02.04.01' })
        .expect(400);
      expect(dup.body.message).toContain('The code is invalid.');
      const updated = await request(f.server())
        .put(`${BASE}/update/${newId}`)
        .set(H)
        .send({ name_en: 'Prepaid insurance 2', code: '01.02.04.05' })
        .expect(200);
      expect(
        flatten(updated.body.data).find((n) => n.id === newId),
      ).toMatchObject({
        name: 'Prepaid insurance 2',
        code: '01.02.04.05',
      });

      await request(f.server())
        .delete(`${BASE}/delete/${newId}`)
        .set(H)
        .expect(200);
      const archived = await get('/archive/get').expect(200);
      expect(archived.body.data.map((a: { id: string }) => a.id)).toEqual([
        newId,
      ]);
      expect(archived.body.data[0]).not.toHaveProperty('deleted_at');
      const tree = await get('/index').expect(200);
      expect(flatten(tree.body.data).some((n) => n.id === newId)).toBe(false);
    });
  });

  describe('rules of the old requests', () => {
    it('does not delete an account that has children or is protected', async () => {
      const withChildren = await f.account('fixed_assets');
      const res = await request(f.server())
        .delete(`${BASE}/delete/${withChildren}`)
        .set(H)
        .expect(400);
      expect(res.body.message).toBe(
        'Cannot delete the account because it has child accounts.',
      );
      const cash = await f.account('cash_in_treasury');
      const protectedRes = await request(f.server())
        .delete(`${BASE}/delete/${await f.account('property_plant_equipment')}`)
        .set(H)
        .expect(400);
      expect(protectedRes.body.message).toContain('Cannot delete the account');
      void cash;
    });

    it('cannot reach another business account', async () => {
      const foreign = await f.account('cash_in_treasury', f.other.id);
      const res = await get(`/show/${foreign}`).expect(400);
      expect(res.body.message).toBe(
        'The attribute does not belong to the authenticated user',
      );
      const missing = await get(
        '/show/00000000-0000-4000-8000-000000000000',
      ).expect(400);
      expect(missing.body.message).toBe('The selected account id is invalid.');
      const none = await get('/show').expect(400);
      expect(none.body.message).toBe('The account id field is required.');
    });

    it('refuses to edit a shared account', async () => {
      const shared = await f.prisma.accountTree.findFirstOrThrow({
        where: { userId: null, code: '01.01' },
      });
      const res = await request(f.server())
        .put(`${BASE}/update/${shared.id}`)
        .set(H)
        .send({ name_en: 'x' })
        .expect(400);
      expect(res.body.message).toBe(
        'The selected account does not belong to the authenticated user.',
      );
    });
  });

  describe('moving and quick edits', () => {
    it('moves an account (and its position) under another parent', async () => {
      const land = await f.account('cash_advances');
      const required = await get(`/move/required-data/${land}`).expect(200);
      expect(required.body.data[0]).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          position: expect.any(Number),
          account_type_trees: expect.any(Array),
        }),
      );
      const target = await f.account('prepaid_expenses');
      const typeId = (
        await f.prisma.accountTreeType.findFirstOrThrow({
          where: { accountTreeId: target },
        })
      ).accountTypeTreeId;
      const res = await request(f.server())
        .post(`${BASE}/move`)
        .set(H)
        .send({
          account_parent_id: target,
          account_id: land,
          account_type_id: typeId,
        })
        .expect(200);
      const moved = flatten(res.body.data).find((n) => n.id === land);
      expect(moved).toMatchObject({ code: '01.02.04.03', position: 4 });
    });

    it('does not move a top-level account or use a type of another account', async () => {
      const fixed = await f.account('fixed_assets');
      const res = await get(`/move/required-data/${fixed}`).expect(400);
      expect(res.body.message).toContain(
        'Accounts at level 1 and 2 cannot be moved.',
      );
      const wrong = await request(f.server())
        .post(`${BASE}/move`)
        .set(H)
        .send({
          account_parent_id: await f.account('prepaid_expenses'),
          account_id: await f.account('land'),
          account_type_id: (
            await f.prisma.accountTypeTree.findFirstOrThrow({
              where: { nameEn: 'Assets' },
            })
          ).id,
        })
        .expect(400);
      expect(wrong.body.message).toBe(
        'The specified account type does not belong to the account.',
      );
    });

    it('edits the name, type and description in place', async () => {
      const id = await f.account('land');
      const name = await request(f.server())
        .put(`${BASE}/update-speed/name/${id}`)
        .set(H)
        .send({ name: 'Plots' })
        .expect(200);
      expect(flatten(name.body.data).find((n) => n.id === id)?.name).toBe(
        'Plots',
      );
      const arabicInEnglish = await request(f.server())
        .put(`${BASE}/update-speed/name/${id}`)
        .set(H)
        .send({ name: 'أرض' })
        .expect(400);
      expect(arabicInEnglish.body.message).toBe(
        'The name must contain only letters in English, along with allowed symbols.',
      );
      await request(f.server())
        .put(`${BASE}/update-speed/description/${id}`)
        .set(H)
        .send({ description: 'Owned land' })
        .expect(200);
      expect(
        (await f.prisma.accountTree.findUniqueOrThrow({ where: { id } }))
          .descriptionEn,
      ).toBe('Owned land');
      const types = await get(`/update-speed/type/get/${id}`).expect(200);
      expect(types.body.data.length).toBeGreaterThan(0);
      await request(f.server())
        .put(`${BASE}/update-speed/type/${id}`)
        .set(H)
        .send({ type_id: types.body.data[0].id })
        .expect(200);
      const foreign = await f.account('land', f.other.id);
      await request(f.server())
        .put(`${BASE}/update-speed/name/${foreign}`)
        .set(H)
        .send({ name: 'x' })
        .expect(400);
    });
  });

  describe('Excel', () => {
    const binary = (res: request.Response) => res.body as Buffer;
    const download = (path: string) =>
      request(f.server())
        .get(`${BASE}${path}`)
        .set(H)
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        });

    it('exports the tree with the old columns', async () => {
      const res = await download('/export').expect(200);
      expect(res.headers['content-type']).toContain('spreadsheetml');
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(binary(res) as unknown as ArrayBuffer);
      const sheet = book.worksheets[0];
      expect(sheet.getRow(2).values).toEqual([
        undefined,
        'Code',
        'Account Name ',
        'Description ',
        'Balance',
        'Payment and Collection Capability',
        'Type Name ',
      ]);
      expect(sheet.rowCount).toBeGreaterThan(80);
    });

    it('imports a filled template and adds the accounts', async () => {
      const template = await download('/export/template/3').expect(200);
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(binary(template) as unknown as ArrayBuffer);
      const sheet = book.worksheets[0];
      const parents: string[] = [];
      for (let row = 4; row < 200; row++) {
        const value = sheet.getCell(`G${row}`).value;
        if (typeof value === 'string') parents.push(value);
      }
      const cashParent = parents.find((p) => p.endsWith('_010201'));
      expect(cashParent).toBeDefined();
      sheet.getCell('A4').value = cashParent!;
      sheet.getCell('C4').value = 'حساب مستورد';
      sheet.getCell('D4').value = 'Imported account';
      const filled = Buffer.from(await book.xlsx.writeBuffer());
      await request(f.server())
        .post(`${BASE}/import`)
        .set(H)
        .attach('file', filled, { filename: 'accounts.xlsx' })
        .expect(200);
      const imported = await f.prisma.accountTree.findFirst({
        where: { userId: f.business.id, nameEn: 'Imported account' },
      });
      expect(imported).toMatchObject({
        code: '01.02.01.02',
        position: 4,
        accountNature: 'debit',
      });
      await request(f.server()).post(`${BASE}/import`).set(H).expect(400);
    });
  });

  it('does not offer the archive purge and restore routes (they crashed in the old API)', async () => {
    await request(f.server())
      .delete(`${BASE}/archive/purge`)
      .set(H)
      .expect(404);
    await request(f.server())
      .post(`${BASE}/archive/restore`)
      .set(H)
      .expect(404);
  });
});
