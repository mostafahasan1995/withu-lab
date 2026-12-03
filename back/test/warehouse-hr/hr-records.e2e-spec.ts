import '../infra/storage-env';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createWorld, World } from './world';

jest.setTimeout(60_000);

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('HR settings, advances, attendance, end of service and payroll (e2e)', () => {
  let world: World;
  let employeeId: string;
  const server = () => world.app.getHttpServer();
  const base = '/api/v1/business/humanResourcesSection';
  const time = (value: string) => new Date(`1970-01-01T${value}:00.000Z`);

  beforeAll(async () => {
    world = await createWorld();
    // Salary 4800: the minute rate is 4800 / 14400 = 1/3.
    employeeId = (
      await world.prisma.employee.create({
        data: {
          userId: world.userId,
          employeeTypeId: world.employeeTypeId,
          employeeName: `wh-${randomUUID().slice(0, 8)}`,
          firstName: 'Huda',
          lastName: 'Saleh',
          jobTitle: 'Supervisor',
          salary: '4800',
          transportationAllowance: '300',
          housingAllowance: '500',
          shiftStart: time('09:00'),
          shiftEnd: time('17:00'),
        },
      })
    ).id;
  });

  afterAll(() => world.close());

  it('requires a business token', async () => {
    await request(server()).get(`${base}/payroll`).expect(401);
    await request(server()).get(`${base}/employeeAttendance`).expect(401);
  });

  describe('HR settings', () => {
    it('stores the delay and extra rules; `data` comes back as encoded text like the old API', async () => {
      const res = await request(server())
        .post(`${base}/settings`)
        .set(world.headers)
        .send({
          hr_manager: 'Sara',
          data: [
            {
              type: 'delay',
              from_minute: 0,
              to_minute: 30,
              salary_percentage: 50,
            },
            {
              type: 'extra',
              from_minute: 0,
              to_minute: 60,
              salary_percentage: 100,
            },
          ],
        })
        .expect(201);
      expect(res.body.message).toBe('Data created successfully');
      expect(JSON.parse(res.body.data.data)).toHaveLength(2);
      expect(res.body.data).toMatchObject({
        user_id: world.userId,
        hr_manager: 'Sara',
        image: null,
      });
    });

    it('validates each rule and accepts a signature image', async () => {
      const bad = await request(server())
        .post(`${base}/settings`)
        .set(world.headers)
        .send({
          data: [
            {
              type: 'late',
              from_minute: 10,
              to_minute: 5,
              salary_percentage: 150,
            },
          ],
        })
        .expect(400);
      expect(bad.body.message).toContain(
        'The selected data.0.type is invalid.',
      );
      expect(bad.body.message).toContain(
        'The data.0.to minute must be greater than from_minute.',
      );

      const withImage = await request(server())
        .post(`${base}/settings`)
        .set(world.headers)
        .field('data[0][type]', 'delay')
        .field('data[0][from_minute]', '0')
        .field('data[0][to_minute]', '30')
        .field('data[0][salary_percentage]', '50')
        .attach('image', PNG, { filename: 's.png', contentType: 'image/png' })
        .expect(201);
      expect(withImage.body.data.image).toMatch(
        /^images\/HR\/Signature\/s_\d{14}_.*\.png$/,
      );
      // The second row is now the latest settings: restore the two-rule settings for payroll below.
      await request(server())
        .post(`${base}/settings`)
        .set(world.headers)
        .send({
          data: [
            {
              type: 'delay',
              from_minute: 0,
              to_minute: 30,
              salary_percentage: 50,
            },
            {
              type: 'extra',
              from_minute: 0,
              to_minute: 60,
              salary_percentage: 100,
            },
          ],
        })
        .expect(201);
    });
  });

  describe('advances', () => {
    it('creates an advance with a normalised phone and lists it', async () => {
      const created = await request(server())
        .post(`${base}/advance`)
        .set(world.headers)
        .send({
          employee_name: 'Ali',
          employee_id: employeeId,
          job_name: 'Guard',
          phone: '0512345678',
          advance_amount: 400,
          discount_amount: 100,
          date: '2025-03-05',
          start_date: '2025-03-05',
          end_date: '2025-07-05',
        })
        .expect(201);
      expect(created.body.data).toMatchObject({
        phone: '966512345678',
        advance_amount: '400.00',
        end_date: '2025-07-05',
      });

      const list = await request(server())
        .get(`${base}/advance?search=Guard`)
        .set(world.headers)
        .expect(200);
      expect(list.body.data.total).toBe(1);
    });

    it('rejects a phone that is not a Saudi mobile and an end date before the start date', async () => {
      const advance = {
        employee_name: 'Ali',
        employee_id: employeeId,
        job_name: 'Guard',
        phone: '0512345678',
        advance_amount: 1,
        discount_amount: 1,
        date: '2025-03-05',
        start_date: '2025-03-05',
        end_date: '2025-07-05',
      };
      const phone = await request(server())
        .post(`${base}/advance`)
        .set(world.headers)
        .send({ ...advance, phone: '12345' })
        .expect(400);
      expect(phone.body.message).toBe('The phone field is required.');

      const dates = await request(server())
        .post(`${base}/advance`)
        .set(world.headers)
        .send({ ...advance, end_date: '2025-03-01' })
        .expect(400);
      expect(dates.body.message).toBe(
        'The end date must be a date after or equal to start_date.',
      );
    });
  });

  describe('attendance', () => {
    const day = (date: string, entry: string, exit: string) => ({
      employee_id: undefined as string | undefined,
      date,
      entry_time: entry,
      longitude_entry: '46.7',
      latitude_entry: '24.7',
      exit_time: exit,
      longitude_exit: '46.7',
      latitude_exit: '24.7',
    });

    it('records three days (the response echoes the request values) and lists them', async () => {
      for (const [date, entry, exit, duration] of [
        ['2025-03-02', '09:10', '17:00', '07:50'],
        ['2025-03-03', '09:00', '17:30', '08:30'],
        ['2025-03-04', '09:20', '18:00', '08:40'],
      ]) {
        const res = await request(server())
          .post(`${base}/employeeAttendance`)
          .set(world.headers)
          .send({ ...day(date, entry, exit), employee_id: employeeId })
          .expect(201);
        expect(res.body.data).toMatchObject({
          user_id: world.userId,
          date,
          entry_time: entry,
          exit_time: exit,
          duration,
        });
      }
      const list = await request(server())
        .get(`${base}/employeeAttendance?search=2025-03-03`)
        .set(world.headers)
        .expect(200);
      expect(list.body.data.data).toHaveLength(1);
      expect(list.body.data.data[0]).toMatchObject({
        entry_time: '09:00:00',
        duration: '08:30:00',
        employee: { id: employeeId },
      });
    });

    it('finds the days by the employee name too (dashboard search)', async () => {
      for (const search of ['huda', 'SALEH', 'wh-']) {
        const list = await request(server())
          .get(`${base}/employeeAttendance?search=${search}`)
          .set(world.headers)
          .expect(200);
        expect(list.body.data.total).toBe(3);
        expect(list.body.data.data[0].employee).toMatchObject({
          first_name: 'Huda',
          job_title: 'Supervisor',
        });
      }
      const none = await request(server())
        .get(`${base}/employeeAttendance?search=nobody`)
        .set(world.headers)
        .expect(200);
      expect(none.body.data.total).toBe(0);
      const foreign = await request(server())
        .get(`${base}/employeeAttendance?search=huda`)
        .set(world.otherHeaders)
        .expect(200);
      expect(foreign.body.data.total).toBe(0);
    });

    it('requires the exit after the entry and a real time format', async () => {
      const res = await request(server())
        .post(`${base}/employeeAttendance`)
        .set(world.headers)
        .send({
          ...day('2025-03-05', '10:00', '09:00'),
          employee_id: employeeId,
        })
        .expect(400);
      expect(res.body.message).toBe(
        'The exit time must be a date after entry_time.',
      );

      const format = await request(server())
        .post(`${base}/employeeAttendance`)
        .set(world.headers)
        .send({
          ...day('2025-03-05', '10am', '11:00'),
          employee_id: employeeId,
        })
        .expect(400);
      expect(format.body.message).toBe(
        'The entry time does not match the format H:i.',
      );
    });
  });

  describe('end of service', () => {
    it('stores the amount as entered (the old API has no formula) and lists it with the employee name', async () => {
      const created = await request(server())
        .post(`${base}/endOfService`)
        .set(world.headers)
        .send({
          reason: 'resignation',
          date: '2025-03-31',
          note: 'Moved city',
          amount: 12500.75,
          employee_id: employeeId,
        })
        .expect(201);
      expect(created.body.data).toMatchObject({
        reason: 'resignation',
        amount: '12500.75',
        date: '2025-03-31',
      });

      const list = await request(server())
        .get(`${base}/endOfService`)
        .set(world.headers)
        .expect(200);
      expect(Object.keys(list.body.data.data[0].employee).sort()).toEqual([
        'employee_name',
        'first_name',
        'id',
        'last_name',
      ]);
      expect(list.body.data.data[0].employee).toMatchObject({
        id: employeeId,
        first_name: 'Huda',
        last_name: 'Saleh',
      });
    });

    it('finds the benefits by the employee name or the reason (dashboard search)', async () => {
      for (const search of ['huda', 'resign']) {
        const list = await request(server())
          .get(`${base}/endOfService?search=${search}`)
          .set(world.headers)
          .expect(200);
        expect(list.body.data.total).toBe(1);
      }
      const none = await request(server())
        .get(`${base}/endOfService?search=retire`)
        .set(world.headers)
        .expect(200);
      expect(none.body.data.total).toBe(0);
      const foreign = await request(server())
        .get(`${base}/endOfService?search=huda`)
        .set(world.otherHeaders)
        .expect(200);
      expect(foreign.body.data.total).toBe(0);
    });

    it('rejects an unknown reason and a missing note', async () => {
      const res = await request(server())
        .post(`${base}/endOfService`)
        .set(world.headers)
        .send({
          reason: 'fired',
          date: '2025-03-31',
          amount: 1,
          employee_id: employeeId,
        })
        .expect(400);
      expect(res.body.message).toContain('The selected reason is invalid.');
      expect(res.body.message).toContain('The note field is required.');
    });
  });

  describe('payroll', () => {
    it('computes the month: base + allowances + rewards + overtime - discounts - advances - delays', async () => {
      await world.prisma.employeeReward.createMany({
        data: [
          {
            userId: world.userId,
            employeeId,
            type: 'awarding',
            date: new Date('2025-03-10'),
            value: '200',
          },
          {
            userId: world.userId,
            employeeId,
            type: 'others',
            date: new Date('2025-03-11'),
            value: '100.5',
          },
          // Another month: not counted.
          {
            userId: world.userId,
            employeeId,
            type: 'others',
            date: new Date('2025-04-01'),
            value: '999',
          },
        ],
      });
      await world.prisma.employeeDiscount.create({
        data: {
          userId: world.userId,
          employeeId,
          type: 'others',
          date: new Date('2025-03-12'),
          value: '50',
        },
      });
      // The 400.00 advance of 2025-03-05 was created above.

      const res = await request(server())
        .get(`${base}/payroll?year=2025&month=3`)
        .set(world.headers)
        .expect(200);
      expect(res.body.message).toBe('Data displayed successfully');
      expect(res.body.data).toEqual([
        {
          employee: {
            id: employeeId,
            name: expect.any(String),
            first_name: 'Huda',
            last_name: 'Saleh',
            job_title: 'Supervisor',
            salary: '4800.00',
            transportation_allowance: '300.00',
            housing_allowance: '500.00',
            profit_commission: '0',
          },
          // 10 + 20 late minutes, rate 30 * 1/3 * 50% = 5 -> 150
          total_delays: {
            hours: '0',
            minutes: '30',
            total_amount: '150',
            ratePerMinute: '5',
          },
          // 470 + 510 + 520 minutes = 25 hours
          work_hours: '25',
          // 30 + 60 minutes after 17:00, rate 60 * 1/3 * 100% = 20 -> 1800
          overtime_hours: {
            hours: '1',
            minutes: '30',
            total_amount: '1800',
            ratePerMinute: '20',
          },
          total_rewards: '300.5',
          total_discounts: '50',
          total_advances: '400',
          total_pledges: '0',
          // 4800 + 300 + 500 + 0 + 300.5 + 1800 - 50 - 400 - 150
          total_salary: '7100.5',
        },
      ]);
    });

    it('lists the employees with zeros when the month or year is missing', async () => {
      const res = await request(server())
        .get(`${base}/payroll`)
        .set(world.headers)
        .expect(200);
      expect(res.body.data).toHaveLength(1);
      // Only the fixed pay: 4800 + 300 + 500.
      expect(res.body.data[0]).toMatchObject({
        total_salary: '5600',
        work_hours: '0',
      });
    });

    it('does not include the employees of another business user', async () => {
      const res = await request(server())
        .get(`${base}/payroll?year=2025&month=3`)
        .set(world.otherHeaders)
        .expect(200);
      expect(res.body.data).toEqual([]);
    });
  });
});
