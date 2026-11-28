import request from 'supertest';
import { Admin, User, UserOrdinary } from '../../src/generated/prisma/client';
import { TokenService } from '../../src/auth/token/token.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import {
  AuthTestApp,
  createAdmin,
  createAuthTestApp,
  randomMobile,
} from './auth-test-app';

// Booting the app can be slow on a busy machine.
jest.setTimeout(30_000);

describe('Admin login and token isolation (e2e)', () => {
  let ctx: AuthTestApp;
  let prisma: PrismaService;
  let tokens: TokenService;
  let admin: Admin;
  let business: User;
  let ordinary: UserOrdinary;
  const password = 'admin-pass-1';
  const http = () => request(ctx.app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    ctx = await createAuthTestApp();
    ({ prisma } = ctx);
    tokens = ctx.app.get(TokenService);
    admin = await createAdmin(prisma, password);
    business = await prisma.user.create({
      data: { phone: randomMobile().stored },
    });
    ordinary = await prisma.userOrdinary.create({
      data: { phone: randomMobile().local },
    });
  });

  afterAll(async () => {
    await prisma.admin.delete({ where: { id: admin.id } });
    await prisma.user.delete({ where: { id: business.id } });
    await prisma.userOrdinary.delete({ where: { id: ordinary.id } });
    await ctx.app.close();
  });

  describe('admin/login', () => {
    it('logs in and returns the admin with the token fields, no password', async () => {
      const res = await http()
        .post('/api/v1/admin/login')
        .set('lang', 'en')
        .send({ email: admin.email, password })
        .expect(200);

      expect(res.body.message).toBe('operation completed successfully');
      expect(res.body.data).toMatchObject({
        id: admin.id,
        email: admin.email,
        token_type: 'bearer',
        access_token: expect.any(String),
      });
      expect(res.body.data.token).toBe(res.body.data.access_token);
      expect(res.body.data).not.toHaveProperty('password');
      expect(res.body.data).not.toHaveProperty('created_at');
    });

    it('a wrong password is 401', async () => {
      await http()
        .post('/api/v1/admin/login')
        .set('lang', 'en')
        .send({ email: admin.email, password: 'wrong-pass-1' })
        .expect(401)
        .expect({ success: false, message: 'Unauthorized User' });
    });

    it('reports validation errors with the 400 message style (V400)', async () => {
      const res = await http()
        .post('/api/v1/admin/login')
        .set('lang', 'en')
        .send({ email: 'not-an-email', password: 'short' })
        .expect(400);

      expect(res.body).toEqual({
        success: false,
        message:
          'The email must be a valid email address. \n The password must be at least 8 characters.',
      });
    });
  });

  describe('admin/login-as', () => {
    let adminToken: string;
    beforeAll(async () => {
      adminToken = (await tokens.issue('admin', admin.id)).access_token;
    });

    it('returns the business user with a token that works on business routes', async () => {
      const res = await http()
        .post('/api/v1/admin/login-as')
        .set(bearer(adminToken))
        .send({ userId: business.id })
        .expect(200);

      expect(res.body.data).toMatchObject({
        id: business.id,
        phone: business.phone,
        token_type: 'bearer',
      });
      await http()
        .get('/api/v1/business/info_token')
        .set(bearer(res.body.data.access_token))
        .expect(200);
    });

    it('needs an admin token: none or a business token is 401 "Unauthorized User"', async () => {
      await http()
        .post('/api/v1/admin/login-as')
        .set('lang', 'en')
        .send({ userId: business.id })
        .expect(401)
        .expect({ success: false, message: 'Unauthorized User' });

      const businessToken = (await tokens.issue('business', business.id))
        .access_token;
      await http()
        .post('/api/v1/admin/login-as')
        .set(bearer(businessToken))
        .send({ userId: business.id })
        .expect(401);
    });

    it('validates userId in the Laravel 422 style', async () => {
      const missing = await http()
        .post('/api/v1/admin/login-as')
        .set('lang', 'en')
        .set(bearer(adminToken))
        .send({})
        .expect(422);
      expect(missing.body).toEqual({
        success: false,
        message: 'The user id field is required.',
        errors: { userId: ['The user id field is required.'] },
      });

      const unknown = await http()
        .post('/api/v1/admin/login-as')
        .set('lang', 'en')
        .set(bearer(adminToken))
        .send({ userId: '9d2e313c-0000-4000-8000-000000000000' })
        .expect(422);
      expect(unknown.body.errors).toEqual({
        userId: ['The selected user id is invalid.'],
      });
    });
  });

  describe('token isolation between actors', () => {
    it.each([
      ['business', '/api/v1/admin/Business/all'],
      ['ordinary', '/api/v1/admin/Business/all'],
      ['business', '/api/v1/ordinaries/info_token'],
      ['admin', '/api/v1/business/info_token'],
      ['admin', '/api/v1/ordinaries/showProfileUserOrdinary'],
      ['ordinary', '/api/v1/business/info_token'],
    ] as const)('a %s token on %s is 401', async (actor, path) => {
      const id = {
        business: business.id,
        ordinary: ordinary.id,
        admin: admin.id,
      }[actor];
      const { access_token } = await tokens.issue(actor, id);

      const res = await http().get(path).set(bearer(access_token)).expect(401);
      expect(res.body).toEqual({ success: false, message: 'Unauthenticated.' });
    });

    it('a token signed with another actor secret but the right claims is rejected', async () => {
      // Same account id, but issued for the ordinary actor: the business route refuses it.
      const { access_token } = await tokens.issue('ordinary', business.id);

      await http()
        .get('/api/v1/business/info_token')
        .set(bearer(access_token))
        .expect(401);
    });

    it('each actor token opens its own routes', async () => {
      const [b, o, a] = await Promise.all([
        tokens.issue('business', business.id),
        tokens.issue('ordinary', ordinary.id),
        tokens.issue('admin', admin.id),
      ]);

      await http()
        .get('/api/v1/business/info_token')
        .set(bearer(b.access_token))
        .expect(200);
      await http()
        .get('/api/v1/ordinaries/info_token')
        .set(bearer(o.access_token))
        .expect(200);
      await http()
        .get('/api/v1/admin/Business/all')
        .set(bearer(a.access_token))
        .expect(200);
    });

    it('an expired token is 401', async () => {
      const { JwtService } = await import('@nestjs/jwt');
      const jwt = ctx.app.get(JwtService);
      const expired = await jwt.signAsync(
        {},
        {
          secret: process.env.JWT_SECRET_BUSINESS,
          subject: business.id,
          audience: 'business',
          jwtid: 'expired-token',
          expiresIn: -10,
        },
      );

      await http()
        .get('/api/v1/business/info_token')
        .set(bearer(expired))
        .expect(401);
    });
  });
});
