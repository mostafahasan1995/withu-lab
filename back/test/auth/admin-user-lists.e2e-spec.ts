import request from 'supertest';
import { TokenService } from '../../src/auth/token/token.service';
import { Admin } from '../../src/generated/prisma/client';
import { PrismaService } from '../../src/prisma/prisma.service';
import {
  AuthTestApp,
  createAdmin,
  createAuthTestApp,
  randomMobile,
} from './auth-test-app';

jest.setTimeout(30_000);

describe('Admin user lists: filters (e2e)', () => {
  let ctx: AuthTestApp;
  let prisma: PrismaService;
  let admin: Admin;
  let auth: { Authorization: string };
  const marker = `flt${Date.now()}`;
  const ids: { business: string[]; ordinary: string[] } = {
    business: [],
    ordinary: [],
  };
  const list = (path: string, query: Record<string, string>) =>
    request(ctx.app.getHttpServer())
      .get(`/api/v1/admin/${path}`)
      .set(auth)
      .query({ search: marker, per_page: '50', ...query })
      .expect(200)
      .then((res) =>
        (res.body.data.data as { username: string }[])
          .map((row) => row.username)
          .sort(),
      );

  beforeAll(async () => {
    ctx = await createAuthTestApp();
    prisma = ctx.prisma;
    admin = await createAdmin(prisma, 'admin-pass-1');
    const tokens = ctx.app.get(TokenService);
    auth = {
      Authorization: `Bearer ${(await tokens.issue('admin', admin.id)).access_token}`,
    };
    const business = [
      { name: 'b-business', typeAccount: 'business', statusAccount: 'active' },
      { name: 'b-company', typeAccount: 'company', statusAccount: 'inactive' },
    ] as const;
    for (const { name, ...rest } of business) {
      const user = await prisma.user.create({
        data: {
          phone: randomMobile().local,
          username: `${marker}-${name}`,
          ...rest,
        },
      });
      ids.business.push(user.id);
    }
    const ordinary = [
      { name: 'o-person', type: 'individual', status: 'active' },
      { name: 'o-firm', type: 'company', status: 'inactive' },
    ] as const;
    for (const { name, ...rest } of ordinary) {
      const user = await prisma.userOrdinary.create({
        data: {
          phone: randomMobile().local,
          username: `${marker}-${name}`,
          ...rest,
        },
      });
      ids.ordinary.push(user.id);
    }
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: ids.business } } });
    await prisma.userOrdinary.deleteMany({
      where: { id: { in: ids.ordinary } },
    });
    await prisma.admin.delete({ where: { id: admin.id } });
    await ctx.app.close();
  });

  it('filters lessors by account type and status', async () => {
    expect(await list('Business/all', {})).toHaveLength(2);
    expect(await list('Business/all', { type: 'company' })).toEqual([
      `${marker}-b-company`,
    ]);
    expect(await list('Business/all', { status: 'active' })).toEqual([
      `${marker}-b-business`,
    ]);
    expect(await list('Business/all', { type: 'nope' })).toEqual([]);
  });

  it('filters tenants by customer type, status and creation date', async () => {
    expect(await list('Ordinaries/all', { type: 'company' })).toEqual([
      `${marker}-o-firm`,
    ]);
    expect(await list('Ordinaries/all', { status: 'active' })).toEqual([
      `${marker}-o-person`,
    ]);
    expect(await list('Ordinaries/all', { from_date: '2999-01-01' })).toEqual(
      [],
    );
    expect(
      await list('Ordinaries/all', { to_date: '2999-01-01' }),
    ).toHaveLength(2);
    expect(await list('Ordinaries/all', { from_date: 'soon' })).toEqual([]);
  });
});
