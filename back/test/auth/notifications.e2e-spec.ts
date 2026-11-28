import request from 'supertest';
import { TokenService } from '../../src/auth/token/token.service';
import { User, UserOrdinary } from '../../src/generated/prisma/client';
import {
  NOTIFICATION_PUBLISHER,
  NotificationMessage,
  NotificationPublisher,
} from '../../src/notifications/notification-publisher';
import { NotificationsService } from '../../src/notifications/notifications.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { AuthTestApp, createAuthTestApp, randomMobile } from './auth-test-app';

// Booting the app can be slow on a busy machine.
jest.setTimeout(30_000);

describe('Notifications (e2e)', () => {
  let ctx: AuthTestApp;
  let prisma: PrismaService;
  let notifications: NotificationsService;
  let business: User;
  let ordinary: UserOrdinary;
  let stranger: UserOrdinary;
  let businessAuth: { Authorization: string };
  let ordinaryAuth: { Authorization: string };
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createAuthTestApp();
    ({ prisma } = ctx);
    notifications = ctx.app.get(NotificationsService);
    const tokens = ctx.app.get(TokenService);
    business = await prisma.user.create({
      data: { phone: randomMobile().stored },
    });
    ordinary = await prisma.userOrdinary.create({
      data: { phone: randomMobile().local },
    });
    stranger = await prisma.userOrdinary.create({
      data: { phone: randomMobile().local },
    });
    businessAuth = {
      Authorization: `Bearer ${(await tokens.issue('business', business.id)).access_token}`,
    };
    ordinaryAuth = {
      Authorization: `Bearer ${(await tokens.issue('ordinary', ordinary.id)).access_token}`,
    };
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({
      where: { userId: { in: [business.id, ordinary.id, stranger.id] } },
    });
    await prisma.user.delete({ where: { id: business.id } });
    await prisma.userOrdinary.deleteMany({
      where: { id: { in: [ordinary.id, stranger.id] } },
    });
    await ctx.app.close();
  });

  describe('notify (called by other modules)', () => {
    it('saves the old message shape and hands it to the publisher', async () => {
      const published: [string, NotificationMessage][] = [];
      const publisher = ctx.app.get<NotificationPublisher>(
        NOTIFICATION_PUBLISHER,
      );
      jest.spyOn(publisher, 'publish').mockImplementation((id, message) => {
        published.push([id, message]);
        return Promise.resolve();
      });

      const message = await notifications.notify({
        actor: 'business',
        userId: business.id,
        title: 'حجز جديد',
        body: 'لديك حجز جديد',
        targetId: '9d2e313c-0000-4000-8000-000000000001',
        type: 'Reservation',
      });

      expect(message).toEqual({
        data: {
          title: 'حجز جديد',
          body: 'لديك حجز جديد',
          user_id: business.id,
          user_type: 'App\\Models\\Authentication\\User',
        },
        target_id: '9d2e313c-0000-4000-8000-000000000001',
        type: 'Reservation',
      });
      expect(published).toEqual([[business.id, message]]);
      const row = await prisma.notification.findFirstOrThrow({
        where: { userId: business.id },
      });
      expect(row).toMatchObject({
        userType: 'App\\Models\\Authentication\\User',
        readAt: null,
      });
    });

    it('a failing push does not fail the caller', async () => {
      const publisher = ctx.app.get(NOTIFICATION_PUBLISHER);
      jest
        .spyOn(publisher, 'publish')
        .mockRejectedValue(new Error('pusher down'));

      await expect(
        notifications.notify({
          actor: 'ordinary',
          userId: ordinary.id,
          title: 't',
          body: 'b',
        }),
      ).resolves.toBeDefined();
    });
  });

  describe('business routes', () => {
    beforeAll(async () => {
      for (let i = 0; i < 3; i++) {
        await notifications.notify({
          actor: 'business',
          userId: business.id,
          title: `n${i}`,
          body: 'b',
          type: 'Unit',
          targetId: '9d2e313c-0000-4000-8000-000000000002',
        });
        // Timestamps have millisecond precision; keep the order deterministic.
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    });

    it('lists own notifications in the Laravel paginator shape, newest first', async () => {
      const res = await http()
        .get('/api/v1/business/notification')
        .query({ per_page: 2 })
        .set('lang', 'en')
        .set(businessAuth)
        .expect(200);

      expect(res.body.message).toBe('ok');
      expect(res.body.data).toMatchObject({
        current_page: 1,
        per_page: 2,
        total: 4,
        last_page: 2,
        from: 1,
        to: 2,
        prev_page_url: null,
      });
      expect(res.body.data.next_page_url).toMatch(
        /\/api\/v1\/business\/notification\?page=2$/,
      );
      expect(
        res.body.data.links.map((l: { label: string }) => l.label),
      ).toEqual(['&laquo; Previous', '1', '2', 'Next &raquo;']);
      expect(res.body.data.data[0]).toMatchObject({
        user_id: business.id,
        type: 'personal',
        read_at: null,
        data: {
          title: 'n2',
          body: 'b',
          target_id: '9d2e313c-0000-4000-8000-000000000002',
          type: 'Unit',
          user_id: business.id,
        },
      });
    });

    it('makeRead marks everything read, then lists', async () => {
      const res = await http()
        .get('/api/v1/business/notification/makeRead')
        .set(businessAuth)
        .expect(200);

      expect(res.body.data.total).toBe(4);
      expect(
        res.body.data.data.every((n: { read_at: string | null }) => n.read_at),
      ).toBe(true);
    });

    it('readAll answers true and marks unread ones read', async () => {
      await notifications.notify({
        actor: 'business',
        userId: business.id,
        title: 'late',
        body: 'b',
      });

      const res = await http()
        .get('/api/v1/business/notification/readAll')
        .set(businessAuth)
        .expect(200);

      expect(res.body.data).toBe(true);
      expect(
        await prisma.notification.count({
          where: { userId: business.id, readAt: null },
        }),
      ).toBe(0);
    });

    it('requires a business token', async () => {
      await http().get('/api/v1/business/notification').expect(401);
      await http()
        .get('/api/v1/business/notification')
        .set(ordinaryAuth)
        .expect(401);
    });
  });

  describe('ordinary routes', () => {
    let ids: string[];

    beforeAll(async () => {
      for (const title of ['a', 'b']) {
        await notifications.notify({
          actor: 'ordinary',
          userId: ordinary.id,
          title,
          body: 'x',
        });
      }
      await notifications.notify({
        actor: 'ordinary',
        userId: stranger.id,
        title: 'private',
        body: 'x',
      });
      ids = (
        await prisma.notification.findMany({ where: { userId: ordinary.id } })
      ).map((n) => n.id);
    });

    it('lists only the own notifications; per_page 0 returns a plain array', async () => {
      const res = await http()
        .get('/api/v1/ordinaries/notification')
        .query({ per_page: 0 })
        .set(ordinaryAuth)
        .expect(200);

      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data).toHaveLength(3);
      expect(
        res.body.data.every(
          (n: { user_id: string }) => n.user_id === ordinary.id,
        ),
      ).toBe(true);
    });

    it('show returns one; another user notification is null', async () => {
      const mine = await http()
        .get(`/api/v1/ordinaries/notification/show/${ids[0]}`)
        .set(ordinaryAuth)
        .expect(200);
      expect(mine.body.data.id).toBe(ids[0]);

      const theirs = await prisma.notification.findFirstOrThrow({
        where: { userId: stranger.id },
      });
      const res = await http()
        .get(`/api/v1/ordinaries/notification/show/${theirs.id}`)
        .set(ordinaryAuth)
        .expect(200);
      expect(res.body.data).toBeNull();
    });

    it('read/:id marks one notification read and returns it', async () => {
      const res = await http()
        .get(`/api/v1/ordinaries/notification/read/${ids[0]}`)
        .set(ordinaryAuth)
        .expect(200);

      expect(res.body.data.id).toBe(ids[0]);
      expect(res.body.data.read_at).toEqual(expect.any(String));
    });

    it('readAll marks the rest read', async () => {
      await http()
        .get('/api/v1/ordinaries/notification/readAll')
        .set(ordinaryAuth)
        .expect(200);

      expect(
        await prisma.notification.count({
          where: { userId: ordinary.id, readAt: null },
        }),
      ).toBe(0);
    });

    it('delete removes only own notifications and returns them', async () => {
      const theirs = await prisma.notification.findFirstOrThrow({
        where: { userId: stranger.id },
      });

      const res = await http()
        .post('/api/v1/ordinaries/notification/delete')
        .set(ordinaryAuth)
        .send({ values: [ids[0], theirs.id, 'not-a-uuid'] })
        .expect(200);

      expect(res.body.data.map((n: { id: string }) => n.id)).toEqual([ids[0]]);
      expect(
        await prisma.notification.count({ where: { id: theirs.id } }),
      ).toBe(1);
    });

    it('delete validates its body with the 400 message style', async () => {
      const res = await http()
        .post('/api/v1/ordinaries/notification/delete')
        .set('lang', 'en')
        .set(ordinaryAuth)
        .send({})
        .expect(400);

      expect(res.body).toEqual({
        success: false,
        message: 'The values field is required.',
      });
    });
  });
});
