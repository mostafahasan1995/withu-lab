import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';
import { createActor } from './actor-headers';

let ADMIN: Record<string, string>;
let removeActor: () => Promise<void>;
const NAME = 'E2E lang';

describe('Languages (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let activeId: string;
  let inactiveId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const actor = await createActor(app, 'admin');
    ADMIN = { ...actor.headers, lang: 'en' };
    removeActor = actor.remove;
    prisma = app.get(PrismaService);
    await prisma.languagesTranslation.deleteMany();
    const active = await prisma.languagesTranslation.create({
      data: { name: `${NAME} French`, code: 'fr', status: 1 },
    });
    const inactive = await prisma.languagesTranslation.create({
      data: { name: `${NAME} Hindi`, code: 'hi', status: 0 },
    });
    activeId = active.id;
    inactiveId = inactive.id;
  });

  afterAll(async () => {
    await removeActor();
    await prisma.languagesTranslation.deleteMany({
      where: { name: { startsWith: NAME } },
    });
    await app.close();
  });

  const server = () => app.getHttpServer();

  it('protects the admin routes', async () => {
    await request(server())
      .get('/api/v1/admin/languages_translations')
      .expect(401);
    await request(server())
      .put(`/api/v1/admin/languages_translations/${activeId}`)
      .expect(401);
    await request(server())
      .delete(`/api/v1/admin/languages_translations/${activeId}`)
      .expect(401);
  });

  it('lists all languages in the Laravel paginator shape', async () => {
    const res = await request(server())
      .get('/api/v1/public/languages_translations')
      .expect(200);

    expect(res.body.message).toBe('ok');
    expect(res.body.data).toMatchObject({
      current_page: 1,
      per_page: 8,
      total: 2,
    });
    expect(res.body.data.data[0]).toEqual(
      expect.objectContaining({
        code: expect.any(String),
        status: expect.any(Number),
      }),
    );
  });

  it('filters by name with search', async () => {
    const res = await request(server())
      .get('/api/v1/admin/languages_translations')
      .set(ADMIN)
      .query({ search: 'hind' })
      .expect(200);

    expect(res.body.data.data.map((l: { code: string }) => l.code)).toEqual([
      'hi',
    ]);
  });

  it('lists only active languages, as an array with per_page=0', async () => {
    const res = await request(server())
      .get('/api/v1/public/languages_translations/active')
      .query({ per_page: 0 })
      .expect(200);

    expect(res.body.data.map((l: { code: string }) => l.code)).toEqual(['fr']);
    expect(res.body.message).toBe('تم نجاح العملية');
  });

  it('updates name and status', async () => {
    const res = await request(server())
      .put(`/api/v1/admin/languages_translations/${inactiveId}`)
      .set(ADMIN)
      .send({ name: `${NAME} Hindi 2`, status: '1' })
      .expect(200);

    expect(res.body.data).toMatchObject({
      id: inactiveId,
      name: `${NAME} Hindi 2`,
      status: 1,
    });
  });

  it('refuses a status other than 0 or 1 (400)', async () => {
    const res = await request(server())
      .put(`/api/v1/admin/languages_translations/${activeId}`)
      .set(ADMIN)
      .send({ status: 5 })
      .expect(400);

    expect(res.body.message).toBe('The selected status is invalid.');
  });

  it('answers 404 for an unknown id', async () => {
    const unknown = '9d2e313c-0000-4000-8000-000000000000';
    await request(server())
      .put(`/api/v1/admin/languages_translations/${unknown}`)
      .set(ADMIN)
      .send({ status: 1 })
      .expect(404);
    await request(server())
      .delete(`/api/v1/admin/languages_translations/${unknown}`)
      .set(ADMIN)
      .expect(404);
  });

  it('deletes a language', async () => {
    const res = await request(server())
      .delete(`/api/v1/admin/languages_translations/${inactiveId}`)
      .set(ADMIN)
      .expect(200);

    expect(res.body).toEqual({
      success: true,
      message: 'successfully',
      data: null,
    });
    expect(
      await prisma.languagesTranslation.findUnique({
        where: { id: inactiveId },
      }),
    ).toBeNull();
  });
});
