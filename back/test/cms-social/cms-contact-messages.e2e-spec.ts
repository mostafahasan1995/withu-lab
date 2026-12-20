import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';
import { createActor, TestActor } from './actors';

const MISSING = '9d2e313c-0000-4000-8000-000000000000';
const SEND = '/api/v1/contact-us/messages';
const ADMIN = '/api/v1/admin/contact-us/messages';

describe('CMS contact messages: the website contact form (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: TestActor;
  let business: TestActor;
  const server = () => app.getHttpServer();
  const asAdmin = () => ({ ...admin.headers, lang: 'en' });
  const clean = () => prisma.contactMessage.deleteMany({});
  const send = (body: object, lang = 'en') =>
    request(server()).post(SEND).set('lang', lang).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    admin = await createActor(app, 'admin');
    business = await createActor(app, 'business');
    await clean();
  });

  afterAll(async () => {
    await clean();
    await admin.remove();
    await business.remove();
    await app.close();
  });

  describe('sending (public, no login)', () => {
    it('stores a message: trimmed, the phone as 9665..., unread', async () => {
      const res = await send({
        name: '  سارة أحمد ',
        email: ' sara@example.com ',
        phone: '+966 55 123 4567',
        message: ' أحتاج مساعدة في حجز شاليه. ',
      }).expect(201);
      expect(res.body).toMatchObject({
        success: true,
        message: 'Data created successfully',
        data: {
          name: 'سارة أحمد',
          email: 'sara@example.com',
          phone: '966551234567',
          message: 'أحتاج مساعدة في حجز شاليه.',
          read_at: null,
          is_read: false,
        },
      });
      const row = await prisma.contactMessage.findUniqueOrThrow({
        where: { id: res.body.data.id },
      });
      expect(row).toMatchObject({
        name: 'سارة أحمد',
        email: 'sara@example.com',
        phone: '966551234567',
        readAt: null,
      });
    });

    it('needs only a name and a message', async () => {
      const res = await send({ name: 'Omar', message: 'Hi', email: '' }).expect(
        201,
      );
      expect(res.body.data).toMatchObject({ email: null, phone: null });
    });

    it('answers 422 with each field error in Arabic and stores nothing', async () => {
      const before = await prisma.contactMessage.count();
      const res = await send(
        { name: '', email: 'not-an-email', phone: '12345', message: '   ' },
        'ar',
      ).expect(422);
      expect(res.body.success).toBe(false);
      expect(res.body.errors).toEqual({
        name: ['الاسم مطلوب.'],
        email: [
          'يجب أن يكون البريد الالكتروني عنوان بريد إلكتروني صحيح البُنية',
        ],
        phone: ['صيغة الهاتف غير صحيحة'],
        message: ['الرسالة مطلوب.'],
      });
      expect(await prisma.contactMessage.count()).toBe(before);
    });

    it('answers the errors in English too, with the length limits', async () => {
      const res = await send({
        name: 'n'.repeat(256),
        message: 'm'.repeat(5001),
      }).expect(422);
      expect(res.body.errors).toEqual({
        name: ['The name may not be greater than 255 characters.'],
        message: ['The message may not be greater than 5000 characters.'],
      });
    });
  });

  describe('admin', () => {
    const ids: Record<string, string> = {};

    beforeAll(async () => {
      await clean();
      const at = (minutes: number) =>
        new Date(Date.UTC(2026, 11, 14, 9, minutes));
      for (const [index, row] of [
        {
          name: 'Sara Ahmed',
          email: 'sara@example.com',
          phone: '966551110001',
        },
        { name: 'Omar Ali', email: 'omar@example.com', phone: null },
        { name: 'Huda Saleh', email: null, phone: '966552220002' },
      ].entries()) {
        const { id } = await prisma.contactMessage.create({
          data: { ...row, message: `Message ${index}`, createdAt: at(index) },
        });
        ids[row.name] = id;
      }
    });

    it('needs an admin for every route', async () => {
      for (const token of [{}, business.headers]) {
        await request(server()).get(ADMIN).set(token).expect(401);
        await request(server())
          .get(`${ADMIN}/${ids['Sara Ahmed']}`)
          .set(token)
          .expect(401);
        await request(server())
          .delete(`${ADMIN}/${ids['Sara Ahmed']}`)
          .set(token)
          .expect(401);
      }
      expect(
        await prisma.contactMessage.count({ where: { readAt: { not: null } } }),
      ).toBe(0);
    });

    it('lists the newest first, paginated', async () => {
      const res = await request(server())
        .get(`${ADMIN}?per_page=2`)
        .set(asAdmin())
        .expect(200);
      expect(res.body.message).toBe('Data displayed successfully');
      expect(res.body.data).toMatchObject({
        current_page: 1,
        per_page: 2,
        last_page: 2,
        total: 3,
      });
      expect(
        res.body.data.data.map((row: { name: string }) => row.name),
      ).toEqual(['Huda Saleh', 'Omar Ali']);
      const second = await request(server())
        .get(`${ADMIN}?per_page=2&page=2`)
        .set(asAdmin())
        .expect(200);
      expect(
        second.body.data.data.map((row: { name: string }) => row.name),
      ).toEqual(['Sara Ahmed']);
    });

    it('searches the name, e-mail and phone (a phone typed with 0)', async () => {
      const names = async (query: string) =>
        (
          await request(server())
            .get(`${ADMIN}?${query}`)
            .set(asAdmin())
            .expect(200)
        ).body.data.data.map((row: { name: string }) => row.name);
      expect(await names('search=omar')).toEqual(['Omar Ali']);
      expect(await names('search=SARA%40EXAMPLE')).toEqual(['Sara Ahmed']);
      expect(await names('search=0552220002')).toEqual(['Huda Saleh']);
      expect(await names('search=nobody')).toEqual([]);
    });

    it('opening a message marks it read once; the filters follow', async () => {
      const unread = async () =>
        (
          await request(server())
            .get(`${ADMIN}?status=unread`)
            .set(asAdmin())
            .expect(200)
        ).body.data.total;
      expect(await unread()).toBe(3);

      const res = await request(server())
        .get(`${ADMIN}/${ids['Omar Ali']}`)
        .set(asAdmin())
        .expect(200);
      expect(res.body.data).toMatchObject({
        id: ids['Omar Ali'],
        message: 'Message 1',
        is_read: true,
      });
      const { readAt } = await prisma.contactMessage.findUniqueOrThrow({
        where: { id: ids['Omar Ali'] },
      });
      expect(readAt).toBeInstanceOf(Date);

      // A second open keeps the first read time.
      const again = await request(server())
        .get(`${ADMIN}/${ids['Omar Ali']}`)
        .set(asAdmin())
        .expect(200);
      expect(again.body.data.read_at).toBe(res.body.data.read_at);

      expect(await unread()).toBe(2);
      const read = await request(server())
        .get(`${ADMIN}?status=read`)
        .set(asAdmin())
        .expect(200);
      expect(read.body.data.data.map((row: { id: string }) => row.id)).toEqual([
        ids['Omar Ali'],
      ]);
      const unknown = await request(server())
        .get(`${ADMIN}?status=archived`)
        .set(asAdmin())
        .expect(200);
      expect(unknown.body.data.total).toBe(0);
    });

    it('deletes a message; an unknown id is 404', async () => {
      const res = await request(server())
        .delete(`${ADMIN}/${ids['Sara Ahmed']}`)
        .set(asAdmin())
        .expect(200);
      expect(res.body).toMatchObject({
        message: 'Data deleted successfully',
        data: true,
      });
      expect(
        await prisma.contactMessage.findUnique({
          where: { id: ids['Sara Ahmed'] },
        }),
      ).toBeNull();
      for (const id of [ids['Sara Ahmed'], MISSING, 'not-a-uuid']) {
        const missing = await request(server())
          .get(`${ADMIN}/${id}`)
          .set(asAdmin())
          .expect(404);
        expect(missing.body.message).toBe('not found data');
        await request(server())
          .delete(`${ADMIN}/${id}`)
          .set(asAdmin())
          .expect(404);
      }
      expect(await prisma.contactMessage.count()).toBe(2);
    });
  });
});

describe('CMS contact messages: rate limit (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    // Like the web server in front of the API (TRUST_PROXY_HOPS=1): the visitor's IP counts.
    app.set('trust proxy', 1);
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.contactMessage.deleteMany({
      where: { name: 'Rate limit probe' },
    });
    await app.close();
  });

  it("sending uses the app's per-visitor budget (60 a minute), then 429", async () => {
    const from = (ip: string) =>
      request(app.getHttpServer())
        .post(SEND)
        .set('X-Forwarded-For', ip)
        .set('lang', 'en')
        .send({ name: 'Rate limit probe', message: 'Hi' });

    const first = await from('203.0.113.50').expect(201);
    expect(first.headers['x-ratelimit-remaining']).toBe('59');
    // Spend the rest of that visitor's budget on a public read.
    for (let i = 0; i < 59; i++) {
      await request(app.getHttpServer())
        .get('/api/v1/settings/site-page/contact')
        .set('X-Forwarded-For', '203.0.113.50')
        .expect(200);
    }
    const limited = await from('203.0.113.50').expect(429);
    expect(limited.body).toEqual({
      success: false,
      message: 'Too Many Attempts.',
    });
    await from('203.0.113.51').expect(201);
    expect(
      await prisma.contactMessage.count({
        where: { name: 'Rate limit probe' },
      }),
    ).toBe(2);
  });
});
