import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { removeBusiness } from '../accounting/accounting-fixture';
import {
  AuthTestApp,
  createAuthTestApp,
  Outbox,
  randomMobile,
  uniqueEmail,
} from './auth-test-app';

// Booting the app can be slow on a busy machine.
jest.setTimeout(30_000);

describe('Business (service provider) sign-up (e2e)', () => {
  let ctx: AuthTestApp;
  let prisma: PrismaService;
  let outbox: Outbox;
  let cityId = '';
  const phones: string[] = [];
  const http = () => request(ctx.app.getHttpServer());
  const newMobile = () => {
    const mobile = randomMobile();
    phones.push(mobile.stored);
    return mobile;
  };
  /** `business/login` sends the code (and creates the bare account, as before). */
  const sendCode = async (local: string) => {
    await http()
      .post('/api/v1/business/login')
      .send({ phone: local, type_message: 'sms' })
      .expect(200);
  };
  const profile = (over: Record<string, unknown> = {}) => ({
    username: 'Mostafa Hasan',
    company_name: 'Al Noor Stays',
    email: uniqueEmail(),
    city_id: cityId,
    commercial_registration_no: `CR${Date.now()}${Math.floor(Math.random() * 1e6)}`,
    ...over,
  });
  const register = (body: Record<string, unknown>) =>
    http().post('/api/v1/business/register').set('lang', 'en').send(body);

  beforeAll(async () => {
    ctx = await createAuthTestApp();
    ({ prisma, outbox } = ctx);
    cityId = (
      await prisma.city.create({
        data: { name: 'الرياض', nameEn: 'Riyadh' },
      })
    ).id;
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
    await prisma.city.delete({ where: { id: cityId } });
    await ctx.app.close();
  });

  it('checks the code, saves every field and logs in (201, same answer as checkCode)', async () => {
    const { local, stored } = newMobile();
    await sendCode(local);
    const fields = profile();

    const res = await register({
      phone: local,
      code: outbox.codeFor(stored),
      ...fields,
    }).expect(201);

    expect(res.body).toMatchObject({
      success: true,
      message: 'Account created successfully',
      data: {
        phone: stored,
        username: 'Mostafa Hasan',
        company_name: 'Al Noor Stays',
        email: fields.email,
        city_id: cityId,
        commercial_registration_no: fields.commercial_registration_no,
        type_account: 'business',
        token_type: 'bearer',
        access_token: expect.any(String),
        expires_in: expect.any(Number),
      },
    });
    expect(res.body.data).not.toHaveProperty('updated_at');

    const row = await prisma.user.findUniqueOrThrow({
      where: { phone: stored },
    });
    expect(row).toMatchObject({
      username: 'Mostafa Hasan',
      companyName: 'Al Noor Stays',
      email: fields.email,
      cityId,
      commercialRegistrationNo: fields.commercial_registration_no,
      deletedAt: null,
    });
    // The code is used up, like a login.
    expect(
      await prisma.verificationCode.count({ where: { phone: stored } }),
    ).toBe(0);

    // The account works at once.
    const me = await http()
      .get('/api/v1/business/profile')
      .set('Authorization', `Bearer ${res.body.data.access_token}`)
      .expect(200);
    expect(me.body.data.user).toMatchObject({
      id: row.id,
      company_name: 'Al Noor Stays',
      city_id: cityId,
    });
  });

  it('the commercial registration number is optional', async () => {
    const { local, stored } = newMobile();
    await sendCode(local);

    await register({
      phone: local,
      code: outbox.codeFor(stored),
      ...profile({ commercial_registration_no: '' }),
    }).expect(201);

    const row = await prisma.user.findUniqueOrThrow({
      where: { phone: stored },
    });
    expect(row.commercialRegistrationNo).toBeNull();
    expect(row.companyName).toBe('Al Noor Stays');
  });

  it('a wrong code is 401 and saves nothing', async () => {
    const { local, stored } = newMobile();
    await sendCode(local);
    const wrong = outbox.codeFor(stored) === '1111' ? '2222' : '1111';

    const res = await register({
      phone: local,
      code: wrong,
      ...profile(),
    }).expect(401);

    expect(res.body).toEqual({
      success: false,
      message: 'Please request the code again',
    });
    const row = await prisma.user.findUniqueOrThrow({
      where: { phone: stored },
    });
    expect(row.username).toBeNull();
    expect(row.cityId).toBeNull();
  });

  it('reports missing and invalid fields as 422 { errors } per field', async () => {
    const res = await register({
      phone: '0512345678',
      code: '0000',
      email: 'not-an-email',
      city_id: 'riyadh',
    }).expect(422);

    expect(res.body.success).toBe(false);
    expect(Object.keys(res.body.errors).sort()).toEqual([
      'city_id',
      'company_name',
      'email',
      'username',
    ]);
    expect(res.body.errors.email).toContain(
      'The email must be a valid email address.',
    );
    expect(res.body.errors.username).toContain(
      'The username field is required.',
    );
  });

  it('never overwrites an account that already has a profile (409)', async () => {
    const { local, stored } = newMobile();
    await sendCode(local);
    const first = profile();
    await register({
      phone: local,
      code: outbox.codeFor(stored),
      ...first,
    }).expect(201);
    const before = await prisma.user.findUniqueOrThrow({
      where: { phone: stored },
    });

    await sendCode(local);
    const code = outbox.codeFor(stored);
    const res = await register({
      phone: local,
      code,
      ...profile({ username: 'Someone Else', company_name: 'Other Co' }),
    }).expect(409);

    expect(res.body).toEqual({
      success: false,
      message: 'This number already has an account. Please log in.',
    });
    const after = await prisma.user.findUniqueOrThrow({
      where: { phone: stored },
    });
    expect(after).toEqual(before);
    // The refusal keeps the code: the owner can still log in with it.
    await http()
      .post('/api/v1/business/checkCode')
      .send({ phone: local, code })
      .expect(202);
  });

  it('an account made by an earlier login (phone only) gets the profile', async () => {
    const { local, stored } = newMobile();
    await sendCode(local);
    await http()
      .post('/api/v1/business/checkCode')
      .send({ phone: local, code: outbox.codeFor(stored) })
      .expect(202);
    const existing = await prisma.user.findUniqueOrThrow({
      where: { phone: stored },
    });

    await sendCode(local);
    const res = await register({
      phone: local,
      code: outbox.codeFor(stored),
      ...profile(),
    }).expect(201);

    expect(res.body.data.id).toBe(existing.id);
    expect(await prisma.user.count({ where: { phone: stored } })).toBe(1);
  });

  it('a taken email or registration number and an unknown city are 422; the code stays usable', async () => {
    const owner = newMobile();
    await sendCode(owner.local);
    const taken = profile();
    await register({
      phone: owner.local,
      code: outbox.codeFor(owner.stored),
      ...taken,
    }).expect(201);

    const { local, stored } = newMobile();
    await sendCode(local);
    const code = outbox.codeFor(stored);
    const res = await register({
      phone: local,
      code,
      ...profile({
        email: taken.email,
        commercial_registration_no: taken.commercial_registration_no,
        city_id: '9d2e313c-0000-4000-8000-000000000000',
      }),
    }).expect(422);

    expect(res.body.errors).toEqual({
      email: ['The email has already been taken.'],
      commercial_registration_no: [
        'The commercial registration no has already been taken.',
      ],
      city_id: ['The selected city id is invalid.'],
    });
    const row = await prisma.user.findUniqueOrThrow({
      where: { phone: stored },
    });
    expect(row.email).toBeNull();

    // Fixed fields with the same code.
    await register({ phone: local, code, ...profile() }).expect(201);
  });

  it('a deactivated account is 403 and stays as it is', async () => {
    const { local, stored } = newMobile();
    await sendCode(local);
    await prisma.user.update({
      where: { phone: stored },
      data: { deletedAt: new Date() },
    });

    await register({
      phone: local,
      code: outbox.codeFor(stored),
      ...profile(),
    }).expect(403);

    const row = await prisma.user.findUniqueOrThrow({
      where: { phone: stored },
    });
    expect(row.username).toBeNull();
  });
});
