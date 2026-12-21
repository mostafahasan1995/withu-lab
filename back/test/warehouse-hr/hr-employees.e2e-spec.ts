import '../infra/storage-env';
import { compare } from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createActor, TestActor } from '../infra/actor-headers';
import { createWorld, World } from './world';

jest.setTimeout(60_000);

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const tag = randomUUID().slice(0, 8);

describe('HR employees, employee types and permissions (e2e)', () => {
  let world: World;
  let admin: TestActor;
  const adminHeaders = () => ({ ...admin.headers, lang: 'en' });
  let permissionIds: string[];
  let mainDepartmentId: string;
  const server = () => world.app.getHttpServer();
  const base = '/api/v1/business/humanResourcesSection';
  const adminBase = '/api/v1/admin/humanResourcesSection/employeeType';

  beforeAll(async () => {
    world = await createWorld();
    admin = await createActor(world.app, 'admin');
    const main = await world.prisma.mainDepartment.create({
      data: { nameMainDepartment: `WH main ${tag}` },
    });
    mainDepartmentId = main.id;
    const sub = await world.prisma.subDepartment.create({
      data: { nameSubDepartment: `WH sub ${tag}`, mainDepartmentId },
    });
    permissionIds = (
      await Promise.all(
        ['show', 'add'].map((name) =>
          world.prisma.permission.create({
            data: {
              name: `${name}_wh_${tag}`,
              guardName: 'api_employees',
              subDepartmentId: sub.id,
            },
          }),
        ),
      )
    ).map((p) => p.id);
  });

  afterAll(async () => {
    await world.prisma.mainDepartment.delete({
      where: { id: mainDepartmentId },
    });
    await world.prisma.employeeType.deleteMany({
      where: { name: { startsWith: `WH admin type ${tag}` } },
    });
    await admin.remove();
    await world.close();
  });

  it('protects every route: business routes reject admins and anonymous callers', async () => {
    await request(server()).get(`${base}/employee/index`).expect(401);
    await request(server())
      .get(`${base}/employee/index`)
      .set(adminHeaders())
      .expect(401);
    await request(server())
      .get(`${adminBase}/index`)
      .set(world.headers)
      .expect(401);
  });

  describe('employee types (admin)', () => {
    let typeId: string;

    it('adds, lists and updates a type, with the old messages and statuses', async () => {
      const add = await request(server())
        .post(`${adminBase}/add`)
        .set(adminHeaders())
        .send({ name: `WH admin type ${tag}` })
        .expect(201);
      expect(add.body).toMatchObject({
        success: true,
        message: 'Data created successfully',
        data: { name: `WH admin type ${tag}` },
      });
      expect(add.body.data.created_at).toBeUndefined();
      typeId = add.body.data.id;

      const list = await request(server())
        .get(`${adminBase}/index?search=admin type ${tag}`)
        .set(adminHeaders())
        .expect(200);
      expect(list.body.data.total).toBe(1);

      const update = await request(server())
        .post(`${adminBase}/update/${typeId}`)
        .set(adminHeaders())
        .send({ name: `WH admin type ${tag} v2` })
        .expect(200);
      expect(update.body.message).toBe('Update data successfully');
      expect(update.body.data.name).toBe(`WH admin type ${tag} v2`);
    });

    it('is also listed for the business user', async () => {
      const res = await request(server())
        .get(
          `/api/v1/business/humanResourcesSection/employeeType/index?search=admin type ${tag}`,
        )
        .set(world.headers)
        .expect(200);
      expect(res.body.data.data).toHaveLength(1);
    });

    it('validates the name and the id', async () => {
      const noName = await request(server())
        .post(`${adminBase}/add`)
        .set(adminHeaders())
        .send({})
        .expect(400);
      expect(noName.body).toEqual({
        success: false,
        message: 'The name field is required.',
      });
      const unknown = await request(server())
        .post(`${adminBase}/update/${randomUUID()}`)
        .set(adminHeaders())
        .send({ name: 'x' })
        .expect(400);
      expect(unknown.body.message).toBe('The selected id is invalid.');
    });

    it('refuses to delete a type that has employees unless {status} is true', async () => {
      const employee = await world.prisma.employee.create({
        data: {
          userId: world.userId,
          employeeTypeId: typeId,
          employeeName: `wh-${tag}-t`,
        },
      });
      const blocked = await request(server())
        .delete(`${adminBase}/delete/${typeId}/0`)
        .set(adminHeaders())
        .expect(400);
      expect(blocked.body.message).toBe(
        "Relation 'employees' has 1 related records.",
      );

      await world.prisma.employee.delete({ where: { id: employee.id } });
      const deleted = await request(server())
        .delete(`${adminBase}/delete/${typeId}/0`)
        .set(adminHeaders())
        .expect(200);
      expect(deleted.body).toMatchObject({
        message: 'Data deleted successfully',
        data: true,
      });
    });
  });

  describe('permission tree', () => {
    it('lists main departments with sub departments and permissions', async () => {
      const res = await request(server())
        .get(`${base}/permission/index`)
        .set(world.headers)
        .expect(200);
      const main = res.body.data.find(
        (d: { id: string }) => d.id === mainDepartmentId,
      );
      expect(
        main.sub_departments[0].permissions
          .map((p: { id: string }) => p.id)
          .sort(),
      ).toEqual([...permissionIds].sort());
      expect(main.created_at).toBeUndefined();
      expect(main.sub_departments[0].main_department_id).toBeUndefined();
      // The tree of prisma/sql/hr-permissions.sql (npm run db:setup): the sidebar's pages, each
      // with view / add / edit / delete.
      const hr = res.body.data.find(
        (d: { name_main_department: string }) =>
          d.name_main_department === 'الموارد البشرية',
      );
      expect(
        hr.sub_departments.map(
          (s: { name_sub_department: string }) => s.name_sub_department,
        ),
      ).toEqual(expect.arrayContaining(['الموظفين', 'السلف', 'الرواتب']));
      expect(
        hr.sub_departments[0].permissions.map((p: { name: string }) => p.name),
      ).toEqual([
        'show_hr_employees',
        'add_hr_employees',
        'edit_hr_employees',
        'delete_hr_employees',
      ]);
    });
  });

  describe('employees', () => {
    let employeeId: string;
    let boss: string;

    it('adds an employee with permissions, a hashed password and a photo', async () => {
      const res = await request(server())
        .post(`${base}/employee/add`)
        .set(world.headers)
        .field('employee_name', `wh-${tag}-a`)
        .field('password', 'secret-pass-1')
        .field('first_name', 'Ali')
        .field('employee_type_id', world.employeeTypeId)
        .field('shift_start', '09:00')
        .field('shift_end', '17:00')
        .field('holidays[0]', 'friday')
        .field('holidays[1]', 'saturday')
        .field('salary', '4800')
        .field('gender', 'male')
        .field('birth_date', '1990-05-17')
        .field('permissionsId[0]', permissionIds[0])
        .attach('residence_permit_photo', PNG, {
          filename: 'p.png',
          contentType: 'image/png',
        })
        .expect(201);
      expect(res.body.message).toBe('Data created successfully');
      const data = res.body.data;
      employeeId = data.id;
      expect(data).toMatchObject({
        user_id: world.userId,
        employee_name: `wh-${tag}-a`,
        shift_start: '09:00:00',
        holidays: ['friday', 'saturday'],
        salary: '4800.00',
        birth_date: '1990-05-16T21:00:00.000000Z',
      });
      expect(data.password).toBeUndefined();
      expect(data.created_at).toBeUndefined();
      expect(data.residence_permit_photo).toMatch(
        /^images\/HumanResourcesSection\/ResidencePermitPhoto\/p_\d{14}_.*\.png$/,
      );

      const stored = await world.prisma.employee.findUniqueOrThrow({
        where: { id: employeeId },
      });
      expect(await compare('secret-pass-1', stored.password as string)).toBe(
        true,
      );
    });

    it('shows the employee with its permissions and pivot', async () => {
      const res = await request(server())
        .get(`${base}/employee/show/${employeeId}`)
        .set(world.headers)
        .expect(200);
      expect(res.body.data.permissions).toHaveLength(1);
      expect(res.body.data.permissions[0]).toMatchObject({
        id: permissionIds[0],
        pivot: {
          model_id: employeeId,
          permission_id: permissionIds[0],
          model_type: 'App\\Models\\HumanResourcesSection\\Employee',
        },
      });
    });

    it('lists with pagination and searches the names', async () => {
      const res = await request(server())
        .get(`${base}/employee/index?search=Ali&per_page=5`)
        .set(world.headers)
        .expect(200);
      expect(res.body.data).toMatchObject({ per_page: 5, total: 1 });
      expect(res.body.data.data[0].id).toBe(employeeId);
      expect(res.body.data.data[0].permissions).toHaveLength(1);
    });

    it('replaces the permissions on update and detaches all when none are sent', async () => {
      const replaced = await request(server())
        .post(`${base}/employee/update/${employeeId}`)
        .set(world.headers)
        .send({ job_title: 'Guard', permissionsId: [permissionIds[1]] })
        .expect(200);
      expect(replaced.body).toMatchObject({
        message: 'Update data successfully',
        data: { job_title: 'Guard', salary: '4800.00' },
      });
      const granted = await world.prisma.employeePermission.findMany({
        where: { employeeId },
      });
      expect(granted.map((g) => g.permissionId)).toEqual([permissionIds[1]]);

      await request(server())
        .post(`${base}/employee/update/${employeeId}`)
        .set(world.headers)
        .send({ job_title: 'Guard' })
        .expect(200);
      expect(
        await world.prisma.employeePermission.count({ where: { employeeId } }),
      ).toBe(0);
    });

    it('rejects bad input with the first message of each field', async () => {
      const res = await request(server())
        .post(`${base}/employee/add`)
        .set(world.headers)
        .send({
          employee_type_id: world.employeeTypeId,
          shift_start: '9am',
          holidays: ['funday'],
          salary: -5,
          password: 'short',
        })
        .expect(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain(
        'The shift start does not match the format H:i.',
      );
      expect(res.body.message).toContain(
        'The password must be at least 8 characters.',
      );
      expect(res.body.message).toContain('The salary must be at least 0.');
    });

    it('checks unique names and existing permissions, types and managers', async () => {
      const taken = await request(server())
        .post(`${base}/employee/add`)
        .set(world.headers)
        .send({
          employee_name: `wh-${tag}-a`,
          employee_type_id: world.employeeTypeId,
        })
        .expect(400);
      expect(taken.body.message).toBe(
        'The employee name has already been taken.',
      );

      const unknownPermission = await request(server())
        .post(`${base}/employee/add`)
        .set(world.headers)
        .send({
          employee_type_id: world.employeeTypeId,
          permissionsId: [randomUUID()],
        })
        .expect(400);
      expect(unknownPermission.body.message).toBe(
        'The selected permissions id.0 is invalid.',
      );

      const noType = await request(server())
        .post(`${base}/employee/add`)
        .set(world.headers)
        .send({ first_name: 'x' })
        .expect(400);
      expect(noType.body.message).toBe(
        'The employee type id field is required.',
      );
    });

    it('does not show, update or delete the employee of another business user', async () => {
      const show = await request(server())
        .get(`${base}/employee/show/${employeeId}`)
        .set(world.otherHeaders)
        .expect(400);
      expect(show.body.message).toBe(
        'The attribute does not belong to the authenticated user',
      );
      await request(server())
        .post(`${base}/employee/update/${employeeId}`)
        .set(world.otherHeaders)
        .send({})
        .expect(400);
      await request(server())
        .delete(`${base}/employee/delete/${employeeId}/1`)
        .set(world.otherHeaders)
        .expect(400);
      const missing = await request(server())
        .get(`${base}/employee/show/${randomUUID()}`)
        .set(world.headers)
        .expect(400);
      expect(missing.body.message).toBe('The selected id is invalid.');
    });

    it('refuses to delete a manager unless {status} is true, then deletes with the photo', async () => {
      boss = employeeId;
      const sub = await request(server())
        .post(`${base}/employee/add`)
        .set(world.headers)
        .send({
          employee_type_id: world.employeeTypeId,
          manager_id: boss,
          employee_name: `wh-${tag}-b`,
        })
        .expect(201);

      const blocked = await request(server())
        .delete(`${base}/employee/delete/${boss}/0`)
        .set(world.headers)
        .expect(400);
      expect(blocked.body.message).toBe(
        "Relation 'subordinates' has 1 related records.",
      );

      const deleted = await request(server())
        .delete(`${base}/employee/delete/${boss}/1`)
        .set(world.headers)
        .expect(200);
      expect(deleted.body).toMatchObject({
        message: 'Data deleted successfully',
        data: true,
      });
      const left = await world.prisma.employee.findUniqueOrThrow({
        where: { id: sub.body.data.id },
      });
      expect(left.managerId).toBeNull();
    });
  });
});
