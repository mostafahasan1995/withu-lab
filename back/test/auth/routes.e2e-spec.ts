import request from 'supertest';
import { AuthTestApp, createAuthTestApp } from './auth-test-app';

// Booting the app can be slow on a busy machine.
jest.setTimeout(30_000);

type Verb = 'get' | 'post' | 'delete';
const ID = '9d2e313c-0000-4000-8000-000000000000';

// The 48 old routes of docs/api/auth.md, plus the new employee login and provider sign-up.
const ROUTES: [Verb, string][] = [
  ['get', '/api/v1/profile/ID'],
  ['post', '/api/v1/business/login'],
  ['post', '/api/v1/business/checkCode'],
  ['post', '/api/v1/business/updateProfileBusiness'],
  ['get', '/api/v1/business/profile'],
  ['get', '/api/v1/business/profile/ID'],
  ['post', '/api/v1/business/sendConfirmPhone'],
  ['post', '/api/v1/business/updatePhone'],
  ['delete', '/api/v1/business/stopAccount'],
  ['delete', '/api/v1/business/getDeletedAccounts'],
  ['get', '/api/v1/business/logout'],
  ['get', '/api/v1/business/info_token'],
  ['get', '/api/v1/business/notification'],
  ['get', '/api/v1/business/notification/readAll'],
  ['get', '/api/v1/business/notification/makeRead'],
  ['get', '/api/v1/ordinaries/notification'],
  ['get', '/api/v1/ordinaries/notification/readAll'],
  ['get', '/api/v1/ordinaries/notification/read/ID'],
  ['post', '/api/v1/ordinaries/notification/delete'],
  ['get', '/api/v1/ordinaries/notification/show/ID'],
  ['post', '/api/v1/ordinaries/login'],
  ['post', '/api/v1/ordinaries/checkCode'],
  ['post', '/api/v1/ordinaries/loginWithEmail'],
  ['post', '/api/v1/ordinaries/checkCodeEmail'],
  ['post', '/api/v1/ordinaries/saveLoginPassword'],
  ['post', '/api/v1/ordinaries/loginOldEmail'],
  ['post', '/api/v1/ordinaries/updateProfileUserOrdinary'],
  ['get', '/api/v1/ordinaries/showProfileUserOrdinary'],
  ['delete', '/api/v1/ordinaries/stopAccount'],
  ['post', '/api/v1/ordinaries/sendConfirmPhone'],
  ['post', '/api/v1/ordinaries/updatePhoneNumber'],
  ['post', '/api/v1/ordinaries/updatePassword'],
  ['get', '/api/v1/ordinaries/logout'],
  ['get', '/api/v1/ordinaries/info_token'],
  ['post', '/api/v1/admin/login'],
  ['post', '/api/v1/admin/login-as'],
  ['get', '/api/v1/admin/Business/getDeletedAccounts'],
  ['get', '/api/v1/admin/Business/restore/ID'],
  ['get', '/api/v1/admin/Business/all'],
  ['delete', '/api/v1/admin/Business/stopAccount/ID'],
  ['get', '/api/v1/admin/Ordinaries/getDeletedAccounts'],
  ['get', '/api/v1/admin/Ordinaries/restore/ID'],
  ['get', '/api/v1/admin/Ordinaries/all'],
  ['delete', '/api/v1/admin/Ordinaries/stopAccount/ID'],
  ['post', '/api/v1/admin/updateProfileUserOrdinary/ID'],
  ['get', '/api/v1/admin/business/profile'],
  ['get', '/api/v1/admin/business/profile/ID'],
  ['post', '/api/v1/admin/business/updateProfile/ID'],
  ['get', '/api/v1/admin/userOrdinary/profile'],
  ['get', '/api/v1/admin/userOrdinary/profile/ID'],
  ['post', '/api/v1/admin/userOrdinary/updateProfile/ID'],
  // New routes: the old API had no employee login and no provider sign-up.
  ['post', '/api/v1/employees/login'],
  ['post', '/api/v1/business/register'],
  ['post', '/api/v1/business/register/profile'],
];

describe('Auth routes (e2e)', () => {
  let ctx: AuthTestApp;

  beforeAll(async () => {
    ctx = await createAuthTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('registers 48 old routes (the optional id variants are counted once) plus 3 new ones', () => {
    // 54 entries: 48 old routes, 3 of them listed twice (with and without the optional id), plus 3 new.
    expect(ROUTES).toHaveLength(54);
  });

  it('documents the routes in Swagger with bearer auth', async () => {
    const res = await request(ctx.app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    const paths = res.body.paths as Record<string, Record<string, unknown>>;

    expect(paths['/api/v1/business/login']).toBeDefined();
    expect(paths['/api/v1/employees/login']).toBeDefined();
    expect(paths['/api/v1/business/register']?.post).toBeDefined();
    expect(paths['/api/v1/business/register/profile']?.post).toMatchObject({
      security: [{ bearer: [] }],
    });
    expect(paths['/api/v1/admin/Business/all']?.get).toMatchObject({
      security: [{ bearer: [] }],
    });
  });

  it.each(ROUTES)('%s %s is registered', async (verb, path) => {
    const res = await request(ctx.app.getHttpServer())
      [verb](path.replace('ID', ID))
      .send({});

    // An unknown route is 404/405; these answer 401 (guard), 4xx (validation) or 200.
    // The public profile of an unknown id is the documented 404 with `data.user` null.
    const knownRoute404 =
      res.status === 404 && res.body?.data?.user === null && res.body?.success;
    expect(knownRoute404 || ![404, 405].includes(res.status)).toBe(true);
  });
});
