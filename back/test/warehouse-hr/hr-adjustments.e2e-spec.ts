import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createWorld, World } from './world';

jest.setTimeout(60_000);

const DONE = 'The operation was successful.';

describe('HR rewards, discounts and social insurance (e2e)', () => {
  let world: World;
  let employeeId: string;
  let otherEmployeeId: string;
  const server = () => world.app.getHttpServer();
  const base = '/api/v1/business/humanResourcesSection';

  beforeAll(async () => {
    world = await createWorld();
    const create = (userId: string, name: string) =>
      world.prisma.employee.create({
        data: {
          userId,
          employeeTypeId: world.employeeTypeId,
          employeeName: name,
        },
      });
    const tag = randomUUID().slice(0, 8);
    employeeId = (await create(world.userId, `wh-${tag}-1`)).id;
    otherEmployeeId = (await create(world.otherUserId, `wh-${tag}-2`)).id;
  });

  afterAll(() => world.close());

  it('requires a business token', async () => {
    await request(server()).get(`${base}/reward`).expect(401);
    await request(server()).get(`${base}/discount`).expect(401);
    await request(server()).get(`${base}/socialInsurance`).expect(401);
  });

  describe('rewards', () => {
    let id: string;

    it('creates a reward (201) and lists it with the employee and its type', async () => {
      const created = await request(server())
        .post(`${base}/reward`)
        .set(world.headers)
        .send({
          date: '2025-03-10',
          type: 'awarding',
          employee_id: employeeId,
          value: 150.5,
          description: 'Good month',
        })
        .expect(201);
      expect(created.body.message).toBe('Data created successfully');
      expect(created.body.data).toMatchObject({
        user_id: world.userId,
        date: '2025-03-10',
        type: 'awarding',
        value: '150.50',
      });
      id = created.body.data.id;

      const list = await request(server())
        .get(`${base}/reward?search=awarding`)
        .set(world.headers)
        .expect(200);
      expect(list.body.data.total).toBe(1);
      expect(list.body.data.data[0].employee).toMatchObject({
        id: employeeId,
        employee_type: { id: world.employeeTypeId },
      });
    });

    it('updates (all fields required, like the old request) and deletes with the English message', async () => {
      const updated = await request(server())
        .put(`${base}/reward/${id}`)
        .set(world.headers)
        .send({
          date: '2025-03-11',
          type: 'others',
          employee_id: employeeId,
          value: 20,
        })
        .expect(200);
      expect(updated.body).toMatchObject({
        message: DONE,
        data: { id, type: 'others', value: '20.00', date: '2025-03-11' },
      });

      const partial = await request(server())
        .put(`${base}/reward/${id}`)
        .set(world.headers)
        .send({ value: 5 })
        .expect(400);
      expect(partial.body.message).toContain('The date field is required.');

      const deleted = await request(server())
        .delete(`${base}/reward/${id}`)
        .set(world.headers)
        .expect(200);
      expect(deleted.body).toMatchObject({ message: DONE, data: true });
    });

    it('validates input and refuses employees and rewards of another user', async () => {
      const bad = await request(server())
        .post(`${base}/reward`)
        .set(world.headers)
        .send({
          date: 'x',
          type: 'gift',
          value: -1,
          employee_id: otherEmployeeId,
        })
        .expect(400);
      expect(bad.body.message).toContain('The date is not a valid date.');
      expect(bad.body.message).toContain('The selected type is invalid.');
      expect(bad.body.message).toContain('The value must be at least 0.');

      const foreign = await request(server())
        .post(`${base}/reward`)
        .set(world.headers)
        .send({
          date: '2025-03-10',
          type: 'others',
          employee_id: otherEmployeeId,
          value: 1,
        })
        .expect(400);
      expect(foreign.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );

      const unknown = await request(server())
        .put(`${base}/reward/${randomUUID()}`)
        .set(world.headers)
        .send({
          date: '2025-03-10',
          type: 'others',
          employee_id: employeeId,
          value: 1,
        })
        .expect(400);
      expect(unknown.body.message).toBe('The selected id is invalid.');
    });
  });

  describe('search by employee and readable id (business HR pages)', () => {
    it('finds rewards and discounts by the employee name, job title or mobile and by the id', async () => {
      const tag = randomUUID().slice(0, 8);
      const employee = await world.prisma.employee.create({
        data: {
          userId: world.userId,
          employeeTypeId: world.employeeTypeId,
          employeeName: `srch-${tag}`,
          firstName: `Salem${tag}`,
          jobTitle: `Supervisor${tag}`,
          mobileNumber: `9665${tag.replace(/\D/g, '').padEnd(8, '1').slice(0, 8)}`,
        },
      });
      const body = {
        date: '2025-04-01',
        employee_id: employee.id,
        value: 10,
      };
      const reward = await request(server())
        .post(`${base}/reward`)
        .set(world.headers)
        .send({ ...body, type: 'commission' })
        .expect(201);
      const discount = await request(server())
        .post(`${base}/discount`)
        .set(world.headers)
        .send({ ...body, type: 'others' })
        .expect(201);

      const found = async (route: string, search: string) =>
        (
          await request(server())
            .get(`${base}/${route}`)
            .query({ search })
            .set(world.headers)
            .expect(200)
        ).body.data.data.map((row: { id: string }) => row.id);

      for (const search of [
        `salem${tag}`,
        `SUPERVISOR${tag}`,
        employee.mobileNumber as string,
      ]) {
        expect(await found('reward', search)).toEqual([reward.body.data.id]);
        expect(await found('discount', search)).toEqual([
          discount.body.data.id,
        ]);
      }
      expect(await found('reward', reward.body.data.unique_id)).toContain(
        reward.body.data.id,
      );
      expect(await found('discount', discount.body.data.unique_id)).toContain(
        discount.body.data.id,
      );
      // Another owner never sees them, whatever the search.
      const other = await request(server())
        .get(`${base}/reward`)
        .query({ search: `salem${tag}` })
        .set(world.otherHeaders)
        .expect(200);
      expect(other.body.data.total).toBe(0);

      await world.prisma.employee.delete({ where: { id: employee.id } });
    });
  });

  describe('discounts', () => {
    let id: string;

    it('creates, lists, partially updates and deletes (data null)', async () => {
      const created = await request(server())
        .post(`${base}/discount`)
        .set(world.headers)
        .send({
          date: '2025-03-12',
          type: 'violation_system',
          employee_id: employeeId,
          value: '75',
        })
        .expect(201);
      id = created.body.data.id;
      expect(created.body.data.value).toBe('75.00');

      const list = await request(server())
        .get(`${base}/discount`)
        .set(world.headers)
        .expect(200);
      expect(list.body.data.data).toHaveLength(1);

      const updated = await request(server())
        .put(`${base}/discount/${id}`)
        .set(world.headers)
        .send({ value: 80 })
        .expect(200);
      expect(updated.body.data).toMatchObject({
        id,
        value: '80.00',
        type: 'violation_system',
      });

      const deleted = await request(server())
        .delete(`${base}/discount/${id}`)
        .set(world.headers)
        .expect(200);
      expect(deleted.body).toMatchObject({ message: DONE, data: null });
    });

    it('rejects an unknown type on create', async () => {
      const res = await request(server())
        .post(`${base}/discount`)
        .set(world.headers)
        .send({
          date: '2025-03-12',
          type: 'tax',
          employee_id: employeeId,
          value: 1,
        })
        .expect(400);
      expect(res.body.message).toBe('The selected type is invalid.');
    });
  });

  describe('social insurance plans and salary settings', () => {
    let id: string;

    it('creates a plan with existing accounts and lists it', async () => {
      const created = await request(server())
        .post(`${base}/socialInsurance`)
        .set(world.headers)
        .send({
          name: 'GOSI',
          employee_share: 9.75,
          company_share: 11.75,
          account_tree_deductions: world.accountId,
          account_tree_expenses: world.accountId,
        })
        .expect(201);
      expect(created.body.data).toMatchObject({
        name: 'GOSI',
        employee_share: '9.75',
        company_share: '11.75',
      });
      id = created.body.data.id;

      const list = await request(server())
        .get(`${base}/socialInsurance?search=gos`)
        .set(world.headers)
        .expect(200);
      expect(list.body.data.total).toBe(1);
      // New: the accounts' code and names for the dashboard list.
      const account = await world.prisma.accountTree.findUniqueOrThrow({
        where: { id: world.accountId },
      });
      expect(list.body.data.data[0]).toMatchObject({
        account_tree_deductions: world.accountId,
        deductions_account: {
          id: world.accountId,
          code: account.code,
          name_ar: account.nameAr,
          name_en: account.nameEn,
        },
        expenses_account: { id: world.accountId },
      });

      const foreign = await request(server())
        .get(`${base}/socialInsurance`)
        .set(world.otherHeaders)
        .expect(200);
      expect(foreign.body.data.total).toBe(0);
    });

    it("refuses another business user's account but takes a shared one", async () => {
      const plan = {
        name: 'Other GOSI',
        employee_share: 1,
        company_share: 1,
        account_tree_deductions: world.accountId,
        account_tree_expenses: world.accountId,
      };
      const res = await request(server())
        .post(`${base}/socialInsurance`)
        .set(world.otherHeaders)
        .send(plan)
        .expect(400);
      expect(res.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );

      const shared = await world.prisma.accountTree.create({
        data: {
          position: 1,
          nameEn: 'Shared',
          nameAr: 'مشترك',
          code: `S${randomUUID().slice(0, 6)}`,
          canReceiveAndPay: false,
          accountNature: 'debit',
        },
      });
      try {
        const ok = await request(server())
          .post(`${base}/socialInsurance`)
          .set(world.otherHeaders)
          .send({
            ...plan,
            account_tree_deductions: shared.id,
            account_tree_expenses: shared.id,
          })
          .expect(201);
        await world.prisma.socialInsurancePlan.delete({
          where: { id: ok.body.data.id },
        });
      } finally {
        await world.prisma.accountTree.delete({ where: { id: shared.id } });
      }
    });

    it('updates some fields, rejects an unknown account and deletes', async () => {
      const updated = await request(server())
        .put(`${base}/socialInsurance/${id}`)
        .set(world.headers)
        .send({ name: 'GOSI 2' })
        .expect(200);
      expect(updated.body.data).toMatchObject({
        id,
        name: 'GOSI 2',
        employee_share: '9.75',
      });

      const bad = await request(server())
        .put(`${base}/socialInsurance/${id}`)
        .set(world.headers)
        .send({ account_tree_expenses: randomUUID() })
        .expect(400);
      expect(bad.body.message).toBe(
        'The selected account tree expenses is invalid.',
      );

      const foreign = await request(server())
        .put(`${base}/socialInsurance/${id}`)
        .set(world.otherHeaders)
        .send({ name: 'hijack' })
        .expect(400);
      expect(foreign.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );

      const deleted = await request(server())
        .delete(`${base}/socialInsurance/${id}`)
        .set(world.headers)
        .expect(200);
      expect(deleted.body.data).toBeNull();
    });

    it('stores the salary accounts and checks they exist', async () => {
      const accounts = Object.fromEntries(
        [
          'employee_dues_creditors',
          'salaries_direct_cost_expenses',
          'general_salaries_expenses',
          'bonus_expense_account',
          'revenue_account_deductions',
        ].map((key) => [key, world.accountId]),
      );
      const created = await request(server())
        .post(`${base}/salarySettings`)
        .set(world.headers)
        .send(accounts)
        .expect(201);
      expect(created.body.data).toMatchObject({
        user_id: world.userId,
        ...accounts,
      });

      const bad = await request(server())
        .post(`${base}/salarySettings`)
        .set(world.headers)
        .send({ ...accounts, bonus_expense_account: randomUUID() })
        .expect(400);
      expect(bad.body.message).toBe(
        'The selected bonus expense account is invalid.',
      );
    });
  });
});
