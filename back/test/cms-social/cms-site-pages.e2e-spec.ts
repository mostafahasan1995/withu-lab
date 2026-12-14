import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';
import { createActor, TestActor } from './actors';

const MISSING = '9d2e313c-0000-4000-8000-000000000000';

describe('CMS site pages: terms, privacy and contact (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: TestActor;
  let business: TestActor;
  const server = () => app.getHttpServer();
  const asAdmin = () => ({ ...admin.headers, lang: 'en' });
  const admin$ = (path: string) => `/api/v1/admin/settings/site-page/${path}`;
  const publicRead = (key: string) =>
    request(server()).get(`/api/v1/settings/site-page/${key}`).expect(200);
  const clean = () => prisma.sitePage.deleteMany({});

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

  describe('access', () => {
    it('needs an admin for every management route', async () => {
      for (const token of [{}, business.headers]) {
        await request(server()).get(admin$('terms')).set(token).expect(401);
        await request(server())
          .put(admin$('terms'))
          .set(token)
          .send({ hero_title: 'x' })
          .expect(401);
        await request(server())
          .post(admin$('terms/items'))
          .set(token)
          .send({ title: 'x' })
          .expect(401);
        await request(server())
          .put(admin$('terms/items/reorder'))
          .set(token)
          .send({ ids: [] })
          .expect(401);
        await request(server())
          .put(admin$(`terms/items/${MISSING}`))
          .set(token)
          .send({ title: 'x' })
          .expect(401);
        await request(server())
          .delete(admin$(`terms/items/${MISSING}`))
          .set(token)
          .expect(401);
      }
      expect(await prisma.sitePage.count()).toBe(0);
    });

    it('answers 404 for an unknown page key', async () => {
      const res = await request(server())
        .get('/api/v1/settings/site-page/about')
        .set('lang', 'en')
        .expect(404);
      expect(res.body.message).toBe('not found data');
      await request(server()).get(admin$('about')).set(asAdmin()).expect(404);
      await request(server())
        .put(admin$('about'))
        .set(asAdmin())
        .send({ hero_title: 'x' })
        .expect(404);
      await request(server())
        .post(admin$('about/items'))
        .set(asAdmin())
        .send({ title: 'x' })
        .expect(404);
    });
  });

  describe('hero and contact details', () => {
    it('reads defaults before the first save (public and admin)', async () => {
      const expected = {
        id: null,
        key: 'privacy',
        hero_title: null,
        hero_description: null,
        hero_badge: null,
        hero_color_from: '#281D3C',
        hero_color_to: '#644896',
        email: null,
        phone: null,
        working_hours: null,
        created_at: null,
        updated_at: null,
        last_updated_at: null,
        items: [],
      };
      const pub = await publicRead('privacy');
      expect(pub.body).toEqual({
        success: true,
        message: 'Data displayed successfully',
        data: expected,
      });
      const adm = await request(server())
        .get(admin$('privacy'))
        .set(asAdmin())
        .expect(200);
      expect(adm.body.data).toEqual(expected);
    });

    it('saves the hero; the public read shows it', async () => {
      const res = await request(server())
        .put(admin$('terms'))
        .set(asAdmin())
        .send({
          hero_title: '  تجربة واضحة.. وشروط شفافة ',
          hero_description: 'اطّلع على الشروط',
          hero_badge: 'معك في كل خطوة · WithU',
          hero_color_from: '#112233',
          hero_color_to: '#aabbcc',
        })
        .expect(200);
      expect(res.body.message).toBe('Update data successfully');
      expect(res.body.data).toMatchObject({
        key: 'terms',
        hero_title: 'تجربة واضحة.. وشروط شفافة',
        hero_color_to: '#AABBCC',
        items: [],
      });
      const row = await prisma.sitePage.findUniqueOrThrow({
        where: { key: 'terms' },
      });
      expect(row).toMatchObject({
        heroTitle: 'تجربة واضحة.. وشروط شفافة',
        heroDescription: 'اطّلع على الشروط',
        heroBadge: 'معك في كل خطوة · WithU',
        heroColorFrom: '#112233',
        heroColorTo: '#AABBCC',
      });
      expect((await publicRead('terms')).body.data).toMatchObject({
        id: row.id,
        hero_badge: 'معك في كل خطوة · WithU',
      });
    });

    it('changes only the fields sent; null clears a text', async () => {
      await request(server())
        .put(admin$('terms'))
        .set(asAdmin())
        .send({ hero_badge: null, hero_title: 'New title' })
        .expect(200);
      const row = await prisma.sitePage.findUniqueOrThrow({
        where: { key: 'terms' },
      });
      expect(row).toMatchObject({
        heroTitle: 'New title',
        heroBadge: null,
        heroDescription: 'اطّلع على الشروط',
        heroColorFrom: '#112233',
      });
    });

    it('rejects a bad colour, e-mail or phone (400) and stores nothing', async () => {
      const res = await request(server())
        .put(admin$('contact'))
        .set(asAdmin())
        .send({
          hero_color_from: 'purple',
          email: 'nope',
          phone: 'call me',
          working_hours: 'x'.repeat(256),
        })
        .expect(400);
      for (const message of [
        'The hero color from format is invalid.',
        'The email must be a valid email address.',
        'The phone format is invalid.',
        'The working hours may not be greater than 255 characters.',
      ]) {
        expect(res.body.message).toContain(message);
      }
      expect(
        await prisma.sitePage.findUnique({ where: { key: 'contact' } }),
      ).toBeNull();
    });

    it('saves the contact details', async () => {
      await request(server())
        .put(admin$('contact'))
        .set(asAdmin())
        .send({
          hero_title: 'نحن هنا لنسمعك',
          email: 'Withu@info.sa',
          phone: '+966 5523598444',
          working_hours: 'الأحد الى الخميس / 10:00 ص- 06:00 م',
        })
        .expect(200);
      expect((await publicRead('contact')).body.data).toMatchObject({
        key: 'contact',
        hero_title: 'نحن هنا لنسمعك',
        email: 'Withu@info.sa',
        phone: '+966 5523598444',
        working_hours: 'الأحد الى الخميس / 10:00 ص- 06:00 م',
      });
    });
  });

  describe('items', () => {
    const ids: string[] = [];
    const positions = async () =>
      (
        await prisma.sitePageItem.findMany({
          where: { sitePage: { key: 'privacy' } },
          orderBy: { position: 'asc' },
        })
      ).map((item) => [item.title, item.position]);

    it('adds items at the end (the first one creates the page)', async () => {
      for (const title of ['A', 'B', 'C']) {
        const res = await request(server())
          .post(admin$('privacy/items'))
          .set(asAdmin())
          .send({ title, description: `${title} text` })
          .expect(200);
        expect(res.body.message).toBe('Data created successfully');
        ids.push(res.body.data.items.at(-1).id as string);
      }
      expect(await positions()).toEqual([
        ['A', 1],
        ['B', 2],
        ['C', 3],
      ]);
      const pub = (await publicRead('privacy')).body.data;
      expect(pub.items.map((item: { title: string }) => item.title)).toEqual([
        'A',
        'B',
        'C',
      ]);
      expect(pub.items[0]).toMatchObject({
        description: 'A text',
        position: 1,
      });
    });

    it('needs a title (400)', async () => {
      const res = await request(server())
        .post(admin$('privacy/items'))
        .set(asAdmin())
        .send({ title: '  ', description: 'x' })
        .expect(400);
      expect(res.body.message).toContain('The title field is required.');
    });

    it('edits an item; another page or an unknown id is 404', async () => {
      const res = await request(server())
        .put(admin$(`privacy/items/${ids[1]}`))
        .set(asAdmin())
        .send({ title: 'B2', description: '' })
        .expect(200);
      expect(res.body.data.items[1]).toMatchObject({
        id: ids[1],
        title: 'B2',
        description: null,
      });
      await request(server())
        .put(admin$(`terms/items/${ids[1]}`))
        .set(asAdmin())
        .send({ title: 'x' })
        .expect(404);
      await request(server())
        .put(admin$(`privacy/items/${MISSING}`))
        .set(asAdmin())
        .send({ title: 'x' })
        .expect(404);
      await request(server())
        .put(admin$('privacy/items/not-a-uuid'))
        .set(asAdmin())
        .send({ title: 'x' })
        .expect(404);
      expect(
        (await prisma.sitePageItem.findUniqueOrThrow({ where: { id: ids[1] } }))
          .title,
      ).toBe('B2');
    });

    it('reorders with every id once; anything else is 400', async () => {
      const res = await request(server())
        .put(admin$('privacy/items/reorder'))
        .set(asAdmin())
        .send({ ids: [ids[2], ids[0], ids[1]] })
        .expect(200);
      expect(
        res.body.data.items.map((item: { id: string }) => item.id),
      ).toEqual([ids[2], ids[0], ids[1]]);
      expect(await positions()).toEqual([
        ['C', 1],
        ['A', 2],
        ['B2', 3],
      ]);
      for (const bad of [
        [ids[0], ids[1]],
        [ids[0], ids[1], ids[1]],
        [ids[0], ids[1], ids[2], MISSING],
      ]) {
        const failed = await request(server())
          .put(admin$('privacy/items/reorder'))
          .set(asAdmin())
          .send({ ids: bad })
          .expect(400);
        expect(failed.body.message).toContain('The selected ids is invalid.');
      }
      expect(await positions()).toEqual([
        ['C', 1],
        ['A', 2],
        ['B2', 3],
      ]);
    });

    it('deletes an item and closes the gap', async () => {
      const res = await request(server())
        .delete(admin$(`privacy/items/${ids[2]}`))
        .set(asAdmin())
        .expect(200);
      expect(res.body.message).toBe('Data deleted successfully');
      expect(await positions()).toEqual([
        ['A', 1],
        ['B2', 2],
      ]);
      await request(server())
        .delete(admin$(`privacy/items/${ids[2]}`))
        .set(asAdmin())
        .expect(404);
    });

    it('answers the latest change of the page or its items as last_updated_at', async () => {
      const before = (await publicRead('privacy')).body.data;
      const page = await prisma.sitePage.findUniqueOrThrow({
        where: { key: 'privacy' },
        include: { items: true },
      });
      const latest = Math.max(
        page.updatedAt.getTime(),
        ...page.items.map((item) => item.updatedAt.getTime()),
      );
      expect(before.last_updated_at).toBe(
        new Date(latest).toISOString().replace('Z', '000Z'),
      );
      // Deleting the last clause changes no other row: the page is touched.
      await new Promise((resolve) => setTimeout(resolve, 5));
      await request(server())
        .delete(admin$(`privacy/items/${ids[1]}`))
        .set(asAdmin())
        .expect(200);
      const after = (await publicRead('privacy')).body.data;
      expect(after.items).toHaveLength(1);
      expect(after.last_updated_at > before.last_updated_at).toBe(true);
    });

    it('keeps the pages apart', async () => {
      expect((await publicRead('terms')).body.data.items).toEqual([]);
      expect((await publicRead('contact')).body.data.items).toEqual([]);
    });
  });
});
