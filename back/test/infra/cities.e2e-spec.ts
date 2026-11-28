import { NestExpressApplication } from '@nestjs/platform-express';
import { storageDir } from './storage-env';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { InMemoryJobQueue } from '../../src/infra/queue/in-memory-job-queue';
import { JOB_QUEUE } from '../../src/infra/queue/job-queue';
import { TranslationSources } from '../../src/infra/translation/translation-sources';
import { createTestApp } from '../create-test-app';
import { createActor } from './actor-headers';

let ADMIN: Record<string, string>;
let removeActor: () => Promise<void>;
const PREFIX = 'E2E city ';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const body = (name: string) => ({
  name: `${PREFIX}${name}`,
  center_latitude: '24.7',
  center_longitude: '46.7',
  southwest_latitude: '24.5',
  northeast_latitude: '24.9',
  southwest_longitude: '46.5',
  northeast_longitude: '46.9',
});

describe('Cities (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let queue: InMemoryJobQueue;

  beforeAll(async () => {
    app = await createTestApp();
    const actor = await createActor(app, 'admin');
    ADMIN = { ...actor.headers, lang: 'en' };
    removeActor = actor.remove;
    prisma = app.get(PrismaService);
    queue = app.get(JOB_QUEUE);
  });

  afterAll(async () => {
    await removeActor();
    await prisma.city.deleteMany({ where: { name: { startsWith: PREFIX } } });
    await app.close();
    rmSync(storageDir, { recursive: true, force: true });
  });

  const server = () => app.getHttpServer();

  it('protects the admin routes but not the public ones', async () => {
    await request(server()).get('/api/v1/admin/cities').expect(401);
    await request(server()).post('/api/v1/admin/cities').expect(401);
    await request(server()).get('/api/v1/public/cities').expect(200);
  });

  it('creates a city with an image and queues the translation', async () => {
    queue.jobs.length = 0;

    const res = await request(server())
      .post('/api/v1/admin/cities')
      .set(ADMIN)
      .field(body('Riyadh'))
      .attach('image', PNG, { filename: 'c.png', contentType: 'image/png' })
      .expect(200);

    expect(res.body.message).toBe('successfully');
    expect(res.body.data).toMatchObject({
      name: `${PREFIX}Riyadh`,
      center_latitude: '24.7',
      sort_number: 999,
    });
    expect(res.body.data.image).toMatch(/^images\/City\/c_\d{14}_.*\.png$/);
    expect(existsSync(join(storageDir, res.body.data.image))).toBe(true);
    expect(res.body.data.created_at).toMatch(/^\d{4}-.*\.\d{6}Z$/);
    expect(queue.jobs).toEqual([
      { queue: 'translation', name: 'constants', data: { key: 'Cities' } },
    ]);
  });

  it('reports every missing field (400)', async () => {
    const res = await request(server())
      .post('/api/v1/admin/cities')
      .set(ADMIN)
      .send({})
      .expect(400);

    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe(
      [
        'The name field is required.',
        'The center latitude field is required.',
        'The center longitude field is required.',
        'The southwest latitude field is required.',
        'The northeast latitude field is required.',
        'The southwest longitude field is required.',
        'The northeast longitude field is required.',
      ].join(' \n '),
    );
  });

  it('refuses an image that is not jpeg, png or gif (400)', async () => {
    const res = await request(server())
      .post('/api/v1/admin/cities')
      .set(ADMIN)
      .field(body('Bad'))
      .attach('image', Buffer.from('x'), {
        filename: 'c.txt',
        contentType: 'text/plain',
      })
      .expect(400);

    expect(res.body.message).toBe(
      'The image must be a file of type: jpeg, png, jpg, gif.',
    );
  });

  it('lists, searches and shows cities', async () => {
    await request(server())
      .post('/api/v1/admin/cities')
      .set(ADMIN)
      .send(body('Jeddah'))
      .expect(200);

    const list = await request(server())
      .get('/api/v1/public/cities')
      .query({ search: PREFIX, per_page: 1 })
      .expect(200);
    expect(list.body.message).toBe('ok');
    expect(list.body.data).toMatchObject({
      current_page: 1,
      per_page: 1,
      total: 2,
      last_page: 2,
    });
    expect(list.body.data.data).toHaveLength(1);

    const found = await request(server())
      .get('/api/v1/admin/cities')
      .set(ADMIN)
      .query({ search: 'jedd', per_page: 0 })
      .expect(200);
    expect(found.body.data.map((c: { name: string }) => c.name)).toEqual([
      `${PREFIX}Jeddah`,
    ]);

    const id = found.body.data[0].id as string;
    const one = await request(server()).get(`/api/v1/public/cities/${id}`);
    expect(one.body.data.id).toBe(id);
    expect(one.body.message).toBe('تم نجاح العملية');
  });

  it('shows null for an unknown or malformed id', async () => {
    const unknown = await request(server())
      .get('/api/v1/public/cities/9d2e313c-0000-4000-8000-000000000000')
      .expect(200);
    expect(unknown.body.data).toBeNull();
    const bad = await request(server())
      .get('/api/v1/public/cities/abc')
      .expect(200);
    expect(bad.body.data).toBeNull();
  });

  it('updates a city and replaces its image', async () => {
    const created = await request(server())
      .post('/api/v1/admin/cities')
      .set(ADMIN)
      .field(body('Dammam'))
      .attach('image', PNG, { filename: 'old.png', contentType: 'image/png' });
    const { id, image: oldImage } = created.body.data as {
      id: string;
      image: string;
    };

    const res = await request(server())
      .put(`/api/v1/admin/cities/${id}`)
      .set(ADMIN)
      .field({ ...body('Dammam 2'), center_latitude: '26.4' })
      .attach('image', PNG, { filename: 'new.png', contentType: 'image/png' })
      .expect(200);

    expect(res.body.data).toMatchObject({ id, center_latitude: '26.4' });
    expect(res.body.data.image).toMatch(/new_/);
    expect(existsSync(join(storageDir, oldImage))).toBe(false);
  });

  it('answers 404 when updating or deleting an unknown city', async () => {
    const unknown = '9d2e313c-0000-4000-8000-000000000000';
    const put = await request(server())
      .put(`/api/v1/admin/cities/${unknown}`)
      .set(ADMIN)
      .send(body('X'))
      .expect(404);
    expect(put.body).toEqual({ success: false, message: 'not found data' });
    await request(server())
      .delete(`/api/v1/admin/cities/${unknown}`)
      .set(ADMIN)
      .expect(404);
  });

  it('soft deletes a city so it disappears from the lists', async () => {
    const created = await request(server())
      .post('/api/v1/admin/cities')
      .set(ADMIN)
      .send(body('Tabuk'));
    const id = created.body.data.id as string;

    const res = await request(server())
      .delete(`/api/v1/admin/cities/${id}`)
      .set(ADMIN)
      .expect(200);

    expect(res.body).toEqual({
      success: true,
      message: 'successfully',
      data: null,
    });
    const row = await prisma.city.findUnique({ where: { id } });
    expect(row?.deletedAt).not.toBeNull();
    const one = await request(server()).get(`/api/v1/public/cities/${id}`);
    expect(one.body.data).toBeNull();
  });

  it('keeps an optional English name that wins over the machine translation', async () => {
    const res = await request(server())
      .post('/api/v1/admin/cities')
      .set(ADMIN)
      .send({ ...body('جدة'), name_en: ' Jeddah ' })
      .expect(200);
    const id = res.body.data.id as string;
    expect(res.body.data).toMatchObject({
      name: `${PREFIX}جدة`,
      name_en: 'Jeddah',
    });

    const sources = app.get(TranslationSources);
    const cities = sources.get('Cities');
    const row = (await cities.loadAll()).find((city) => city.id === id);
    expect(row).toBeDefined();
    expect(await cities.knownTexts?.(row ?? {}, 'en')).toEqual({
      name: 'Jeddah',
    });
    expect(await cities.knownTexts?.(row ?? {}, 'ar')).toEqual({});
    // The city written on a property location gets the same English name.
    const locations = sources.get('PropertyLocations');
    expect(
      await locations.knownTexts?.({ city: ` ${PREFIX}جدة ` }, 'en'),
    ).toEqual({ city: 'Jeddah' });
    expect(
      await locations.knownTexts?.({ city: `${PREFIX}nowhere` }, 'en'),
    ).toEqual({});

    const kept = await request(server())
      .put(`/api/v1/admin/cities/${id}`)
      .set(ADMIN)
      .send(body('جدة 2'))
      .expect(200);
    expect(kept.body.data.name_en).toBe('Jeddah');
    const cleared = await request(server())
      .put(`/api/v1/admin/cities/${id}`)
      .set(ADMIN)
      .send({ ...body('جدة 2'), name_en: '' })
      .expect(200);
    expect(cleared.body.data.name_en).toBeNull();
  });
});
