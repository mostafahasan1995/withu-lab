import { Controller, Get } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { BusinessOrEmployeeAuth } from '../../src/auth/guards/auth.decorators';
import { RequirePermission } from '../../src/auth/permissions/require-permission.decorator';
import { TokenService } from '../../src/auth/token/token.service';
import { Employee, User } from '../../src/generated/prisma/client';
import { PrismaService } from '../../src/prisma/prisma.service';
import { AuthTestApp, createAuthTestApp, randomMobile } from './auth-test-app';

// Booting the app can be slow on a busy machine.
jest.setTimeout(30_000);

const PERMISSION = `show_probe_${randomUUID().slice(0, 8)}`;

// Test-only routes that show how other modules protect theirs.
@Controller('permission-probe')
@BusinessOrEmployeeAuth()
class ClassProbeController {
  @Get('class-level')
  @RequirePermission(PERMISSION)
  classLevel() {
    return { ok: true };
  }
}

@Controller('permission-probe')
class MethodProbeController {
  @Get('method-level')
  @RequirePermission(PERMISSION)
  @BusinessOrEmployeeAuth()
  methodLevel() {
    return { ok: true };
  }
}

describe('Employee login and permissions (e2e)', () => {
  let ctx: AuthTestApp;
  let prisma: PrismaService;
  let tokens: TokenService;
  let owner: User;
  let allowed: Employee;
  let denied: Employee;
  let permissionId: string;
  let mainId: string;
  let typeId: string;
  const password = 'employee-pass-1';
  const http = () => request(ctx.app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  const createEmployee = async (name: string) =>
    prisma.employee.create({
      data: {
        userId: owner.id,
        employeeTypeId: typeId,
        employeeName: name,
        password: await hash(password, 4),
      },
    });

  beforeAll(async () => {
    ctx = await createAuthTestApp([
      ClassProbeController,
      MethodProbeController,
    ]);
    ({ prisma } = ctx);
    tokens = ctx.app.get(TokenService);
    owner = await prisma.user.create({
      data: { phone: randomMobile().stored },
    });
    typeId = (await prisma.employeeType.create({ data: { name: 'Clerk' } })).id;
    const main = await prisma.mainDepartment.create({
      data: {
        nameMainDepartment: 'Probe',
        subDepartments: {
          create: {
            nameSubDepartment: 'Probe',
            permissions: {
              create: { name: PERMISSION, guardName: 'api_employees' },
            },
          },
        },
      },
      include: { subDepartments: { include: { permissions: true } } },
    });
    mainId = main.id;
    permissionId = main.subDepartments[0].permissions[0].id;
    allowed = await createEmployee(`allowed-${randomUUID()}`);
    denied = await createEmployee(`denied-${randomUUID()}`);
    await prisma.employeePermission.create({
      data: { employeeId: allowed.id, permissionId },
    });
  });

  afterAll(async () => {
    await prisma.employee.deleteMany({ where: { userId: owner.id } });
    await prisma.user.delete({ where: { id: owner.id } });
    await prisma.employeeType.delete({ where: { id: typeId } });
    await prisma.mainDepartment.delete({ where: { id: mainId } });
    await ctx.app.close();
  });

  describe('POST employees/login (new route)', () => {
    it('logs an employee in by name and password, without the password hash', async () => {
      const res = await http()
        .post('/api/v1/employees/login')
        .set('lang', 'en')
        .send({ employee_name: allowed.employeeName, password })
        .expect(200);

      expect(res.body.message).toBe('operation completed successfully');
      expect(res.body.data).toMatchObject({
        id: allowed.id,
        user_id: owner.id,
        token_type: 'bearer',
        access_token: expect.any(String),
      });
      expect(res.body.data).not.toHaveProperty('password');
    });

    it('a wrong password or unknown name is 401', async () => {
      await http()
        .post('/api/v1/employees/login')
        .set('lang', 'en')
        .send({ employee_name: allowed.employeeName, password: 'wrong-pass' })
        .expect(401)
        .expect({ success: false, message: 'Unauthorized User' });
      await http()
        .post('/api/v1/employees/login')
        .send({ employee_name: 'nobody', password })
        .expect(401);
    });

    it('reports validation errors with the 400 message style', async () => {
      const res = await http()
        .post('/api/v1/employees/login')
        .set('lang', 'en')
        .send({})
        .expect(400);

      expect(res.body.message).toBe(
        'The employee name field is required. \n The password field is required.',
      );
    });
  });

  describe.each(['class-level', 'method-level'])(
    'RequirePermission (%s)',
    (route) => {
      const url = `/api/v1/permission-probe/${route}`;

      it('an employee with the permission gets 200', async () => {
        const { access_token } = await tokens.issue('employee', allowed.id);

        await http()
          .get(url)
          .set(bearer(access_token))
          .expect(200)
          .expect({
            success: true,
            message: '',
            data: { ok: true },
          });
      });

      it('an employee without the permission gets 403', async () => {
        const { access_token } = await tokens.issue('employee', denied.id);

        await http()
          .get(url)
          .set('lang', 'en')
          .set(bearer(access_token))
          .expect(403)
          .expect({ success: false, message: 'This action is unauthorized.' });
      });

      it('the business owner passes without any permission', async () => {
        const { access_token } = await tokens.issue('business', owner.id);

        await http().get(url).set(bearer(access_token)).expect(200);
      });

      it('other actors and missing tokens are 401', async () => {
        const ordinary = await prisma.userOrdinary.create({
          data: { phone: randomMobile().local },
        });
        const { access_token } = await tokens.issue('ordinary', ordinary.id);
        await http().get(url).set(bearer(access_token)).expect(401);
        await prisma.userOrdinary.delete({ where: { id: ordinary.id } });

        await http().get(url).expect(401);
      });
    },
  );

  it('an employee token does not open business-only routes', async () => {
    const { access_token } = await tokens.issue('employee', allowed.id);

    await http()
      .get('/api/v1/business/info_token')
      .set(bearer(access_token))
      .expect(401);
  });
});
