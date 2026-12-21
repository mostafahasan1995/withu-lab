import { storageDir } from '../infra/storage-env';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createWorld, World } from './world';

jest.setTimeout(60_000);

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
const tag = randomUUID().slice(0, 8);

/** What the web HR pages (employees dialog, settings page) added to the HR routes. */
describe('HR employees and settings for the web dashboard (e2e)', () => {
  let world: World;
  let permissionId: string;
  let mainDepartmentId: string;
  const server = () => world.app.getHttpServer();
  const base = '/api/v1/business/humanResourcesSection';

  beforeAll(async () => {
    world = await createWorld();
    const main = await world.prisma.mainDepartment.create({
      data: { nameMainDepartment: `Web main ${tag}` },
    });
    mainDepartmentId = main.id;
    const sub = await world.prisma.subDepartment.create({
      data: { nameSubDepartment: `Web sub ${tag}`, mainDepartmentId },
    });
    permissionId = (
      await world.prisma.permission.create({
        data: {
          name: `add_web_${tag}`,
          guardName: 'api_employees',
          subDepartmentId: sub.id,
        },
      })
    ).id;
  });

  afterAll(async () => {
    await world.prisma.mainDepartment.delete({
      where: { id: mainDepartmentId },
    });
    await world.close();
  });

  describe('employees', () => {
    let employeeId: string;

    it('adds an employee with every field of the six steps', async () => {
      const res = await request(server())
        .post(`${base}/employee/add`)
        .set(world.headers)
        .send({
          first_name: 'سالم',
          last_name: 'السالم',
          birth_date: '1999-02-25',
          gender: 'male',
          employee_type_id: world.employeeTypeId,
          job_title: 'محاسب',
          ide: '535474',
          mobile_number: '+966550611111',
          bank_name: 'Rajhi',
          nationality: 'سعودي',
          account_number: 'SA0380000000608010167519',
          salary: 5000,
          housing_allowance: 1000,
          transportation_allowance: 300,
          ratio: 5,
          profit_commission: 2,
          shift_start: '09:00',
          shift_end: '17:00',
          holidays: ['friday', 'saturday'],
          overtime_start: '17:00',
          overtime_end: '20:00',
          social_welfare: '9.75',
          calculation_method: 'basic',
          dashboard: true,
          employee_name: `web-${tag}`,
          password: 'secret-pass-1',
          permissionsId: [permissionId],
        })
        .expect(201);
      employeeId = res.body.data.id;
      expect(res.body.data).toMatchObject({
        first_name: 'سالم',
        job_title: 'محاسب',
        ide: '535474',
        account_number: 'SA0380000000608010167519',
        salary: '5000.00',
        ratio: '5.00',
        overtime_start: '17:00:00',
        social_welfare: '9.75',
        employee_name: `web-${tag}`,
      });
      expect(
        await world.prisma.employeePermission.count({ where: { employeeId } }),
      ).toBe(1);
    });

    it('empties fields sent as null (the overtime switch turned off, no manager)', async () => {
      const boss = await world.prisma.employee.create({
        data: { userId: world.userId, employeeTypeId: world.employeeTypeId },
      });
      await request(server())
        .post(`${base}/employee/update/${employeeId}`)
        .set(world.headers)
        .send({ manager_id: boss.id, permissionsId: [permissionId] })
        .expect(200);

      const res = await request(server())
        .post(`${base}/employee/update/${employeeId}`)
        .set(world.headers)
        .send({
          overtime_start: null,
          overtime_end: null,
          manager_id: null,
          profit_commission: null,
          birth_date: null,
          nationality: null,
          permissionsId: [permissionId],
        })
        .expect(200);
      expect(res.body.data).toMatchObject({
        overtime_start: null,
        overtime_end: null,
        manager_id: null,
        profit_commission: null,
        birth_date: null,
        nationality: null,
        // Not sent: unchanged.
        salary: '5000.00',
        shift_start: '09:00:00',
        employee_name: `web-${tag}`,
      });
      await world.prisma.employee.delete({ where: { id: boss.id } });
    });

    it("refuses another owner's employee as the manager", async () => {
      const foreign = await world.prisma.employee.create({
        data: {
          userId: world.otherUserId,
          employeeTypeId: world.employeeTypeId,
        },
      });
      const res = await request(server())
        .post(`${base}/employee/update/${employeeId}`)
        .set(world.headers)
        .send({ manager_id: foreign.id })
        .expect(400);
      expect(res.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );
      const added = await request(server())
        .post(`${base}/employee/add`)
        .set(world.headers)
        .send({
          employee_type_id: world.employeeTypeId,
          manager_id: foreign.id,
        })
        .expect(400);
      expect(added.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );
      await world.prisma.employee.delete({ where: { id: foreign.id } });
    });

    it('dashboard false removes the login and the permissions; leaving it out keeps them', async () => {
      await request(server())
        .post(`${base}/employee/update/${employeeId}`)
        .set(world.headers)
        .send({ job_title: 'مدير', permissionsId: [permissionId] })
        .expect(200);
      let stored = await world.prisma.employee.findUniqueOrThrow({
        where: { id: employeeId },
      });
      expect(stored.employeeName).toBe(`web-${tag}`);
      expect(stored.password).toBeTruthy();

      const off = await request(server())
        .post(`${base}/employee/update/${employeeId}`)
        .set(world.headers)
        .send({
          dashboard: false,
          employee_name: `web-${tag}`,
          password: 'ignored-pass-1',
          permissionsId: [permissionId],
        })
        .expect(200);
      expect(off.body.data.employee_name).toBeNull();
      stored = await world.prisma.employee.findUniqueOrThrow({
        where: { id: employeeId },
      });
      expect(stored.password).toBeNull();
      expect(
        await world.prisma.employeePermission.count({ where: { employeeId } }),
      ).toBe(0);

      const login = await request(server())
        .post('/api/v1/employees/login')
        .send({ employee_name: `web-${tag}`, password: 'secret-pass-1' });
      expect(login.status).toBe(401);
    });

    it('validates the dashboard flag', async () => {
      const res = await request(server())
        .post(`${base}/employee/update/${employeeId}`)
        .set(world.headers)
        .send({ dashboard: 'maybe' })
        .expect(400);
      expect(res.body.message).toBe(
        'The dashboard field must be true or false.',
      );
    });
  });

  describe('settings', () => {
    it('shows empty settings before the first save', async () => {
      const res = await request(server())
        .get(`${base}/settings`)
        .set(world.otherHeaders)
        .expect(200);
      expect(res.body.data).toEqual({
        id: null,
        data: [],
        hr_manager: null,
        image: null,
        updated_at: null,
        files: [],
      });
    });

    it('shows the latest rules as a list and keeps the manager and signature when not sent', async () => {
      await request(server())
        .post(`${base}/settings`)
        .set(world.headers)
        .field('hr_manager', 'Sara')
        .field('data[0][type]', 'delay')
        .field('data[0][from_minute]', '0')
        .field('data[0][to_minute]', '30')
        .field('data[0][salary_percentage]', '50')
        .attach('image', PNG, { filename: 's.png', contentType: 'image/png' })
        .expect(201);
      const saved = await request(server())
        .post(`${base}/settings`)
        .set(world.headers)
        .send({
          data: [
            {
              type: 'extra',
              from_minute: 10,
              to_minute: 60,
              salary_percentage: 25,
            },
          ],
        })
        .expect(201);
      expect(saved.body.data.hr_manager).toBe('Sara');
      expect(saved.body.data.image).toMatch(/^images\/HR\/Signature\//);

      const res = await request(server())
        .get(`${base}/settings`)
        .set(world.headers)
        .expect(200);
      expect(res.body.data).toMatchObject({
        id: saved.body.data.id,
        hr_manager: 'Sara',
        data: [
          {
            type: 'extra',
            from_minute: 10,
            to_minute: 60,
            salary_percentage: 25,
          },
        ],
      });

      // No rule at all is a valid save.
      await request(server())
        .post(`${base}/settings`)
        .set(world.headers)
        .send({ data: [] })
        .expect(201);
      const empty = await request(server())
        .get(`${base}/settings`)
        .set(world.headers)
        .expect(200);
      expect(empty.body.data.data).toEqual([]);
    });

    it('adds files (images and PDF), lists them and deletes only the own ones', async () => {
      const added = await request(server())
        .post(`${base}/settings/files`)
        .set(world.headers)
        .attach('files', PNG, {
          filename: 'stamp.png',
          contentType: 'image/png',
        })
        .attach('files', PDF, {
          filename: 'policy.pdf',
          contentType: 'application/pdf',
        })
        .expect(201);
      expect(added.body.data).toHaveLength(2);
      expect(added.body.data[0]).toMatchObject({
        name: 'stamp.png',
        mime_type: 'image/png',
        size: PNG.length,
      });
      expect(added.body.data[0].user_id).toBeUndefined();
      const [png, pdf] = added.body.data as { id: string; path: string }[];
      expect(existsSync(join(storageDir, png.path))).toBe(true);

      const shown = await request(server())
        .get(`${base}/settings`)
        .set(world.headers)
        .expect(200);
      expect(shown.body.data.files.map((f: { id: string }) => f.id)).toEqual([
        png.id,
        pdf.id,
      ]);

      const foreign = await request(server())
        .delete(`${base}/settings/files/${png.id}`)
        .set(world.otherHeaders)
        .expect(400);
      expect(foreign.body.message).toBe(
        'The attribute does not belong to the authenticated user',
      );

      await request(server())
        .delete(`${base}/settings/files/${png.id}`)
        .set(world.headers)
        .expect(200);
      expect(existsSync(join(storageDir, png.path))).toBe(false);
      expect(
        await world.prisma.hrSettingsFile.count({
          where: { userId: world.userId },
        }),
      ).toBe(1);

      const missing = await request(server())
        .delete(`${base}/settings/files/${png.id}`)
        .set(world.headers)
        .expect(400);
      expect(missing.body.message).toBe('The selected id is invalid.');
    });

    it('validates the files', async () => {
      const none = await request(server())
        .post(`${base}/settings/files`)
        .set(world.headers)
        .expect(400);
      expect(none.body.message).toBe('The files field is required.');

      const text = await request(server())
        .post(`${base}/settings/files`)
        .set(world.headers)
        .attach('files', Buffer.from('hello'), {
          filename: 'a.txt',
          contentType: 'text/plain',
        })
        .expect(400);
      expect(text.body.message).toBe(
        'The files.0 must be a file of type: jpg, png, gif, webp, pdf.',
      );
    });

    it('requires a business token', async () => {
      await request(server()).get(`${base}/settings`).expect(401);
      await request(server()).post(`${base}/settings/files`).expect(401);
    });
  });
});
