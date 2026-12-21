import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import { TokenService } from '../../src/auth/token/token.service';
import { LocalFileStorage } from '../../src/infra/storage/local-file-storage';
import { Admin, User, UserOrdinary } from '../../src/generated/prisma/client';
import { PrismaService } from '../../src/prisma/prisma.service';
import { privateBusinessFields, privateValues } from '../infra/private-fields';
import {
  AuthTestApp,
  createAdmin,
  createAuthTestApp,
  Outbox,
  randomMobile,
  uniqueEmail,
} from './auth-test-app';

// Booting the app can be slow on a busy machine.
jest.setTimeout(30_000);

describe('Business profile and admin management (e2e)', () => {
  let ctx: AuthTestApp;
  let prisma: PrismaService;
  let outbox: Outbox;
  let admin: Admin;
  let owner: User;
  let other: User;
  let reviewer: UserOrdinary;
  let auth: { Authorization: string };
  let adminAuth: { Authorization: string };
  const stored: string[] = [];
  const http = () => request(ctx.app.getHttpServer());
  const png = () => Buffer.from('fake image bytes');

  beforeAll(async () => {
    ctx = await createAuthTestApp();
    ({ prisma, outbox } = ctx);
    const tokens = ctx.app.get(TokenService);
    admin = await createAdmin(prisma, 'admin-pass-1');
    owner = await prisma.user.create({
      data: { phone: randomMobile().stored, username: 'Owner' },
    });
    other = await prisma.user.create({
      data: { phone: randomMobile().stored, email: uniqueEmail() },
    });
    reviewer = await prisma.userOrdinary.create({
      data: { phone: randomMobile().local, username: 'Reviewer' },
    });
    auth = {
      Authorization: `Bearer ${(await tokens.issue('business', owner.id)).access_token}`,
    };
    adminAuth = {
      Authorization: `Bearer ${(await tokens.issue('admin', admin.id)).access_token}`,
    };
  });

  afterAll(async () => {
    await prisma.businessReview.deleteMany({ where: { userId: owner.id } });
    await prisma.phoneConfirmation.deleteMany({ where: { userId: owner.id } });
    await prisma.user.deleteMany({
      where: { id: { in: [owner.id, other.id] } },
    });
    await prisma.userOrdinary.delete({ where: { id: reviewer.id } });
    await prisma.admin.delete({ where: { id: admin.id } });
    const storage = new LocalFileStorage('storage/uploads');
    await Promise.all(stored.map((path) => storage.delete(path)));
    await ctx.app.close();
  });

  describe('updateProfileBusiness', () => {
    it('updates the profile and ignores phone (it changes only by OTP)', async () => {
      const res = await http()
        .post('/api/v1/business/updateProfileBusiness')
        .set('lang', 'en')
        .set(auth)
        .send({ company_name: 'ACME', about: 'We rent', phone: '966500000000' })
        .expect(200);

      expect(res.body.message).toBe('Update data profile successfully');
      expect(res.body.data).toMatchObject({
        id: owner.id,
        company_name: 'ACME',
        about: 'We rent',
        phone: owner.phone,
      });
    });

    it('stores uploaded images and replaces the old file', async () => {
      const first = await http()
        .post('/api/v1/business/updateProfileBusiness')
        .set(auth)
        .attach('logo', png(), 'logo.png')
        .attach('seal', png(), 'seal.png')
        .expect(200);
      const logo = first.body.data.logo as string;
      stored.push(logo, first.body.data.seal as string);
      expect(logo).toMatch(/^images\/Business\/Logo\/.+\.png$/);
      expect(first.body.data.seal).toMatch(/^images\/Business\/Seal\//);
      expect(existsSync(resolve('storage', 'uploads', logo))).toBe(true);

      const second = await http()
        .post('/api/v1/business/updateProfileBusiness')
        .set(auth)
        .attach('logo', png(), 'new.png')
        .expect(200);
      stored.push(second.body.data.logo as string);

      expect(second.body.data.logo).not.toBe(logo);
      expect(existsSync(resolve('storage', 'uploads', logo))).toBe(false);
    });

    it('refuses a logo or seal that is not an image, keeping the old file', async () => {
      const before = await prisma.user.findUniqueOrThrow({
        where: { id: owner.id },
      });
      const res = await http()
        .post('/api/v1/business/updateProfileBusiness')
        .set('lang', 'en')
        .set(auth)
        .attach('seal', Buffer.from('<html></html>'), {
          filename: 'seal.html',
          contentType: 'text/html',
        })
        .expect(400);
      expect(res.body.message).toBe('The seal must be an image.');
      const after = await prisma.user.findUniqueOrThrow({
        where: { id: owner.id },
      });
      expect(after.seal).toBe(before.seal);
    });

    it('national address: building number 4 digits, postal code 5 digits, empty clears', async () => {
      const bad = await http()
        .post('/api/v1/business/updateProfileBusiness')
        .set('lang', 'en')
        .set(auth)
        .send({
          national_address_building_num: '12',
          national_address_postal_code: '1234',
        })
        .expect(400);
      expect(bad.body.message).toContain('format is invalid');
      const letters = await http()
        .post('/api/v1/business/updateProfileBusiness')
        .set('lang', 'en')
        .set(auth)
        .send({ national_address_postal_code: '12a45' })
        .expect(400);
      expect(letters.body.success).toBe(false);

      const ok = await http()
        .post('/api/v1/business/updateProfileBusiness')
        .set(auth)
        .send({
          national_address_building_num: ' 1234 ',
          national_address_postal_code: '12251',
        })
        .expect(200);
      expect(ok.body.data).toMatchObject({
        national_address_building_num: '1234',
        national_address_postal_code: '12251',
      });
      const cleared = await http()
        .post('/api/v1/business/updateProfileBusiness')
        .set(auth)
        .send({ national_address_building_num: '' })
        .expect(200);
      expect(cleared.body.data.national_address_building_num).toBe('');
    });

    it('reports a taken email with the 400 message style (V400)', async () => {
      const res = await http()
        .post('/api/v1/business/updateProfileBusiness')
        .set('lang', 'en')
        .set(auth)
        .send({ email: other.email })
        .expect(400);

      expect(res.body).toEqual({
        success: false,
        message: 'The email has already been taken.',
      });
    });

    it('rejects an invalid field with the 400 message style', async () => {
      const res = await http()
        .post('/api/v1/business/updateProfileBusiness')
        .set('lang', 'en')
        .set(auth)
        .send({ email: 'nope', type_account: 'x' })
        .expect(400);

      expect(res.body.message).toBe(
        'The email must be a valid email address. \n The selected type account is invalid.',
      );
    });
  });

  describe('profile', () => {
    it('GET business/profile returns the user, review count and average', async () => {
      await prisma.businessReview.create({
        data: {
          userId: owner.id,
          userOrdinaryId: reviewer.id,
          rating: '4.5',
          reason: 'ok',
        },
      });

      const res = await http()
        .get('/api/v1/business/profile')
        .set(auth)
        .expect(200);

      expect(res.body.data).toMatchObject({
        review_count: 1,
        average_rating: 4.5,
      });
      expect(res.body.data.user).toMatchObject({
        id: owner.id,
        phone: owner.phone,
      });
      expect(res.body.data.user.reviews[0]).toMatchObject({
        rating: '4.5',
        user_ordinary: { id: reviewer.id, username: 'Reviewer' },
      });
    });

    it('the public profile hides the phone', async () => {
      const res = await http().get(`/api/v1/profile/${owner.id}`).expect(200);

      expect(res.body.data.user.id).toBe(owner.id);
      expect(res.body.data.user).not.toHaveProperty('phone');
    });

    it('the public profile has the private fields as null; the owner still sees them', async () => {
      const secret = privateBusinessFields();
      await prisma.user.update({ where: { id: owner.id }, data: secret });
      try {
        const res = await http().get(`/api/v1/profile/${owner.id}`).expect(200);

        expect(res.body.data.user).toMatchObject({
          id: owner.id,
          username: 'Owner',
          email: null,
          identity_residence: null,
          identity_type: null,
          tax_number: null,
          commercial_registration_no: null,
          national_address_country: null,
          national_address_neighborhood: null,
          national_address_street: null,
          national_address_postal_code: null,
          national_address_building_num: null,
          national_address_sub_number: null,
        });
        expect(res.body.data.user).toHaveProperty('created_at');
        expect(res.body.data).toHaveProperty('average_rating');
        const text = JSON.stringify(res.body);
        for (const value of [owner.phone, ...privateValues(secret)]) {
          expect(text).not.toContain(value);
        }

        const own = await http()
          .get('/api/v1/business/profile')
          .set(auth)
          .expect(200);
        expect(own.body.data.user).toMatchObject({
          id: owner.id,
          phone: owner.phone,
          email: secret.email,
          identity_residence: secret.identityResidence,
          tax_number: secret.taxNumber,
          commercial_registration_no: secret.commercialRegistrationNo,
          national_address_street: secret.nationalAddressStreet,
        });
      } finally {
        await prisma.user.update({
          where: { id: owner.id },
          data: Object.fromEntries(
            Object.keys(secret).map((key) => [key, null]),
          ),
        });
      }
    });

    it('an unknown user is success:true with status 404 and user null', async () => {
      await http()
        .get('/api/v1/profile/9d2e313c-0000-4000-8000-000000000000')
        .set('lang', 'en')
        .expect(404)
        .expect({
          success: true,
          message: 'successfully',
          data: { user: null },
        });
    });

    it('the public route without an id needs a login', async () => {
      await http().get('/api/v1/profile').expect(401);
    });
  });

  describe('phone change', () => {
    const newPhone = randomMobile().stored;

    it('refuses a wrong current phone with 400', async () => {
      await http()
        .post('/api/v1/business/sendConfirmPhone')
        .set('lang', 'en')
        .set(auth)
        .send({
          current_phone: '966500000001',
          new_phone: newPhone,
          type_message: 'sms',
        })
        .expect(400)
        .expect({ success: false, message: 'incorrect your number phone' });
    });

    it('sends the code to the new number without echoing it', async () => {
      const res = await http()
        .post('/api/v1/business/sendConfirmPhone')
        .set(auth)
        .send({
          current_phone: owner.phone,
          new_phone: newPhone,
          type_message: 'sms',
        })
        .expect(200);

      expect(res.body.data).toMatchObject({
        new_phone: newPhone,
        user_id: owner.id,
      });
      expect(res.body.data).not.toHaveProperty('confirmation_code');
      expect(outbox.sms.at(-1)?.to).toBe(newPhone);
    });

    it('a wrong confirmation code is 400, the right one changes the phone', async () => {
      const code = outbox.codeFor(newPhone);
      const res = await http()
        .post('/api/v1/business/updatePhone')
        .set('lang', 'en')
        .set(auth)
        .send({ confirmation_code: code === '1111' ? '2222' : '1111' })
        .expect(400);
      expect(res.body.message).toBe(
        'The selected confirmation code is invalid.',
      );

      const ok = await http()
        .post('/api/v1/business/updatePhone')
        .set(auth)
        .send({ confirmation_code: code })
        .expect(200);

      expect(ok.body.data.phone).toBe(newPhone);
      expect(
        await prisma.phoneConfirmation.count({ where: { userId: owner.id } }),
      ).toBe(0);
      await prisma.user.update({
        where: { id: owner.id },
        data: { phone: owner.phone },
      });
    });
  });

  describe('phone change with a local number', () => {
    const mobile = randomMobile();

    it('stores the new phone in the login form (9665...) and refuses an invalid one', async () => {
      const bad = await http()
        .post('/api/v1/business/sendConfirmPhone')
        .set('lang', 'en')
        .set(auth)
        .send({
          current_phone: owner.phone,
          new_phone: '12345',
          type_message: 'sms',
        })
        .expect(400);
      expect(bad.body.message).toBe('incorrect your number phone');

      const res = await http()
        .post('/api/v1/business/sendConfirmPhone')
        .set(auth)
        .send({
          current_phone: owner.phone,
          new_phone: mobile.local,
          type_message: 'sms',
        })
        .expect(200);
      expect(res.body.data.new_phone).toBe(mobile.stored);
      expect(outbox.sms.at(-1)?.to).toBe(mobile.stored);

      const ok = await http()
        .post('/api/v1/business/updatePhone')
        .set(auth)
        .send({ confirmation_code: outbox.codeFor(mobile.stored) })
        .expect(200);
      expect(ok.body.data.phone).toBe(mobile.stored);
      await prisma.user.update({
        where: { id: owner.id },
        data: { phone: owner.phone },
      });
    });
  });

  describe('admin management', () => {
    it('lists active business users with the Laravel paginator shape', async () => {
      const res = await http()
        .get('/api/v1/admin/Business/all')
        .query({ per_page: 1, search: owner.phone })
        .set(adminAuth)
        .expect(200);

      expect(res.body.data).toMatchObject({
        current_page: 1,
        per_page: 1,
        total: 1,
        last_page: 1,
        from: 1,
        to: 1,
        prev_page_url: null,
        next_page_url: null,
      });
      expect(res.body.data.path).toMatch(/\/api\/v1\/admin\/Business\/all$/);
      expect(res.body.data.data[0].id).toBe(owner.id);
      expect(res.body.data.links).toHaveLength(3);
    });

    it('per_page 0 returns every row as a plain array', async () => {
      const res = await http()
        .get('/api/v1/admin/Business/all')
        .query({ per_page: 0, search: owner.phone })
        .set(adminAuth)
        .expect(200);

      expect(res.body.data).toHaveLength(1);
    });

    it('stopAccount deactivates, restore brings the user back', async () => {
      const stop = await http()
        .delete(`/api/v1/admin/Business/stopAccount/${other.id}`)
        .set('lang', 'en')
        .set(adminAuth)
        .expect(200);
      expect(stop.body.message).toBe('stop account successfully');
      expect(stop.body.data.deleted_at).toEqual(expect.any(String));

      const deleted = await http()
        .get('/api/v1/admin/Business/getDeletedAccounts')
        .set(adminAuth)
        .expect(200);
      expect(deleted.body.data.data.map((u: User) => u.id)).toContain(other.id);

      await http()
        .delete(`/api/v1/admin/Business/stopAccount/${other.id}`)
        .set(adminAuth)
        .expect(404);

      const restored = await http()
        .get(`/api/v1/admin/Business/restore/${other.id}`)
        .set(adminAuth)
        .expect(200);
      expect(restored.body.data.deleted_at).toBeNull();
    });

    it('admin updateProfile with status_by_admin deactivates the user', async () => {
      const res = await http()
        .post(`/api/v1/admin/business/updateProfile/${other.id}`)
        .set(adminAuth)
        .field('status_by_admin', '1')
        .field('username', 'Closed')
        .expect(200);

      expect(res.body.data).toMatchObject({ username: 'Closed' });
      expect(res.body.data.deleted_at).toEqual(expect.any(String));
    });

    it('admin updateProfile of an unknown id is a 400 validation error', async () => {
      const res = await http()
        .post(
          '/api/v1/admin/business/updateProfile/9d2e313c-0000-4000-8000-000000000000',
        )
        .set('lang', 'en')
        .set(adminAuth)
        .send({ username: 'x' })
        .expect(400);

      expect(res.body.message).toBe('The selected id is invalid.');
    });

    it('the business status_by_admin flag is ignored for a business caller', async () => {
      await http()
        .post('/api/v1/business/updateProfileBusiness')
        .set(auth)
        .send({ status_by_admin: 1 })
        .expect(200);

      expect(
        (await prisma.user.findUniqueOrThrow({ where: { id: owner.id } }))
          .deletedAt,
      ).toBeNull();
    });
  });

  describe('stopAccount (self)', () => {
    it('deactivates the account, the token stops working, getDeletedAccounts lists it', async () => {
      const res = await http()
        .delete('/api/v1/business/stopAccount')
        .set('lang', 'en')
        .set(auth)
        .expect(200);
      expect(res.body.message).toBe('stop account successfully');

      await http().get('/api/v1/business/profile').set(auth).expect(401);

      await prisma.user.update({
        where: { id: owner.id },
        data: { deletedAt: null },
      });
      const list = await http()
        .delete('/api/v1/business/getDeletedAccounts')
        .set(auth)
        .expect(200);
      expect(list.body.data).toHaveProperty('links');
    });
  });
});
