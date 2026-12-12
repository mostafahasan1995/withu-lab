import { storageDir } from '../infra/storage-env';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { InMemoryJobQueue } from '../../src/infra/queue/in-memory-job-queue';
import { JOB_QUEUE } from '../../src/infra/queue/job-queue';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';
import { createActor, TestActor } from './actors';

const PREFIX = 'E2E content ';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const png = (filename: string) => ({ filename, contentType: 'image/png' });
const pageBody = (name: string) => ({
  name: `${PREFIX}${name}`,
  title: 'Title',
  sub_title: 'Sub',
  status: 'active',
  body: 'Body',
  serial_number: 1,
  meta_keywords: 'a,b',
  meta_description: 'desc',
});

describe('CMS pages, menus and footer (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let queue: InMemoryJobQueue;
  let admin: TestActor;
  const server = () => app.getHttpServer();
  const asAdmin = () => ({ ...admin.headers, lang: 'en' });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    queue = app.get(JOB_QUEUE);
    admin = await createActor(app, 'admin');
  });

  afterAll(async () => {
    await prisma.footer.deleteMany({
      where: { copyright: { startsWith: PREFIX } },
    });
    await prisma.menu.deleteMany({ where: { text: { startsWith: PREFIX } } });
    await prisma.page.deleteMany({ where: { name: { startsWith: PREFIX } } });
    await admin.remove();
    await app.close();
    rmSync(storageDir, { recursive: true, force: true });
  });

  describe('pages', () => {
    let id: string;

    it('requires an admin for the management routes', async () => {
      await request(server()).get('/api/v1/admin/settings/page').expect(401);
      await request(server())
        .post('/api/v1/admin/settings/page')
        .send(pageBody('x'))
        .expect(401);
    });

    it('reports missing fields (400)', async () => {
      const res = await request(server())
        .post('/api/v1/admin/settings/page')
        .set(asAdmin())
        .send({ status: 'active' })
        .expect(400);
      expect(res.body.message).toContain('The name field is required.');
      expect(res.body.message).toContain(
        'The serial number field is required.',
      );
    });

    it('creates a page with status 200 and queues the table translation', async () => {
      queue.jobs.length = 0;
      const res = await request(server())
        .post('/api/v1/admin/settings/page')
        .set(asAdmin())
        .send(pageBody('terms'))
        .expect(200);
      expect(res.body.message).toBe('ok');
      id = res.body.data.id as string;
      expect(res.body.data).toMatchObject({
        sub_title: 'Sub',
        translated_data: null,
      });
      expect(queue.jobs).toEqual([
        { queue: 'translation', name: 'constants', data: { key: 'Pages' } },
      ]);
    });

    it('shows a page publicly and rejects an unknown id (400)', async () => {
      const res = await request(server())
        .get(`/api/v1/settings/page/show/${id}`)
        .expect(200);
      expect(res.body.message).toBe('Data displayed successfully');
      expect(res.body.data.id).toBe(id);
      const missing = await request(server())
        .get('/api/v1/settings/page/show/9d2e313c-0000-4000-8000-000000000000')
        .set('lang', 'en')
        .expect(400);
      expect(missing.body.message).toBe('The selected id is invalid.');
    });

    it('updates (data is the row count), lists all rows as an array', async () => {
      const res = await request(server())
        .put(`/api/v1/admin/settings/page/${id}`)
        .set(asAdmin())
        .send({ ...pageBody('terms'), title: 'New title' })
        .expect(200);
      expect(res.body).toEqual({ success: true, message: 'ok', data: 1 });
      const list = await request(server())
        .get('/api/v1/admin/settings/page')
        .set(asAdmin())
        .expect(200);
      expect(Array.isArray(list.body.data)).toBe(true);
      expect(
        list.body.data.find((p: { id: string }) => p.id === id).title,
      ).toBe('New title');
    });

    it('deletes a page and closes the position gap of its menus', async () => {
      const page = await prisma.page.findUniqueOrThrow({ where: { id } });
      const a = await prisma.menu.create({
        data: { type: 'ordinary', position: 1, text: `${PREFIX}a`, pageId: id },
      });
      const b = await prisma.menu.create({
        data: { type: 'ordinary', position: 2, text: `${PREFIX}b` },
      });
      const res = await request(server())
        .delete(`/api/v1/admin/settings/page/destroy/${id}`)
        .set(asAdmin())
        .expect(200);
      expect(res.body).toEqual({ success: true, message: 'ok', data: true });
      expect(await prisma.menu.findUnique({ where: { id: a.id } })).toBeNull();
      expect(
        (await prisma.menu.findUniqueOrThrow({ where: { id: b.id } })).position,
      ).toBe(1);
      expect(page.name).toContain(PREFIX);
      await request(server())
        .delete(`/api/v1/admin/settings/page/destroy/${id}`)
        .set(asAdmin())
        .expect(400);
    });
  });

  describe('menus', () => {
    const ids: string[] = [];

    it('validates the type and the add body (400)', async () => {
      const type = await request(server())
        .get('/api/v1/settings/menu/index/other')
        .set('lang', 'en')
        .expect(400);
      expect(type.body.message).toBe('The selected type is invalid.');
      const res = await request(server())
        .post('/api/v1/admin/settings/menu/add')
        .set(asAdmin())
        .send({ type: 'business' })
        .expect(400);
      expect(res.body.message).toBe(
        [
          'The text field is required.',
          'The url field is required.',
          'The target field is required.',
        ].join(' \n '),
      );
    });

    it('adds menus at the end of the root list (201) and from a page', async () => {
      const one = await request(server())
        .post('/api/v1/admin/settings/menu/add')
        .set(asAdmin())
        .send({
          type: 'business',
          text: `${PREFIX}one`,
          url: 'https://a.test',
          target: 'blank',
        })
        .expect(201);
      expect(one.body.message).toBe('Data created successfully');
      expect(one.body.data).toMatchObject({
        position: 1,
        page: 0,
        target: 'blank',
      });
      expect(one.body.data).not.toHaveProperty('created_at');
      ids.push(one.body.data.id as string);

      const page = await prisma.page.create({
        data: { name: `${PREFIX}linked`, status: 'active' },
      });
      const two = await request(server())
        .post('/api/v1/admin/settings/menu/add')
        .set(asAdmin())
        .send({ type: 'business', idPage: page.id })
        .expect(201);
      expect(two.body.data).toMatchObject({
        position: 2,
        page: 1,
        text: `${PREFIX}linked`,
        url: `settings/page/show/${page.id}`,
      });
      ids.push(two.body.data.id as string);
    });

    it('updates, reorders into a tree and serves it publicly', async () => {
      const update = await request(server())
        .post(`/api/v1/admin/settings/menu/update/${ids[0]}`)
        .set(asAdmin())
        .send({ text: `${PREFIX}one!` })
        .expect(200);
      expect(update.body.message).toBe('Update data successfully');
      expect(update.body.data.text).toBe(`${PREFIX}one!`);

      const rank = await request(server())
        .post('/api/v1/admin/settings/menu/updateRanking')
        .set(asAdmin())
        .send({ menu: [{ id: ids[1], parent_id: ids[0], position: 1 }] })
        .expect(200);
      expect(rank.body).toEqual({
        success: true,
        message: 'Data displayed successfully',
        data: true,
      });

      const tree = await request(server())
        .get('/api/v1/settings/menu/index/business')
        .expect(200);
      const root = (
        tree.body.data as { id: string; children: { id: string }[] }[]
      ).find((node) => node.id === ids[0]);
      expect(root?.children.map((c) => c.id)).toEqual([ids[1]]);
      const adminTree = await request(server())
        .get('/api/v1/admin/settings/menu/index/business')
        .set(asAdmin())
        .expect(200);
      expect(adminTree.body.data.length).toBeGreaterThan(0);

      await request(server())
        .post('/api/v1/admin/settings/menu/updateRanking')
        .set(asAdmin())
        .send({ menu: [{ id: ids[0], position: 0 }] })
        .expect(400);
    });

    it('deletes a menu with its children and validates the id (400)', async () => {
      const res = await request(server())
        .delete(`/api/v1/admin/settings/menu/delete/${ids[0]}`)
        .set(asAdmin())
        .expect(200);
      expect(res.body).toEqual({
        success: true,
        message: 'Data deleted successfully',
        data: true,
      });
      expect(await prisma.menu.count({ where: { id: { in: ids } } })).toBe(0);
      await request(server())
        .delete(`/api/v1/admin/settings/menu/delete/${ids[0]}`)
        .set(asAdmin())
        .expect(400);
    });
  });

  describe('footer', () => {
    let footerId: string;

    beforeAll(async () => {
      footerId = (
        await prisma.footer.create({
          data: { copyright: `${PREFIX}copy`, introduction: 'intro' },
        })
      ).id;
    });

    it('serves the footer publicly with groups and items', async () => {
      const res = await request(server())
        .get('/api/v1/settings/footer/index')
        .expect(200);
      expect(res.body.message).toBe('Data displayed successfully');
      const footer = (res.body.data as { id: string }[]).find(
        (f) => f.id === footerId,
      );
      expect(footer).toMatchObject({ groups: [], social_medias: [] });
      await request(server())
        .get('/api/v1/admin/settings/footer/index')
        .expect(401);
    });

    it('validates the nested form (400) and unknown ids', async () => {
      const res = await request(server())
        .post('/api/v1/admin/settings/footer/crud')
        .set(asAdmin())
        .send({
          id: footerId,
          social_media: [{ operation: 'create' }],
          groups: [{ operation: 'update' }],
        })
        .expect(400);
      expect(res.body.message).toContain(
        'The social media.0.icon field is required.',
      );
      expect(res.body.message).toContain('The groups.0.id field is required.');
      const unknown = await request(server())
        .post('/api/v1/admin/settings/footer/crud')
        .set(asAdmin())
        .send({ id: '9d2e313c-0000-4000-8000-000000000000' })
        .expect(400);
      expect(unknown.body.message).toBe('The selected id is invalid.');
    });

    it('creates icons, groups and items in one call and updates them', async () => {
      queue.jobs.length = 0;
      const created = await request(server())
        .post('/api/v1/admin/settings/footer/crud')
        .set(asAdmin())
        .field('id', footerId)
        .field('introduction', 'new intro')
        .field('social_media[0][operation]', 'create')
        .field('social_media[0][url]', 'https://x.test/me')
        .attach('social_media[0][icon]', PNG, png('s.png'))
        .field('groups[0][operation]', 'create')
        .field('groups[0][name]', 'Company')
        .field('groups[0][items][0][operation]', 'create')
        .field('groups[0][items][0][content]', 'About')
        .field('groups[0][items][0][url]', 'https://x.test/about')
        .field('groups[0][items][0][sort]', '1')
        .attach('groups[0][items][0][icon]', PNG, png('i.png'))
        .attach('logo', PNG, png('l.png'))
        .expect(200);
      expect(created.body).toEqual({
        success: true,
        message: 'ok',
        data: true,
      });
      expect(
        queue.jobs.map((j) => (j.data as { key: string }).key).sort(),
      ).toEqual(['FooterGroups', 'FooterItems', 'Footers']);

      const footer = await prisma.footer.findUniqueOrThrow({
        where: { id: footerId },
        include: { socialMedia: true, groups: { include: { items: true } } },
      });
      expect(footer).toMatchObject({ introduction: 'new intro' });
      expect(existsSync(join(storageDir, footer.logo as string))).toBe(true);
      expect(footer.socialMedia[0].icon).toMatch(
        /^images\/SettingsSection\/Footer\//,
      );
      const group = footer.groups[0];
      const item = group.items[0];
      expect(item).toMatchObject({ content: 'About', sort: 1, page: 0 });

      const page = await prisma.page.create({
        data: { name: `${PREFIX}foot page`, status: 'active' },
      });
      await request(server())
        .post('/api/v1/admin/settings/footer/crud')
        .set(asAdmin())
        .send({
          id: footerId,
          groups: [
            {
              operation: 'update',
              id: group.id,
              name: 'Renamed',
              items: [
                { operation: 'delete', id: item.id },
                { operation: 'create', page_id: page.id, sort: 1 },
              ],
            },
          ],
        })
        .expect(200);
      const read = await request(server())
        .get('/api/v1/settings/footer/index')
        .expect(200);
      const out = (
        read.body.data as {
          id: string;
          groups: { name: string; items: Record<string, unknown>[] }[];
        }[]
      ).find((f) => f.id === footerId);
      expect(out?.groups[0].name).toBe('Renamed');
      expect(out?.groups[0].items).toHaveLength(1);
      expect(out?.groups[0].items[0]).toMatchObject({
        content: `${PREFIX}foot page`,
        url: `settings/page/show/${page.id}`,
        page: 1,
      });
      expect(existsSync(join(storageDir, item.icon as string))).toBe(false);

      await request(server())
        .post('/api/v1/admin/settings/footer/crud')
        .set(asAdmin())
        .send({
          id: footerId,
          groups: [{ operation: 'delete', id: group.id }],
          social_media: [{ operation: 'delete', id: footer.socialMedia[0].id }],
        })
        .expect(200);
      expect(await prisma.item.count({ where: { groupId: group.id } })).toBe(0);
      expect(await prisma.socialMedia.count({ where: { footerId } })).toBe(0);
      await prisma.page.deleteMany({ where: { name: { startsWith: PREFIX } } });
    });

    it('names social links, changes and removes the logo', async () => {
      const created = await request(server())
        .post('/api/v1/admin/settings/footer/crud')
        .set(asAdmin())
        .field('id', footerId)
        .field('social_media[0][operation]', 'create')
        .field('social_media[0][name]', 'Facebook')
        .field('social_media[0][url]', 'https://facebook.test/withu')
        .attach('social_media[0][icon]', PNG, png('f.png'))
        .attach('logo', PNG, png('logo.png'))
        .expect(200);
      expect(created.body.data).toBe(true);
      const social = await prisma.socialMedia.findFirstOrThrow({
        where: { footerId },
      });
      expect(social).toMatchObject({
        name: 'Facebook',
        url: 'https://facebook.test/withu',
      });
      const read = await request(server())
        .get('/api/v1/settings/footer/index')
        .expect(200);
      const out = (
        read.body.data as {
          id: string;
          logo: string;
          social_medias: Record<string, unknown>[];
        }[]
      ).find((f) => f.id === footerId);
      expect(out?.social_medias).toEqual([
        expect.objectContaining({ id: social.id, name: 'Facebook' }),
      ]);

      // Rename only: the url and the icon stay.
      await request(server())
        .post('/api/v1/admin/settings/footer/crud')
        .set(asAdmin())
        .send({
          id: footerId,
          social_media: [
            { operation: 'update', id: social.id, name: 'Instagram' },
          ],
        })
        .expect(200);
      expect(
        await prisma.socialMedia.findUniqueOrThrow({
          where: { id: social.id },
        }),
      ).toMatchObject({
        name: 'Instagram',
        url: 'https://facebook.test/withu',
        icon: social.icon,
      });

      const { logo } = await prisma.footer.findUniqueOrThrow({
        where: { id: footerId },
      });
      expect(existsSync(join(storageDir, logo as string))).toBe(true);
      await request(server())
        .post('/api/v1/admin/settings/footer/crud')
        .set(asAdmin())
        .send({ id: footerId, remove_logo: true })
        .expect(200);
      const after = await prisma.footer.findUniqueOrThrow({
        where: { id: footerId },
      });
      expect(after.logo).toBeNull();
      expect(after.introduction).toBe('new intro');
      expect(existsSync(join(storageDir, logo as string))).toBe(false);
      const bad = await request(server())
        .post('/api/v1/admin/settings/footer/crud')
        .set(asAdmin())
        .send({ id: footerId, remove_logo: 'maybe' })
        .expect(400);
      expect(bad.body.message).toBe(
        'The remove logo field must be true or false.',
      );

      await request(server())
        .post('/api/v1/admin/settings/footer/crud')
        .set(asAdmin())
        .send({
          id: footerId,
          social_media: [{ operation: 'delete', id: social.id }],
        })
        .expect(200);
      expect(await prisma.socialMedia.count({ where: { footerId } })).toBe(0);
      expect(existsSync(join(storageDir, social.icon))).toBe(false);
    });

    it('edits the newest footer without an id, and makes the first one', async () => {
      const newest = await prisma.footer.create({
        data: { copyright: `${PREFIX}newest`, introduction: 'old' },
      });
      await request(server())
        .post('/api/v1/admin/settings/footer/crud')
        .set(asAdmin())
        .send({ introduction: 'from the admin page' })
        .expect(200);
      expect(
        await prisma.footer.findUniqueOrThrow({ where: { id: newest.id } }),
      ).toMatchObject({ introduction: 'from the admin page' });
      expect(
        await prisma.footer.findUniqueOrThrow({ where: { id: footerId } }),
      ).toMatchObject({ introduction: 'new intro' });

      // A database without a footer (a new install): the first save makes it.
      await prisma.footer.deleteMany({});
      await request(server())
        .post('/api/v1/admin/settings/footer/crud')
        .set(asAdmin())
        .field('introduction', 'first footer')
        .field('social_media[0][operation]', 'create')
        .field('social_media[0][name]', 'X')
        .field('social_media[0][url]', 'https://x.test/withu')
        .attach('social_media[0][icon]', PNG, png('x.png'))
        .expect(200);
      const footers = await prisma.footer.findMany({
        include: { socialMedia: true },
      });
      expect(footers).toHaveLength(1);
      expect(footers[0]).toMatchObject({ introduction: 'first footer' });
      expect(footers[0].socialMedia).toEqual([
        expect.objectContaining({ name: 'X', url: 'https://x.test/withu' }),
      ]);
      const read = await request(server())
        .get('/api/v1/settings/footer/index')
        .expect(200);
      expect(read.body.data[0]).toMatchObject({
        id: footers[0].id,
        introduction: 'first footer',
      });
      await prisma.footer.deleteMany({ where: { id: footers[0].id } });
    });
  });
});
