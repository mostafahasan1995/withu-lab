import { storageDir } from '../infra/storage-env';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { Fixture, createFixture } from './accounting-fixture';

const BASE = '/api/v1/business/ERP/Accounting';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('Pledges, fixed assets, settings, cost centers and taxes (e2e)', () => {
  let f: Fixture;
  let H: Record<string, string>;
  let taxId: string;
  let unitId: string;

  beforeAll(async () => {
    f = await createFixture();
    H = f.business.headers;
    taxId = (
      await f.prisma.tax.create({ data: { name: 'VAT 15%', value: '15' } })
    ).id;
    unitId = (
      await f.prisma.productUnit.create({
        data: { userId: f.business.id, name: 'Piece', symbol: 'pc' },
      })
    ).id;
    // Shared reference rows (other suites use them at the same time): made if missing, kept.
    for (const name of ['Cash', 'DeferredPayment']) {
      await f.prisma.paymentMethod.upsert({
        where: { name },
        create: { name },
        update: {},
      });
    }
  });
  afterAll(async () => {
    await f.close(async () => {
      await f.prisma.fixedAsset.deleteMany({ where: { taxId } });
      await f.prisma.tax.delete({ where: { id: taxId } });
    });
    rmSync(storageDir, { recursive: true, force: true });
  });

  it('needs a business login', async () => {
    await request(f.server()).get(`${BASE}/pledge`).expect(401);
    await request(f.server()).get('/api/v1/business/taxes').expect(401);
  });

  it('lists the tax rates', async () => {
    const res = await request(f.server())
      .get('/api/v1/business/taxes')
      .set(H)
      .expect(200);
    expect(res.body.message).toBe('Data displayed successfully');
    expect(res.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: taxId, name: 'VAT 15%', value: '15.00' }),
      ]),
    );
  });

  describe('pledges', () => {
    let id: string;

    it('stores a pledge with its items (200)', async () => {
      const res = await request(f.server())
        .post(`${BASE}/pledge`)
        .set(H)
        .send({
          employee_name: 'Sara',
          job_title: 'Cleaner',
          date: '2025-10-01',
          receive_place: 'Riyadh',
          amount: '300',
          cash_pledge: 0,
          is_hr: false,
          data_pledge: [
            { description: 'Vacuum', address: 'A1', quantity: 2, notes: 'new' },
            { description: 'Mop', quantity: 1 },
          ],
        })
        .expect(200);
      expect(res.body.message).toBe('The operation was successful.');
      expect(res.body.data).toMatchObject({
        employee_name: 'Sara',
        date: '2025-10-01',
        amount: '300.00',
        cash_pledge: 0,
        is_hr: 0,
        user_id: f.business.id,
      });
      id = res.body.data.id;
      expect(await f.prisma.dataPledge.count({ where: { pledgeId: id } })).toBe(
        2,
      );
    });

    it('requires an employee of the business for an HR pledge', async () => {
      const res = await request(f.server())
        .post(`${BASE}/pledge`)
        .set(H)
        .send({ is_hr: true })
        .expect(400);
      expect(res.body.message).toBe('The employee id field is required.');
      const unknown = await request(f.server())
        .post(`${BASE}/pledge`)
        .set(H)
        .send({ employee_id: '00000000-0000-4000-8000-000000000000' })
        .expect(400);
      expect(unknown.body.message).toBe('The selected employee id is invalid.');
      const bad = await request(f.server())
        .post(`${BASE}/pledge`)
        .set(H)
        .send({ amount: -1, date: 'never' })
        .expect(400);
      expect(bad.body.message).toBe(
        'The date is not a valid date. \n The amount must be at least 0.',
      );
    });

    it('lists (8 per page by default), shows and deletes its own pledges', async () => {
      const list = await request(f.server())
        .get(`${BASE}/pledge`)
        .set(H)
        .expect(200);
      expect(list.body.data).toMatchObject({ per_page: 8, total: 1 });
      const all = await request(f.server())
        .get(`${BASE}/pledge?per_page=0`)
        .set(H)
        .expect(200);
      expect(all.body.data).toHaveLength(1);
      const shown = await request(f.server())
        .get(`${BASE}/pledge/${id}`)
        .set(H)
        .expect(200);
      expect(shown.body.data.id).toBe(id);
      const theirs = await request(f.server())
        .get(`${BASE}/pledge/${id}`)
        .set(f.other.headers)
        .expect(200);
      expect(theirs.body.data).toBeNull();
      await request(f.server())
        .delete(`${BASE}/pledge/${id}`)
        .set(f.other.headers)
        .expect(200);
      expect(await f.prisma.pledge.count({ where: { id } })).toBe(1);
      await request(f.server())
        .delete(`${BASE}/pledge/${id}`)
        .set(H)
        .expect(200);
      expect(await f.prisma.pledge.count({ where: { id } })).toBe(0);
      expect(await f.prisma.dataPledge.count({ where: { pledgeId: id } })).toBe(
        0,
      );
    });
  });

  describe('pledges of the business custody page', () => {
    let typeId: string;
    let employeeId: string;
    let hrPledge: string;
    let typedPledge: string;

    beforeAll(async () => {
      typeId = (
        await f.prisma.employeeType.create({ data: { name: 'Custody test' } })
      ).id;
      employeeId = (
        await f.prisma.employee.create({
          data: {
            userId: f.business.id,
            employeeTypeId: typeId,
            firstName: 'Samer',
            lastName: 'Samari',
            jobTitle: 'Assistant supervisor',
            mobileNumber: '966550611111',
            gender: 'male',
          },
        })
      ).id;
    });
    afterAll(async () => {
      await f.prisma.dataPledge.deleteMany({
        where: { pledge: { userId: f.business.id } },
      });
      await f.prisma.pledge.deleteMany({ where: { userId: f.business.id } });
      await f.prisma.employee.deleteMany({ where: { id: employeeId } });
      await f.prisma.employeeType.deleteMany({ where: { id: typeId } });
    });

    it('stores an HR pledge and a typed one; the list has the HR employee', async () => {
      hrPledge = (
        await request(f.server())
          .post(`${BASE}/pledge`)
          .set(H)
          .send({
            is_hr: true,
            employee_id: employeeId,
            cash_pledge: true,
            amount: '150',
            date: '2026-04-25',
            receive_place: 'Head office',
            data_pledge: [
              {
                address: 'Laptop',
                quantity: 1,
                description: 'Dell',
                notes: 'new',
              },
              { address: 'Keys', quantity: 2 },
              { address: 'Badge', quantity: 1 },
            ],
          })
          .expect(200)
      ).body.data.id;
      typedPledge = (
        await request(f.server())
          .post(`${BASE}/pledge`)
          .set(H)
          .send({
            employee_name: 'Shadi',
            job_title: 'Manager',
            date: '2026-05-10',
            receive_place: 'Warehouse',
          })
          .expect(200)
      ).body.data.id;
      const res = await request(f.server())
        .get(`${BASE}/pledge?per_page=10`)
        .set(H)
        .expect(200);
      const rows = res.body.data.data as {
        id: string;
        employee: Record<string, unknown> | null;
      }[];
      expect(rows.find((row) => row.id === typedPledge)?.employee).toBeNull();
      expect(rows.find((row) => row.id === hrPledge)?.employee).toMatchObject({
        id: employeeId,
        first_name: 'Samer',
        last_name: 'Samari',
        job_title: 'Assistant supervisor',
        mobile_number: '966550611111',
        gender: 'male',
      });
    });

    it('searches by number, typed name, HR employee name, job title or place', async () => {
      const search = async (text: string) =>
        (
          (
            await request(f.server())
              .get(`${BASE}/pledge?search=${encodeURIComponent(text)}`)
              .set(H)
              .expect(200)
          ).body.data.data as { id: string }[]
        ).map((row) => row.id);
      const { uniqueId } = await f.prisma.pledge.findUniqueOrThrow({
        where: { id: hrPledge },
      });
      expect(await search(`#${uniqueId}`)).toContain(hrPledge);
      expect(await search('samer')).toEqual([hrPledge]);
      expect(await search('supervisor')).toEqual([hrPledge]);
      expect(await search('shadi')).toEqual([typedPledge]);
      expect(await search('warehouse')).toEqual([typedPledge]);
      expect(await search('nobody-here')).toEqual([]);
      const theirs = await request(f.server())
        .get(`${BASE}/pledge?search=samer`)
        .set(f.other.headers)
        .expect(200);
      expect(theirs.body.data.total).toBe(0);
    });

    it('shows a pledge with its employee and items', async () => {
      const res = await request(f.server())
        .get(`${BASE}/pledge/${hrPledge}`)
        .set(H)
        .expect(200);
      expect(res.body.data).toMatchObject({
        id: hrPledge,
        cash_pledge: 1,
        is_hr: 1,
        amount: '150.00',
        date: '2026-04-25',
        receive_place: 'Head office',
        employee: { first_name: 'Samer', gender: 'male' },
        items: [
          {
            address: 'Laptop',
            quantity: 1,
            description: 'Dell',
            notes: 'new',
            pledge_id: hrPledge,
          },
          { address: 'Keys', quantity: 2 },
          { address: 'Badge', quantity: 1 },
        ],
      });
      const typed = await request(f.server())
        .get(`${BASE}/pledge/${typedPledge}`)
        .set(H)
        .expect(200);
      expect(typed.body.data).toMatchObject({ employee: null, items: [] });
    });
  });

  describe('fixed assets', () => {
    let categoryId: string;
    let assetId: string;
    let assetAccount: string;

    beforeAll(async () => {
      assetAccount = await f.account('equipment');
    });

    it('creates and updates a category (both answer 201)', async () => {
      const created = await request(f.server())
        .post(`${BASE}/fixedAssetsCategory`)
        .set(H)
        .send({
          ar_name: 'أجهزة',
          en_name: 'Devices',
          account_tree_id: assetAccount,
        })
        .expect(201);
      expect(created.body.message).toBe('Data created successfully');
      expect(created.body.data).toMatchObject({
        en_name: 'Devices',
        user_id: f.business.id,
      });
      expect(created.body.data.unique_id).toMatch(/^AC\d+$/);
      categoryId = created.body.data.id;
      const updated = await request(f.server())
        .put(`${BASE}/fixedAssetsCategory/${categoryId}`)
        .set(H)
        .send({
          ar_name: 'أجهزة 2',
          en_name: 'Devices 2',
          account_tree_id: assetAccount,
        })
        .expect(201);
      expect(updated.body.data.en_name).toBe('Devices 2');
      const list = await request(f.server())
        .get(`${BASE}/fixedAssetsCategory`)
        .set(H)
        .expect(200);
      expect(list.body.data).toHaveLength(1);
    });

    it('checks category fields and ownership', async () => {
      const empty = await request(f.server())
        .post(`${BASE}/fixedAssetsCategory`)
        .set(H)
        .send({})
        .expect(400);
      expect(empty.body.message).toBe(
        'The ar name field is required. \n The en name field is required. \n The account tree id field is required.',
      );
      const shared = await f.prisma.accountTree.findFirstOrThrow({
        where: { userId: null, code: '01.01' },
      });
      const sharedRes = await request(f.server())
        .post(`${BASE}/fixedAssetsCategory`)
        .set(H)
        .send({ ar_name: 'a', en_name: 'b', account_tree_id: shared.id })
        .expect(400);
      expect(sharedRes.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );
      await request(f.server())
        .put(`${BASE}/fixedAssetsCategory/${categoryId}`)
        .set(f.other.headers)
        .send({
          ar_name: 'a',
          en_name: 'b',
          account_tree_id: await f.account('equipment', f.other.id),
        })
        .expect(400);
    });

    it('creates an asset with an image, lists and updates it', async () => {
      const res = await request(f.server())
        .post(`${BASE}/fixedAssets`)
        .set(H)
        .field({
          ar_name: 'طابعة',
          en_name: 'Printer',
          value: '1500.50',
          description: 'Office printer',
          fixed_assets_category_id: categoryId,
          unit_id: unitId,
          tax_id: taxId,
        })
        .attach('image', PNG, { filename: 'p.png', contentType: 'image/png' })
        .expect(201);
      expect(res.body.data).toMatchObject({
        en_name: 'Printer',
        value: '1500.50',
        tax_id: taxId,
      });
      expect(res.body.data.image).toMatch(
        /^images\/ERP\/FixedAssets\/.*\.png$/,
      );
      expect(existsSync(join(storageDir, res.body.data.image))).toBe(true);
      assetId = res.body.data.id;

      const list = await request(f.server())
        .get(`${BASE}/fixedAssets`)
        .set(H)
        .expect(200);
      expect(list.body.data).toHaveLength(1);
      const updated = await request(f.server())
        .put(`${BASE}/fixedAssets/${assetId}`)
        .set(H)
        .send({ value: 1400, description: 'Used' })
        .expect(201);
      expect(updated.body.message).toBe('Data created successfully');
      expect(updated.body.data).toMatchObject({
        value: '1400.00',
        description: 'Used',
      });
      expect(
        (
          await request(f.server())
            .get(`${BASE}/fixedAssets`)
            .set(f.other.headers)
            .expect(200)
        ).body.data,
      ).toEqual([]);
    });

    it('rejects an incomplete asset and references of another business', async () => {
      const empty = await request(f.server())
        .post(`${BASE}/fixedAssets`)
        .set(H)
        .send({})
        .expect(400);
      expect(empty.body.message).toBe(
        'The ar name field is required. \n The en name field is required. \n The value field is required. \n The description field is required. \n The fixed assets category id field is required. \n The unit id field is required. \n The tax id field is required.',
      );
      const foreignUnit = await f.prisma.productUnit.create({
        data: { userId: f.other.id, name: 'Box', symbol: 'bx' },
      });
      const res = await request(f.server())
        .put(`${BASE}/fixedAssets/${assetId}`)
        .set(H)
        .send({ unit_id: foreignUnit.id })
        .expect(400);
      expect(res.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );
      await f.prisma.productUnit.delete({ where: { id: foreignUnit.id } });
    });
  });

  describe('settings', () => {
    it('saves the general settings and the policy', async () => {
      const res = await request(f.server())
        .post(`${BASE}/settings/general-settings`)
        .set(H)
        .field({
          accounting_manager: 'Omar',
          document_header_footer_color: '0xFF111111',
        })
        .attach('signature', PNG, {
          filename: 's.png',
          contentType: 'image/png',
        })
        .expect(200);
      expect(res.body.message).toBe('General settings updated successfully.');
      expect(res.body.data).toMatchObject({
        accounting_manager: 'Omar',
        document_header_footer_color: '0xFF111111',
        user_id: f.business.id,
      });
      expect(res.body.data.signature).toMatch(
        /^images\/ERP\/Accounting\/Settings\/GeneralSettings\//,
      );
      expect(res.body.data.account_ids).toMatchObject({
        debtors: expect.any(String),
        sales_service_revenue: expect.any(String),
        value_added_tax_payable: expect.any(String),
      });
      expect(res.body.data).not.toHaveProperty('created_at');
      const policy = await request(f.server())
        .post(`${BASE}/settings/salesAndReturnPolicy`)
        .set(H)
        .send({ sales_and_return_policy: 'No returns' })
        .expect(200);
      expect(policy.body.data).toMatchObject({
        sales_and_return_policy: 'No returns',
        accounting_manager: 'Omar',
      });
      expect(
        await f.prisma.accountingGeneralSetting.count({
          where: { userId: f.business.id },
        }),
      ).toBe(1);
      const read = await request(f.server())
        .get(`${BASE}/settings/general-settings`)
        .set(H)
        .expect(200);
      expect(read.body.message).toBe(
        'General settings retrieved successfully.',
      );
      expect(read.body.data).toMatchObject({
        accounting_manager: 'Omar',
        document_header_footer_color: '0xFF111111',
        sales_and_return_policy: 'No returns',
        user_id: f.business.id,
      });
      expect(read.body.data.signature).toMatch(
        /^images\/ERP\/Accounting\/Settings\/GeneralSettings\//,
      );
      expect(read.body.data).not.toHaveProperty('created_at');
      const bad = await request(f.server())
        .post(`${BASE}/settings/general-settings`)
        .set(H)
        .attach('signature', Buffer.from('x'), {
          filename: 's.txt',
          contentType: 'text/plain',
        })
        .expect(400);
      expect(bad.body.message).toBe('The signature must be an image.');
    });

    it('shows and changes the account of each payment method', async () => {
      const res = await request(f.server())
        .get(`${BASE}/settings/payment-account`)
        .set(H)
        .expect(200);
      expect(res.body.message).toBe(
        'Payment account settings retrieved successfully.',
      );
      expect(res.body.data.length).toBeGreaterThanOrEqual(2);
      const first = res.body.data[0];
      expect(
        first.account_tree.find((a: { status: boolean }) => a.status),
      ).toMatchObject({ code: '01.02.01.01' });

      const bank = first.account_tree.find(
        (a: { code: string }) => a.code === '01.02.02.01',
      );
      const updated = await request(f.server())
        .put(`${BASE}/settings/payment-account/update`)
        .set(H)
        .send({ payment_account: [{ id: first.id, account_id: bank.id }] })
        .expect(200);
      expect(updated.body.message).toBe(
        'Payment account settings updated successfully',
      );
      expect(
        updated.body.data
          .find((s: { id: string }) => s.id === first.id)
          .account_tree.find((a: { id: string }) => a.id === bank.id).status,
      ).toBe(true);
    });

    it('validates the payment account update in the 422 style', async () => {
      const res = await request(f.server())
        .put(`${BASE}/settings/payment-account/update`)
        .set(H)
        .send({ payment_account: [{}] })
        .expect(422);
      expect(res.body.errors).toEqual({
        'payment_account.0.id': ['The payment account.0.id field is required.'],
        'payment_account.0.account_id': [
          'The payment account.0.account id field is required.',
        ],
      });
      const foreign = await request(f.server())
        .put(`${BASE}/settings/payment-account/update`)
        .set(f.other.headers)
        .send({
          payment_account: [
            {
              id: (
                await f.prisma.paymentAccountSetting.findFirstOrThrow({
                  where: { userId: f.business.id },
                })
              ).id,
              account_id: await f.account('cash_in_treasury', f.other.id),
            },
          ],
        })
        .expect(422);
      expect(foreign.body.errors['payment_account.0.id'][0]).toBe(
        'The attribute does not belong to the authenticated user',
      );
    });
  });

  describe('cost centers', () => {
    let id: string;

    it('adds a center (201) and answers with the list', async () => {
      const res = await request(f.server())
        .post(`${BASE}/cost-center`)
        .set(H)
        .send({ name: 'Branch A', code: 'A1' })
        .expect(201);
      expect(res.body.message).toBe('Cost center added successfully.');
      expect(res.body.data).toEqual([
        {
          id: expect.any(String),
          unique_id: expect.stringMatching(/^CC\d{3}$/),
          name: 'Branch A',
          code: 'A1',
        },
      ]);
      id = res.body.data[0].id;
    });

    it('refuses a second center with the same code, and reports missing fields', async () => {
      const dup = await request(f.server())
        .post(`${BASE}/cost-center`)
        .set(H)
        .send({ name: 'x', code: 'A1' })
        .expect(400);
      expect(dup.body.message).toBe('The code has already been taken.');
      await request(f.server())
        .post(`${BASE}/cost-center`)
        .set(f.other.headers)
        .send({ name: 'x', code: 'A1' })
        .expect(201);
      const empty = await request(f.server())
        .post(`${BASE}/cost-center`)
        .set(H)
        .send({})
        .expect(400);
      expect(empty.body.message).toBe(
        'The name field is required. \n The code field is required.',
      );
    });

    it('updates, lists (paginated on request) and cleans lines on delete', async () => {
      const upd = await request(f.server())
        .put(`${BASE}/cost-center/${id}`)
        .set(H)
        .send({ name: 'Branch B' })
        .expect(200);
      expect(upd.body.message).toBe('Cost center updated successfully.');
      expect(upd.body.data[0].name).toBe('Branch B');
      await request(f.server())
        .post(`${BASE}/cost-center`)
        .set(H)
        .send({ name: 'Second', code: 'B2' })
        .expect(201);
      const paged = await request(f.server())
        .get(`${BASE}/cost-center?per_page=1`)
        .set(H)
        .expect(200);
      expect(paged.body.data).toMatchObject({ per_page: 1, total: 2 });
      expect(
        (
          await request(f.server())
            .get(`${BASE}/cost-center`)
            .set(H)
            .expect(200)
        ).body.data,
      ).toHaveLength(2);

      const journal = await f.prisma.journal.create({
        data: {
          userId: f.business.id,
          type: 'manual',
          date: new Date('2025-01-01'),
          amount: 1,
        },
      });
      const line = await f.prisma.accountTreeJournal.create({
        data: {
          journalId: journal.id,
          accountTreeId: await f.account('cash_in_treasury'),
          debit: 1,
          costCenterId: id,
        },
      });
      const del = await request(f.server())
        .delete(`${BASE}/cost-center/${id}`)
        .set(H)
        .expect(200);
      expect(del.body.message).toBe('Cost center deleted successfully.');
      expect(del.body.data).toHaveLength(1);
      expect(
        (
          await f.prisma.accountTreeJournal.findUniqueOrThrow({
            where: { id: line.id },
          })
        ).costCenterId,
      ).toBeNull();
    });

    it("cannot touch another business's center", async () => {
      const theirs = await f.prisma.costCenter.findFirstOrThrow({
        where: { userId: f.other.id },
      });
      const res = await request(f.server())
        .put(`${BASE}/cost-center/${theirs.id}`)
        .set(H)
        .send({ name: 'x' })
        .expect(400);
      expect(res.body.message).toBe(
        'The attribute does not belong to the authenticated user',
      );
      await request(f.server())
        .delete(`${BASE}/cost-center/${theirs.id}`)
        .set(H)
        .expect(400);
      const none = await request(f.server())
        .delete(`${BASE}/cost-center`)
        .set(H)
        .expect(400);
      expect(none.body.message).toBe('The id field is required.');
    });
  });
});
