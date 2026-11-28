import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import {
  AuthTestApp,
  createAuthTestApp,
  Outbox,
  randomMobile,
  uniqueEmail,
} from './auth-test-app';

// Booting the app can be slow on a busy machine.
jest.setTimeout(30_000);

describe('Ordinary login (e2e)', () => {
  let ctx: AuthTestApp;
  let prisma: PrismaService;
  let outbox: Outbox;
  const phones: string[] = [];
  const emails: string[] = [];
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createAuthTestApp();
    ({ prisma, outbox } = ctx);
  });

  afterAll(async () => {
    await prisma.verificationCode.deleteMany({
      where: { phone: { in: phones } },
    });
    await prisma.userOrdinary.deleteMany({
      where: { OR: [{ phone: { in: phones } }, { email: { in: emails } }] },
    });
    await ctx.app.close();
  });

  describe('phone', () => {
    it('keeps the phone as sent (no normalisation), strips a leading +', async () => {
      const { local } = randomMobile();
      phones.push(local);

      const res = await http()
        .post('/api/v1/ordinaries/login')
        .set('lang', 'en')
        .send({ phone: `+${local}`, type_message: 'whatsapp' })
        .expect(200);

      expect(res.body).toEqual({
        success: true,
        message: 'Verification code sent successfully',
        data: { phone: local },
      });
      expect(outbox.sms.at(-1)).toMatchObject({
        to: local,
        channel: 'whatsapp',
      });
    });

    it('checkCode logs in with 202; a wrong code is 401', async () => {
      const { local } = randomMobile();
      phones.push(local);
      await http()
        .post('/api/v1/ordinaries/login')
        .send({ phone: local, type_message: 'sms' })
        .expect(200);
      const code = outbox.codeFor(local);

      await http()
        .post('/api/v1/ordinaries/checkCode')
        .set('lang', 'en')
        .send({ phone: local, code: code === '1111' ? '2222' : '1111' })
        .expect(401)
        .expect({ success: false, message: 'Please request the code again' });

      const res = await http()
        .post('/api/v1/ordinaries/checkCode')
        .set('lang', 'en')
        .send({ phone: local, code })
        .expect(202);

      expect(res.body.message).toBe('Logged in successfully');
      expect(res.body.data).toMatchObject({
        phone: local,
        access_token: expect.any(String),
        token_type: 'bearer',
      });
      expect(res.body.data).not.toHaveProperty('password');
      expect(res.body.data).not.toHaveProperty('code');
    });

    it('a deactivated ordinary gets 403', async () => {
      const { local } = randomMobile();
      phones.push(local);
      await prisma.userOrdinary.create({
        data: { phone: local, deletedAt: new Date() },
      });

      await http()
        .post('/api/v1/ordinaries/login')
        .set('lang', 'en')
        .send({ phone: local, type_message: 'sms' })
        .expect(403)
        .expect({
          success: false,
          message: 'Your account has been disabled. Please contact support.',
        });
    });

    it('reports validation errors as 422 { errors }', async () => {
      const res = await http()
        .post('/api/v1/ordinaries/login')
        .set('lang', 'en')
        .send({})
        .expect(422);

      expect(res.body).toEqual({
        errors: {
          phone: ['The phone field is required.'],
          type_message: ['The type message field is required.'],
        },
      });
    });
  });

  describe('email', () => {
    const email = uniqueEmail();
    emails.push(email);
    let code: string;

    it('loginWithEmail creates an inactive account and mails a code (202)', async () => {
      const res = await http()
        .post('/api/v1/ordinaries/loginWithEmail')
        .set('lang', 'en')
        .send({ email })
        .expect(202);

      expect(res.body.message).toBe('send code ok');
      expect(res.body.data).toMatchObject({ email, status: 'inactive' });
      expect(res.body.data).not.toHaveProperty('code');
      code = outbox.codeFor(email);
      const row = await prisma.userOrdinary.findUniqueOrThrow({
        where: { email },
      });
      expect(row.code).not.toBe(code);
    });

    it('validates the email with the 400 message style', async () => {
      const res = await http()
        .post('/api/v1/ordinaries/loginWithEmail')
        .set('lang', 'en')
        .send({ email: 'nope' })
        .expect(400);

      expect(res.body).toEqual({
        success: false,
        message: 'The email must be a valid email address.',
      });
    });

    it('saveLoginPassword is refused before the code is checked', async () => {
      await http()
        .post('/api/v1/ordinaries/saveLoginPassword')
        .send({ email, password: 'secret12' })
        .expect(400);
    });

    it('checkCodeEmail rejects an unknown code and accepts the right one', async () => {
      const wrong = code === '1111' ? '2222' : '1111';
      await http()
        .post('/api/v1/ordinaries/checkCodeEmail')
        .set('lang', 'en')
        .send({ code: wrong })
        .expect(400)
        .expect({ success: false, message: 'the code is not correct' });

      const res = await http()
        .post('/api/v1/ordinaries/checkCodeEmail')
        .set('lang', 'en')
        .send({ code })
        .expect(200);
      expect(res.body).toEqual({
        success: true,
        message: 'correct code',
        data: { code },
      });
    });

    it('saveLoginPassword sets the password, activates the account and returns a token', async () => {
      const res = await http()
        .post('/api/v1/ordinaries/saveLoginPassword')
        .send({ email, password: 'secret12' })
        .expect(200);

      expect(res.body.data).toMatchObject({
        email,
        status: 'active',
        access_token: expect.any(String),
      });
      expect(res.body.data).not.toHaveProperty('password');
      const row = await prisma.userOrdinary.findUniqueOrThrow({
        where: { email },
      });
      expect(row.password).toMatch(/^\$2[aby]\$/);
      expect(row.code).toBeNull();
    });

    it('loginWithEmail on an active email is 409', async () => {
      await http()
        .post('/api/v1/ordinaries/loginWithEmail')
        .set('lang', 'en')
        .send({ email })
        .expect(409)
        .expect({ success: false, message: 'the email is found before' });
    });

    it('loginOldEmail checks the password', async () => {
      await http()
        .post('/api/v1/ordinaries/loginOldEmail')
        .set('lang', 'en')
        .send({ email, password: 'wrong-pass' })
        .expect(401)
        .expect({ success: false, message: 'incorrect password' });

      const res = await http()
        .post('/api/v1/ordinaries/loginOldEmail')
        .send({ email, password: 'secret12' })
        .expect(202);
      expect(res.body.data).toMatchObject({ email, token_type: 'bearer' });
    });

    it('loginOldEmail for an unknown email fails validation (400)', async () => {
      const res = await http()
        .post('/api/v1/ordinaries/loginOldEmail')
        .set('lang', 'en')
        .send({ email: uniqueEmail(), password: 'secret12' })
        .expect(400);

      expect(res.body.message).toBe('The selected email is invalid.');
    });

    it('an expired email code is refused', async () => {
      const other = uniqueEmail();
      emails.push(other);
      await http()
        .post('/api/v1/ordinaries/loginWithEmail')
        .send({ email: other });
      const otherCode = outbox.codeFor(other);
      await prisma.userOrdinary.update({
        where: { email: other },
        data: { codeExpiresAt: new Date(Date.now() - 1000) },
      });

      const res = await http()
        .post('/api/v1/ordinaries/checkCodeEmail')
        .set('lang', 'en')
        .send({ code: otherCode, email: other })
        .expect(400);
      expect(res.body.message).toBe('Verification code has expired');
    });

    it('limits wrong attempts per account when the email is sent', async () => {
      const other = uniqueEmail();
      emails.push(other);
      await http()
        .post('/api/v1/ordinaries/loginWithEmail')
        .send({ email: other });
      const otherCode = outbox.codeFor(other);
      const wrong = otherCode === '1111' ? '2222' : '1111';

      for (let i = 0; i < 5; i++) {
        await http()
          .post('/api/v1/ordinaries/checkCodeEmail')
          .send({ code: wrong, email: other })
          .expect(400);
      }
      await http()
        .post('/api/v1/ordinaries/checkCodeEmail')
        .send({ code: otherCode, email: other })
        .expect(400);
    });
  });
});
