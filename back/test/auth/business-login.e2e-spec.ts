import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { removeBusiness } from '../accounting/accounting-fixture';
import {
  AuthTestApp,
  createAuthTestApp,
  Outbox,
  randomMobile,
} from './auth-test-app';

// Booting the app can be slow on a busy machine.
jest.setTimeout(30_000);

describe('Business phone login (e2e)', () => {
  let ctx: AuthTestApp;
  let prisma: PrismaService;
  let outbox: Outbox;
  const phones: string[] = [];
  const http = () => request(ctx.app.getHttpServer());
  const newMobile = () => {
    const mobile = randomMobile();
    phones.push(mobile.stored);
    return mobile;
  };

  beforeAll(async () => {
    ctx = await createAuthTestApp();
    ({ prisma, outbox } = ctx);
  });

  afterAll(async () => {
    await prisma.verificationCode.deleteMany({
      where: { phone: { in: phones } },
    });
    // First login seeds the chart of accounts (accounting listens to the user creation).
    const users = await prisma.user.findMany({
      where: { phone: { in: phones } },
      select: { id: true },
    });
    for (const { id } of users) {
      await removeBusiness(prisma, id);
    }
    await ctx.app.close();
  });

  it('creates the user on first login, normalises the phone and sends a code', async () => {
    const { local, stored } = newMobile();

    const res = await http()
      .post('/api/v1/business/login')
      .set('lang', 'en')
      .send({ phone: local, type_message: 'sms' })
      .expect(200);

    expect(res.body).toEqual({
      success: true,
      message: 'Verification code sent successfully',
      data: stored,
    });
    expect(await prisma.user.count({ where: { phone: stored } })).toBe(1);
    expect(outbox.codeFor(stored)).toMatch(/^\d{4}$/);
  });

  it('stores only a hash of the code', async () => {
    const { local, stored } = newMobile();
    await http()
      .post('/api/v1/business/login')
      .send({ phone: local, type_message: 'sms' })
      .expect(200);

    const row = await prisma.verificationCode.findUniqueOrThrow({
      where: { phone: stored },
    });

    expect(row.code).not.toBe(outbox.codeFor(stored));
    expect(row.code).toMatch(/^\$2[aby]\$/);
    expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('rejects a phone that cannot be normalised with 400', async () => {
    const res = await http()
      .post('/api/v1/business/login')
      .set('lang', 'en')
      .send({ phone: '0412345678', type_message: 'sms' })
      .expect(400);

    expect(res.body).toEqual({
      success: false,
      message: 'incorrect your number phone',
    });
  });

  it('reports validation errors as 422 { errors } (V422E)', async () => {
    const res = await http()
      .post('/api/v1/business/login')
      .set('lang', 'en')
      .send({ phone: '12', type_message: 'email' })
      .expect(422);

    expect(res.body).toEqual({
      errors: {
        phone: ['The phone must be between 10 and 11 characters.'],
        type_message: ['The type message format is invalid.'],
      },
    });
  });

  it('checkCode: a wrong code is 401, the right one logs in with 202', async () => {
    const { local, stored } = newMobile();
    await http()
      .post('/api/v1/business/login')
      .send({ phone: local, type_message: 'sms' })
      .expect(200);
    const code = outbox.codeFor(stored);
    const wrong = code === '1111' ? '2222' : '1111';

    const rejected = await http()
      .post('/api/v1/business/checkCode')
      .set('lang', 'en')
      .send({ phone: local, code: wrong })
      .expect(401);
    expect(rejected.body).toEqual({
      success: false,
      message: 'Please request the code again',
    });

    const res = await http()
      .post('/api/v1/business/checkCode')
      .set('lang', 'en')
      .send({ phone: local, code })
      .expect(202);

    expect(res.body.message).toBe('Logged in successfully');
    expect(res.body.data).toMatchObject({
      phone: stored,
      token_type: 'bearer',
      expires_in: expect.any(Number),
      access_token: expect.any(String),
    });
    expect(res.body.data).not.toHaveProperty('updated_at');
    // The code is single use.
    await http()
      .post('/api/v1/business/checkCode')
      .send({ phone: local, code })
      .expect(401);
  });

  it('checkCode also takes the phone that login answered (9665...)', async () => {
    const { local, stored } = newMobile();
    const login = await http()
      .post('/api/v1/business/login')
      .send({ phone: local, type_message: 'sms' })
      .expect(200);
    expect(login.body.data).toBe(stored);

    const res = await http()
      .post('/api/v1/business/checkCode')
      .set('lang', 'en')
      .send({ phone: stored, code: outbox.codeFor(stored) })
      .expect(202);
    expect(res.body.data).toMatchObject({
      phone: stored,
      access_token: expect.any(String),
    });
    expect(await prisma.user.count({ where: { phone: stored } })).toBe(1);
  });

  it('checkCode: a validation error is 422 { errors }', async () => {
    const res = await http()
      .post('/api/v1/business/checkCode')
      .set('lang', 'en')
      .send({ phone: '0512345678', code: '12' })
      .expect(422);

    expect(res.body).toEqual({
      errors: { code: ['The code must be 4 characters.'] },
    });
  });

  it('a new code replaces the old one', async () => {
    const { local, stored } = newMobile();
    await http()
      .post('/api/v1/business/login')
      .send({ phone: local, type_message: 'sms' });
    const first = outbox.codeFor(stored);
    const before = await prisma.verificationCode.findUniqueOrThrow({
      where: { phone: stored },
    });

    // The resend wait (60 s) is over.
    await prisma.verificationCode.update({
      where: { phone: stored },
      data: { expiresAt: new Date(before.expiresAt.getTime() - 61_000) },
    });

    await http()
      .post('/api/v1/business/login')
      .send({ phone: local, type_message: 'sms' })
      .expect(200);
    const after = await prisma.verificationCode.findUniqueOrThrow({
      where: { phone: stored },
    });

    expect(
      await prisma.verificationCode.count({ where: { phone: stored } }),
    ).toBe(1);
    expect(after.id).toBe(before.id);
    expect(after.code).not.toBe(before.code);
    expect(first).toMatch(/^\d{4}$/);
  });

  it('refuses a new code within a minute of the last one (429); a used code does not count', async () => {
    const { local, stored } = newMobile();
    await http()
      .post('/api/v1/business/login')
      .send({ phone: local, type_message: 'sms' })
      .expect(200);

    const res = await http()
      .post('/api/v1/business/login')
      .set('lang', 'en')
      .send({ phone: local, type_message: 'sms' })
      .expect(429);
    expect(res.body).toEqual({
      success: false,
      message: 'Please wait a minute before asking for a new code.',
    });

    await http()
      .post('/api/v1/business/checkCode')
      .send({ phone: local, code: outbox.codeFor(stored) })
      .expect(202);
    await http()
      .post('/api/v1/business/login')
      .send({ phone: local, type_message: 'sms' })
      .expect(200);
  });

  it('locks the code after too many wrong attempts, even for the right code', async () => {
    const { local, stored } = newMobile();
    await http()
      .post('/api/v1/business/login')
      .send({ phone: local, type_message: 'sms' });
    const code = outbox.codeFor(stored);
    const wrong = code === '1111' ? '2222' : '1111';

    for (let i = 0; i < 5; i++) {
      await http()
        .post('/api/v1/business/checkCode')
        .send({ phone: local, code: wrong })
        .expect(401);
    }
    await http()
      .post('/api/v1/business/checkCode')
      .send({ phone: local, code })
      .expect(401);

    const row = await prisma.verificationCode.findUniqueOrThrow({
      where: { phone: stored },
    });
    expect(row.attempts).toBe(5);
  });

  it('rejects an expired code', async () => {
    const { local, stored } = newMobile();
    await http()
      .post('/api/v1/business/login')
      .send({ phone: local, type_message: 'sms' });
    const code = outbox.codeFor(stored);
    await prisma.verificationCode.update({
      where: { phone: stored },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await http()
      .post('/api/v1/business/checkCode')
      .send({ phone: local, code })
      .expect(401);
  });

  it('a deactivated account gets 403 on login and its token stops working', async () => {
    const { local, stored } = newMobile();
    await http()
      .post('/api/v1/business/login')
      .send({ phone: local, type_message: 'sms' });
    const login = await http()
      .post('/api/v1/business/checkCode')
      .send({ phone: local, code: outbox.codeFor(stored) })
      .expect(202);
    const token = login.body.data.access_token as string;
    await http()
      .get('/api/v1/business/info_token')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    await prisma.user.update({
      where: { phone: stored },
      data: { deletedAt: new Date() },
    });

    const res = await http()
      .post('/api/v1/business/login')
      .set('lang', 'en')
      .send({ phone: local, type_message: 'sms' })
      .expect(403);
    expect(res.body).toEqual({
      success: false,
      message: 'Your account has been disabled. Please contact support.',
    });
    await http()
      .get('/api/v1/business/info_token')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('info_token and logout: logout revokes the token', async () => {
    const { local, stored } = newMobile();
    await http()
      .post('/api/v1/business/login')
      .send({ phone: local, type_message: 'sms' });
    const login = await http()
      .post('/api/v1/business/checkCode')
      .send({ phone: local, code: outbox.codeFor(stored) });
    const auth = {
      Authorization: `Bearer ${login.body.data.access_token as string}`,
    };

    const info = await http()
      .get('/api/v1/business/info_token')
      .set(auth)
      .expect(200);
    expect(info.body.data).toEqual({
      create_token: expect.stringMatching(
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/,
      ),
      phone: stored,
    });

    const out = await http()
      .get('/api/v1/business/logout')
      .set(auth)
      .expect(200);
    expect(out.body).toEqual({ success: true, message: 'logout', data: null });
    expect(await prisma.revokedToken.count()).toBeGreaterThan(0);

    const after = await http()
      .get('/api/v1/business/info_token')
      .set('lang', 'ar')
      .set(auth)
      .expect(401);
    expect(after.body).toEqual({ success: false, message: 'Unauthenticated.' });
  });

  it('answers 401 for a missing or malformed token', async () => {
    await http().get('/api/v1/business/info_token').expect(401);
    await http()
      .get('/api/v1/business/info_token')
      .set('Authorization', 'Bearer not-a-token')
      .expect(401)
      .expect({ success: false, message: 'Unauthenticated.' });
  });
});
