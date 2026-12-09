import { hash } from 'bcryptjs';
import request from 'supertest';
import { TokenService } from '../../src/auth/token/token.service';
import { LocalFileStorage } from '../../src/infra/storage/local-file-storage';
import { Admin, UserOrdinary } from '../../src/generated/prisma/client';
import { PrismaService } from '../../src/prisma/prisma.service';
import {
  AuthTestApp,
  createAdmin,
  createAuthTestApp,
  Outbox,
  randomMobile,
} from './auth-test-app';

// Booting the app can be slow on a busy machine.
jest.setTimeout(30_000);

describe('Ordinary profile and admin management (e2e)', () => {
  let ctx: AuthTestApp;
  let prisma: PrismaService;
  let outbox: Outbox;
  let admin: Admin;
  let user: UserOrdinary;
  let auth: { Authorization: string };
  let adminAuth: { Authorization: string };
  const stored: string[] = [];
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createAuthTestApp();
    ({ prisma, outbox } = ctx);
    const tokens = ctx.app.get(TokenService);
    admin = await createAdmin(prisma, 'admin-pass-1');
    user = await prisma.userOrdinary.create({
      data: {
        phone: randomMobile().local,
        username: 'Guest',
        password: await hash('old-pass-1', 4),
      },
    });
    auth = {
      Authorization: `Bearer ${(await tokens.issue('ordinary', user.id)).access_token}`,
    };
    adminAuth = {
      Authorization: `Bearer ${(await tokens.issue('admin', admin.id)).access_token}`,
    };
  });

  afterAll(async () => {
    await prisma.phoneConfirmation.deleteMany({ where: { userId: user.id } });
    await prisma.userOrdinary.delete({ where: { id: user.id } });
    await prisma.admin.delete({ where: { id: admin.id } });
    const storage = new LocalFileStorage('storage/uploads');
    await Promise.all(stored.map((path) => storage.delete(path)));
    await ctx.app.close();
  });

  describe('own profile', () => {
    it('updates the profile; a tax number makes it a company; password and phone are ignored', async () => {
      const res = await http()
        .post('/api/v1/ordinaries/updateProfileUserOrdinary')
        .set('lang', 'en')
        .set(auth)
        .send({
          city: 'Riyadh',
          tax_number: '300000000000003',
          date_of_birth: '1990-01-31',
          password: 'plain-text',
          phone: '966511111111',
        })
        .expect(200);

      expect(res.body.message).toBe('Update data successfully');
      expect(res.body.data).toMatchObject({
        id: user.id,
        city: 'Riyadh',
        type: 'company',
        date_of_birth: '1990-01-31',
        phone: user.phone,
      });
      expect(res.body.data).not.toHaveProperty('password');
      const row = await prisma.userOrdinary.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(row.password).toMatch(/^\$2[aby]\$/);
    });

    it('stores the image; a non-image is a 400 validation error', async () => {
      const bad = await http()
        .post('/api/v1/ordinaries/updateProfileUserOrdinary')
        .set('lang', 'en')
        .set(auth)
        .attach('image', Buffer.from('text'), {
          filename: 'a.txt',
          contentType: 'text/plain',
        })
        .expect(400);
      expect(bad.body).toEqual({
        success: false,
        message: 'The image must be an image.',
      });

      const ok = await http()
        .post('/api/v1/ordinaries/updateProfileUserOrdinary')
        .set(auth)
        .attach('image', Buffer.from('png'), {
          filename: 'me.png',
          contentType: 'image/png',
        })
        .expect(200);
      stored.push(ok.body.data.image as string);
      expect(ok.body.data.image).toMatch(
        /^images\/Profile\/UserOrdinary\/.+\.png$/,
      );
    });

    it('showProfileUserOrdinary returns the current user', async () => {
      const res = await http()
        .get('/api/v1/ordinaries/showProfileUserOrdinary')
        .set(auth)
        .expect(200);

      expect(res.body.message).toBe('Data displayed successfully');
      expect(res.body.data).toMatchObject({ id: user.id, username: 'Guest' });
    });

    it('rejects an invalid enum with the 400 message style', async () => {
      const res = await http()
        .post('/api/v1/ordinaries/updateProfileUserOrdinary')
        .set('lang', 'en')
        .set(auth)
        .send({ type: 'x', identity_type: 'y' })
        .expect(400);

      expect(res.body.message).toBe(
        'The selected identity type is invalid. \n The selected type is invalid.',
      );
    });
  });

  describe('updatePassword', () => {
    it('a wrong old password is 400', async () => {
      await http()
        .post('/api/v1/ordinaries/updatePassword')
        .set('lang', 'en')
        .set(auth)
        .send({ old_password: 'nope-nope', new_password: 'new-pass-1' })
        .expect(400)
        .expect({ success: false, message: 'Incorrect password.' });
    });

    it('an account with a password must send it: missing or empty old password is 400', async () => {
      for (const body of [
        { new_password: 'new-pass-1' },
        { old_password: '', new_password: 'new-pass-1' },
      ]) {
        await http()
          .post('/api/v1/ordinaries/updatePassword')
          .set('lang', 'en')
          .set(auth)
          .send(body)
          .expect(400)
          .expect({ success: false, message: 'Incorrect password.' });
      }
    });

    it('an account without a password sets one with the old password left out or empty', async () => {
      const tokens = ctx.app.get(TokenService);
      const fresh = await prisma.userOrdinary.create({
        data: { phone: randomMobile().local, username: 'No password' },
      });
      try {
        const freshAuth = {
          Authorization: `Bearer ${(await tokens.issue('ordinary', fresh.id)).access_token}`,
        };
        const before = await http()
          .get('/api/v1/ordinaries/showProfileUserOrdinary')
          .set(freshAuth)
          .expect(200);
        expect(before.body.data.last_update_password_at).toBeNull();
        await http()
          .post('/api/v1/ordinaries/updatePassword')
          .set(freshAuth)
          .send({ old_password: '', new_password: 'first-pass-1' })
          .expect(200);
        // Now it has one: the next change needs it.
        await http()
          .post('/api/v1/ordinaries/updatePassword')
          .set('lang', 'en')
          .set(freshAuth)
          .send({ new_password: 'second-pass-1' })
          .expect(400);
        await http()
          .post('/api/v1/ordinaries/updatePassword')
          .set(freshAuth)
          .send({ old_password: 'first-pass-1', new_password: 'second-pass-1' })
          .expect(200);
        const saved = await prisma.userOrdinary.findUniqueOrThrow({
          where: { id: fresh.id },
        });
        expect(saved.password).toBeTruthy();
        expect(saved.lastUpdatePassword).not.toBeNull();
      } finally {
        await prisma.userOrdinary.delete({ where: { id: fresh.id } });
      }
    });

    it('a short new password is a validation error', async () => {
      const res = await http()
        .post('/api/v1/ordinaries/updatePassword')
        .set('lang', 'en')
        .set(auth)
        .send({ old_password: 'old-pass-1', new_password: 'short' })
        .expect(400);

      expect(res.body.message).toBe(
        'The new password must be at least 8 characters.',
      );
    });

    it('changes the password and records the date', async () => {
      const res = await http()
        .post('/api/v1/ordinaries/updatePassword')
        .set(auth)
        .send({ old_password: 'old-pass-1', new_password: 'new-pass-1' })
        .expect(200);

      expect(res.body.data.last_update_password).toMatch(/second/);
      const profile = await http()
        .get('/api/v1/ordinaries/showProfileUserOrdinary')
        .set(auth)
        .expect(200);
      expect(
        Date.parse(profile.body.data.last_update_password_at),
      ).toBeGreaterThan(Date.now() - 60_000);
      const info = await http()
        .get('/api/v1/ordinaries/info_token')
        .set(auth)
        .expect(200);
      expect(info.body.data).toMatchObject({
        phone: user.phone,
        last_update_password: expect.stringMatching(/ago$/),
      });
    });
  });

  describe('phone change', () => {
    it('sends a code to the new number and confirms it', async () => {
      const newPhone = randomMobile().local;
      await http()
        .post('/api/v1/ordinaries/sendConfirmPhone')
        .set(auth)
        .send({
          current_phone: user.phone,
          new_phone: newPhone,
          type_message: 'sms',
        })
        .expect(200);

      const res = await http()
        .post('/api/v1/ordinaries/updatePhoneNumber')
        .set(auth)
        .send({ confirmation_code: outbox.codeFor(newPhone) })
        .expect(200);

      expect(res.body.data.phone).toBe(newPhone);
      user = await prisma.userOrdinary.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(user.lastUpdatePhone).not.toBeNull();
    });

    it('refuses a new phone that another account uses (400)', async () => {
      const taken = await prisma.userOrdinary.create({
        data: { phone: randomMobile().local },
      });
      const res = await http()
        .post('/api/v1/ordinaries/sendConfirmPhone')
        .set('lang', 'en')
        .set(auth)
        .send({
          current_phone: user.phone,
          new_phone: taken.phone,
          type_message: 'sms',
        })
        .expect(400);
      await prisma.userOrdinary.delete({ where: { id: taken.id } });

      expect(res.body.message).toBe('The new phone has already been taken.');
    });
  });

  describe('admin management', () => {
    it('lists ordinary users (paginated) and filters by search', async () => {
      const res = await http()
        .get('/api/v1/admin/Ordinaries/all')
        .query({ search: 'guest', per_page: 5 })
        .set(adminAuth)
        .expect(200);

      expect(res.body.data).toMatchObject({ per_page: 5, current_page: 1 });
      expect(res.body.data.data.map((u: UserOrdinary) => u.id)).toContain(
        user.id,
      );
    });

    it('shows and updates a user as admin', async () => {
      const show = await http()
        .get(`/api/v1/admin/userOrdinary/profile/${user.id}`)
        .set(adminAuth)
        .expect(200);
      expect(show.body.data.id).toBe(user.id);

      const updated = await http()
        .post(`/api/v1/admin/userOrdinary/updateProfile/${user.id}`)
        .set(adminAuth)
        .send({ nationality: 'SA' })
        .expect(200);
      expect(updated.body.data.nationality).toBe('SA');

      const alias = await http()
        .post(`/api/v1/admin/updateProfileUserOrdinary/${user.id}`)
        .set(adminAuth)
        .send({ nationality: 'EG' })
        .expect(200);
      expect(alias.body.data.nationality).toBe('EG');
    });

    it('stopAccount deactivates, the user disappears from the lists, restore returns it', async () => {
      const stop = await http()
        .delete(`/api/v1/admin/Ordinaries/stopAccount/${user.id}`)
        .set(adminAuth)
        .expect(200);
      expect(stop.body).toMatchObject({
        success: true,
        message: 'stop account',
      });

      await http()
        .get('/api/v1/ordinaries/showProfileUserOrdinary')
        .set(auth)
        .expect(401);
      const deleted = await http()
        .get('/api/v1/admin/Ordinaries/getDeletedAccounts')
        .set(adminAuth)
        .expect(200);
      expect(deleted.body.data.data.map((u: UserOrdinary) => u.id)).toContain(
        user.id,
      );

      const restored = await http()
        .get(`/api/v1/admin/Ordinaries/restore/${user.id}`)
        .set(adminAuth)
        .expect(200);
      expect(restored.body.data.deleted_at).toBeNull();
      await http()
        .get('/api/v1/ordinaries/showProfileUserOrdinary')
        .set(auth)
        .expect(200);
    });

    it('the user can stop their own account', async () => {
      const res = await http()
        .delete('/api/v1/ordinaries/stopAccount')
        .set(auth)
        .expect(200);

      expect(res.body.message).toBe('stop account');
      await http().get('/api/v1/ordinaries/info_token').set(auth).expect(401);
    });

    it('restoring an unknown user is 404', async () => {
      await http()
        .get(
          '/api/v1/admin/Ordinaries/restore/9d2e313c-0000-4000-8000-000000000000',
        )
        .set(adminAuth)
        .expect(404);
    });
  });
});
