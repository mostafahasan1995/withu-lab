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

const PREFIX = 'E2E cms ';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const png = { filename: 'b.png', contentType: 'image/png' };
const idsOf = (rows: { id: string }[]) => rows.map((row) => row.id);

describe('CMS banners, banks and lookups (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let queue: InMemoryJobQueue;
  let admin: TestActor;
  let business: TestActor;
  const server = () => app.getHttpServer();
  const asAdmin = () => ({ ...admin.headers, lang: 'en' });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    queue = app.get(JOB_QUEUE);
    admin = await createActor(app, 'admin');
    business = await createActor(app, 'business');
  });

  afterAll(async () => {
    const like = { startsWith: PREFIX };
    await prisma.banner.deleteMany({ where: { title: like } });
    await prisma.bank.deleteMany({ where: { name: like } });
    await prisma.unitCategory.deleteMany({ where: { name: like } });
    await prisma.tempData.deleteMany({ where: { key: 'UnitCategories.xx' } });
    await admin.remove();
    await business.remove();
    await app.close();
    rmSync(storageDir, { recursive: true, force: true });
  });

  describe('lookups', () => {
    it('serves categories and config data without a token', async () => {
      await prisma.unitCategory.create({
        data: { name: `${PREFIX}cat`, sortNumber: 1 },
      });
      const categories = await request(server())
        .get('/api/v1/Category')
        .expect(200);
      expect(categories.body.message).toBe('Data displayed successfully');
      expect(categories.body.data[0]).not.toHaveProperty('created_at');

      const config = await request(server())
        .get('/api/v1/configData')
        .expect(200);
      expect(config.body.message).toBe('ok');
      expect(Object.keys(config.body.data)).toEqual([
        'categories',
        'types',
        'features',
        'cities',
      ]);
    });

    it('reads translated rows from temp_data and falls back to the tables', async () => {
      await prisma.tempData.create({
        data: {
          key: 'UnitCategories.xx',
          data: [
            { id: 'a', name: 'second', sort_number: 2 },
            { id: 'b', name: 'first', sort_number: 1 },
          ],
        },
      });
      const translated = await request(server())
        .get('/api/v1/translatedConfig')
        .set('lang', 'xx')
        .set('MonetaryUnit', 'USD')
        .expect(200);
      const names = (translated.body.data.categories as { name: string }[]).map(
        (c) => c.name,
      );
      expect(names).toEqual(['first', 'second']);
      expect(translated.body.data).toHaveProperty('exchange_monetary_unit');

      const fallback = await request(server())
        .get('/api/v1/business/translatedConfig')
        .set('lang', 'en')
        .expect(200);
      expect(Array.isArray(fallback.body.data.types)).toBe(true);
      expect(fallback.body.data).toHaveProperty('main_info');
    });
  });

  describe('banners', () => {
    let id: string;

    it('protects the admin routes but not the active list', async () => {
      await request(server()).get('/api/v1/admin/Banner/index').expect(401);
      await request(server())
        .get('/api/v1/admin/Banner/index')
        .set(business.headers)
        .expect(401);
      await request(server()).get('/api/v1/Banner/active').expect(200);
    });

    it('reports the first error of each field (400)', async () => {
      const res = await request(server())
        .post('/api/v1/admin/Banner/add')
        .set(asAdmin())
        .send({ link: 'nope', num_slider: 3 })
        .expect(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe(
        [
          'The title field is required.',
          'The description field is required.',
          'The name button field is required.',
          'The link format is invalid.',
          'The selected num slider is invalid.',
        ].join(' \n '),
      );
      const noImage = await request(server())
        .post('/api/v1/admin/Banner/add')
        .set(asAdmin())
        .field({
          title: `${PREFIX}x`,
          description: 'd',
          name_button: 'go',
          link: 'https://x.test',
          num_slider: '1',
        })
        .expect(400);
      expect(noImage.body.message).toBe('The image field is required.');
    });

    it('creates a banner, stores the image and queues the translation', async () => {
      queue.jobs.length = 0;
      const res = await request(server())
        .post('/api/v1/admin/Banner/add')
        .set(asAdmin())
        .field({
          title: `${PREFIX}one`,
          description: 'desc',
          name_button: 'go',
          link: 'https://x.test/a',
          num_slider: '2',
        })
        .attach('image', PNG, png)
        .expect(201);
      expect(res.body.message).toBe('Data created successfully');
      id = res.body.data.id as string;
      expect(res.body.data).toMatchObject({
        title: `${PREFIX}one`,
        status: 'active',
        num_slider: 2,
        translated_data: null,
      });
      expect(res.body.data).not.toHaveProperty('created_at');
      expect(res.body.data.image).toMatch(/^images\/Banner\/b_\d{14}_.*\.png$/);
      expect(existsSync(join(storageDir, res.body.data.image))).toBe(true);
      expect(queue.jobs).toEqual([
        { queue: 'translation', name: 'content', data: { key: 'Banners', id } },
      ]);
    });

    it('lists, searches and shows active banners publicly', async () => {
      const list = await request(server())
        .get('/api/v1/admin/Banner/index')
        .set(asAdmin())
        .query({ search: PREFIX, per_page: 5 })
        .expect(200);
      expect(list.body.data).toMatchObject({ per_page: 5, total: 1 });
      const active = await request(server())
        .get('/api/v1/Banner/active')
        .expect(200);
      expect(idsOf(active.body.data)).toContain(id);
    });

    it('updates fields and replaces the image', async () => {
      const before = await prisma.banner.findUniqueOrThrow({ where: { id } });
      const res = await request(server())
        .put(`/api/v1/admin/Banner/update/${id}`)
        .set(asAdmin())
        .field({ title: `${PREFIX}two`, status: 'inactive' })
        .attach('image', PNG, { filename: 'n.png', contentType: 'image/png' })
        .expect(200);
      expect(res.body.message).toBe('Update data successfully');
      expect(res.body.data).toMatchObject({
        title: `${PREFIX}two`,
        status: 'inactive',
      });
      expect(existsSync(join(storageDir, before.image))).toBe(false);
      const active = await request(server())
        .get('/api/v1/Banner/active')
        .expect(200);
      expect(idsOf(active.body.data)).not.toContain(id);
      await request(server())
        .put(`/api/v1/admin/Banner/update/${id}`)
        .set(asAdmin())
        .send({ status: 'weird' })
        .expect(400);
    });

    it('deletes a banner and answers 404 afterwards', async () => {
      const res = await request(server())
        .delete(`/api/v1/admin/Banner/delete/${id}`)
        .set(asAdmin())
        .expect(200);
      expect(res.body).toMatchObject({
        success: true,
        message: 'Data deleted successfully',
      });
      const again = await request(server())
        .delete(`/api/v1/admin/Banner/delete/${id}`)
        .set(asAdmin())
        .expect(404);
      expect(again.body).toEqual({ success: false, message: 'not found data' });
      await request(server())
        .put('/api/v1/admin/Banner/update/not-a-uuid')
        .set(asAdmin())
        .send({})
        .expect(404);
    });
  });

  describe('banner display order', () => {
    const ids: string[] = [];
    // Keys of a `Banner/active` row before the display order existed: the site and the
    // mobile app read this shape, so it must not change.
    const PUBLIC_KEYS = [
      'description',
      'id',
      'image',
      'link',
      'name_button',
      'num_slider',
      'status',
      'title',
      'translate_file_path',
      'translated_data',
      'unique_id',
    ];
    const addBanner = (title: string, image = PNG) =>
      request(server())
        .post('/api/v1/admin/Banner/add')
        .set(asAdmin())
        .field({
          title: `${PREFIX}${title}`,
          description: 'desc',
          name_button: 'go',
          link: 'https://x.test/o',
          num_slider: '1',
        })
        .attach('image', image, png);
    const mine = (rows: { id: string }[]) =>
      idsOf(rows).filter((id) => ids.includes(id));
    const activeIds = async () =>
      mine(
        (await request(server()).get('/api/v1/Banner/active').expect(200)).body
          .data,
      );
    const sorts = async () =>
      (
        await prisma.banner.findMany({
          where: { id: { in: ids } },
          orderBy: { sort: 'asc' },
          select: { id: true, sort: true },
        })
      ).map((row) => [row.id, row.sort]);

    it('puts each new banner last and takes images of up to 10 MB', async () => {
      // 3 MB: over the old 2 MB limit, under the design's 10 MB.
      const big = Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)]);
      for (const [title, image] of [
        ['A', PNG],
        ['B', big],
        ['C', PNG],
      ] as const) {
        const res = await addBanner(title, image).expect(201);
        ids.push(res.body.data.id as string);
      }
      const rows = await prisma.banner.findMany({
        where: { id: { in: ids } },
      });
      const sortOf = (id: string) =>
        rows.find((row) => row.id === id)?.sort ?? -1;
      expect(sortOf(ids[1])).toBe(sortOf(ids[0]) + 1);
      expect(sortOf(ids[2])).toBe(sortOf(ids[1]) + 1);
      expect(await activeIds()).toEqual(ids);

      const list = await request(server())
        .get('/api/v1/admin/Banner/index')
        .set(asAdmin())
        .query({ search: `${PREFIX}`, per_page: 100 })
        .expect(200);
      expect(mine(list.body.data.data)).toEqual(ids);
      expect(list.body.data.data[0]).toHaveProperty('sort');
    });

    it('keeps the public row shape', async () => {
      const active = await request(server())
        .get('/api/v1/Banner/active')
        .expect(200);
      const row = (active.body.data as { id: string }[]).find(
        (banner) => banner.id === ids[0],
      );
      expect(Object.keys(row ?? {}).sort()).toEqual(PUBLIC_KEYS);
    });

    it('saves a drag and drop order for the admin list and the public one', async () => {
      await request(server())
        .post('/api/v1/admin/Banner/updateRanking')
        .send({ ids: [ids[2], ids[0], ids[1]] })
        .expect(401);
      await request(server())
        .post('/api/v1/admin/Banner/updateRanking')
        .set(business.headers)
        .send({ ids: [ids[2], ids[0], ids[1]] })
        .expect(401);

      const res = await request(server())
        .post('/api/v1/admin/Banner/updateRanking')
        .set(asAdmin())
        .send({ ids: [ids[2], ids[0], ids[1]] })
        .expect(200);
      expect(res.body.message).toBe('Update data successfully');
      // The moved banners come first, then any banner the list did not have.
      expect(idsOf(res.body.data).slice(0, 3)).toEqual([
        ids[2],
        ids[0],
        ids[1],
      ]);
      expect(await sorts()).toEqual([
        [ids[2], 1],
        [ids[0], 2],
        [ids[1], 3],
      ]);
      expect(await activeIds()).toEqual([ids[2], ids[0], ids[1]]);
      const list = await request(server())
        .get('/api/v1/admin/Banner/index')
        .set(asAdmin())
        .query({ per_page: 100 })
        .expect(200);
      expect(mine(list.body.data.data)).toEqual([ids[2], ids[0], ids[1]]);
    });

    it('validates the ids (400)', async () => {
      const missing = await request(server())
        .post('/api/v1/admin/Banner/updateRanking')
        .set(asAdmin())
        .send({})
        .expect(400);
      expect(missing.body.message).toBe('The ids field is required.');
      const twice = await request(server())
        .post('/api/v1/admin/Banner/updateRanking')
        .set(asAdmin())
        .send({ ids: [ids[0], ids[0]] })
        .expect(400);
      expect(twice.body.message).toBe('The selected ids is invalid.');
      for (const unknown of ['9d2e313c-0000-4000-8000-000000000000', 'nope']) {
        const res = await request(server())
          .post('/api/v1/admin/Banner/updateRanking')
          .set(asAdmin())
          .send({ ids: [ids[0], unknown] })
          .expect(400);
        expect(res.body.message).toBe('The selected ids is invalid.');
      }
      expect(await activeIds()).toEqual([ids[2], ids[0], ids[1]]);
    });

    it('closes the gap of a deleted banner', async () => {
      await request(server())
        .delete(`/api/v1/admin/Banner/delete/${ids[0]}`)
        .set(asAdmin())
        .expect(200);
      ids.splice(0, 1);
      expect(await sorts()).toEqual([
        [ids[1], 1],
        [ids[0], 2],
      ]);
      expect(await activeIds()).toEqual([ids[1], ids[0]]);
    });
  });

  describe('banner titles with the orange words and a line break', () => {
    // The site paints the words between stars orange (stars hidden) and breaks the title where
    // the admin did; the stored title keeps both, the admin search reads it as the site shows it.
    const title = `${PREFIX}مكانك المفضل\nقد يكون *أقرب مما تتخيل.*`;
    let id = '';
    const search = async (text: string) =>
      idsOf(
        (
          await request(server())
            .get('/api/v1/admin/Banner/index')
            .set(asAdmin())
            .query({ search: text, per_page: 100 })
            .expect(200)
        ).body.data.data,
      );

    beforeAll(async () => {
      const res = await request(server())
        .post('/api/v1/admin/Banner/add')
        .set(asAdmin())
        .field({
          // A browser's multipart form sends the line break as CRLF.
          title: title.replace('\n', '\r\n'),
          description: 'desc',
          name_button: 'عرض الاقامات',
          link: 'https://x.test/stays',
          num_slider: '2',
        })
        .attach('image', PNG, png)
        .expect(201);
      id = res.body.data.id as string;
    });

    afterAll(async () => {
      await prisma.banner.deleteMany({ where: { id } });
    });

    it('stores the title with a \\n line break and serves it to the site', async () => {
      expect(
        (await prisma.banner.findUniqueOrThrow({ where: { id } })).title,
      ).toBe(title);
      const active = await request(server())
        .get('/api/v1/Banner/active')
        .expect(200);
      expect(
        (active.body.data as { id: string }[]).find((row) => row.id === id),
      ).toMatchObject({ title, num_slider: 2, name_button: 'عرض الاقامات' });
    });

    it('keeps \\n line breaks on update too', async () => {
      await request(server())
        .put(`/api/v1/admin/Banner/update/${id}`)
        .set(asAdmin())
        .field({ title: title.replace('\n', '\r\n'), description: 'a\r\nb' })
        .expect(200);
      expect(
        await prisma.banner.findUniqueOrThrow({ where: { id } }),
      ).toMatchObject({ title, description: 'a\nb' });
    });

    it('finds it by the text the site shows: no stars, the line break a space', async () => {
      expect(await search('يكون أقرب مما')).toEqual([id]);
      expect(await search('المفضل قد يكون')).toEqual([id]);
      expect(await search('  المفضل   قد ')).toEqual([id]);
      expect(await search('*أقرب مما تتخيل.*')).toEqual([id]);
      expect(await search('E2E CMS مكانك')).toEqual([id]);
      expect(await search('تتخيل.* x')).toEqual([]);
      // Only stars and spaces: no filter.
      expect(await search('** ')).toContain(id);
    });
  });

  describe('banks', () => {
    it('requires the right actor', async () => {
      await request(server()).get('/api/v1/business/bank').expect(401);
      await request(server())
        .get('/api/v1/admin/bank')
        .set(business.headers)
        .expect(401);
      await request(server())
        .get('/api/v1/business/bank')
        .set(business.headers)
        .expect(200);
    });

    it('validates name and image (400)', async () => {
      const res = await request(server())
        .post('/api/v1/admin/bank')
        .set(asAdmin())
        .send({})
        .expect(400);
      expect(res.body.message).toBe('The name field is required.');
      const noImage = await request(server())
        .post('/api/v1/admin/bank')
        .set(asAdmin())
        .field({ name: `${PREFIX}bank` })
        .expect(400);
      expect(noImage.body.message).toBe('The image field is required.');
    });

    it('creates, lists, updates and deletes a bank', async () => {
      const created = await request(server())
        .post('/api/v1/admin/bank')
        .set(asAdmin())
        .field({ name: `${PREFIX}bank` })
        .attach('image', PNG, png)
        .expect(201);
      const id = created.body.data.id as string;
      expect(created.body.data.image).toMatch(/^images\/Bank\//);
      expect(created.body.data).toHaveProperty('created_at');

      const list = await request(server())
        .get('/api/v1/business/bank')
        .set(business.headers)
        .query({ search: PREFIX })
        .expect(200);
      expect(list.body.data.total).toBe(1);

      const updated = await request(server())
        .put(`/api/v1/admin/bank/${id}`)
        .set(asAdmin())
        .field({ name: `${PREFIX}bank 2` })
        .attach('image', PNG, png)
        .expect(200);
      expect(updated.body.data.name).toBe(`${PREFIX}bank 2`);
      expect(existsSync(join(storageDir, created.body.data.image))).toBe(false);

      await request(server())
        .delete(`/api/v1/admin/bank/delete/${id}`)
        .set(asAdmin())
        .expect(200);
      const missing = await request(server())
        .delete(`/api/v1/admin/bank/delete/${id}`)
        .set(asAdmin())
        .expect(404);
      expect(missing.body.message).toBe('not found data');
    });
  });
});
