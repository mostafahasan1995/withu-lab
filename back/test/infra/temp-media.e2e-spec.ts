import { NestExpressApplication } from '@nestjs/platform-express';
import { storageDir } from './storage-env';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';
import { createActor } from './actor-headers';

let AUTH: Record<string, string>;
let removeActor: () => Promise<void>;
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('Temp media (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    const actor = await createActor(app, 'business');
    AUTH = actor.headers;
    removeActor = actor.remove;
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await removeActor();
    await prisma.tempMedia.deleteMany();
    await app.close();
    rmSync(storageDir, { recursive: true, force: true });
  });

  const server = () => app.getHttpServer();

  it('rejects calls without a token', async () => {
    await request(server()).post('/api/v1/business/saveTempMedia').expect(401);
    await request(server())
      .post('/api/v1/business/deleteTempMedia')
      .expect(401);
  });

  it('stores an image and remembers it in temp_media', async () => {
    const res = await request(server())
      .post('/api/v1/business/saveTempMedia')
      .set(AUTH)
      .attach('image', PNG, { filename: 'photo.png', contentType: 'image/png' })
      .expect(200);

    const path = res.body.data as string;
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('ok');
    expect(path).toMatch(
      /^images\/PropertySection\/TempMedia\/photo_\d{14}_.*\.png$/,
    );
    expect(existsSync(join(storageDir, path))).toBe(true);
    expect(await prisma.tempMedia.count({ where: { url: path } })).toBe(1);
  });

  it('stores a video as it is', async () => {
    const res = await request(server())
      .post('/api/v1/business/saveTempMedia')
      .set(AUTH)
      .attach('video', Buffer.from('video'), {
        filename: 'clip.mp4',
        contentType: 'video/mp4',
      })
      .expect(200);

    expect(res.body.data).toMatch(/clip_\d{14}_.*\.mp4$/);
  });

  it('refuses an image field that is not an image (400)', async () => {
    const res = await request(server())
      .post('/api/v1/business/saveTempMedia')
      .set({ ...AUTH, lang: 'en' })
      .attach('image', Buffer.from('text'), {
        filename: 'a.txt',
        contentType: 'text/plain',
      })
      .expect(400);

    expect(res.body).toEqual({
      success: false,
      message: 'The image must be an image.',
    });
  });

  it('answers 500 when no file is sent', async () => {
    const res = await request(server())
      .post('/api/v1/business/saveTempMedia')
      .set(AUTH)
      .expect(500);

    expect(res.body).toEqual({
      success: false,
      message: 'Some problem please try again',
    });
  });

  it('deletes the files and rows, and echoes the body', async () => {
    const saved = await request(server())
      .post('/api/v1/business/saveTempMedia')
      .set(AUTH)
      .attach('image', PNG, { filename: 'x.png', contentType: 'image/png' });
    const path = saved.body.data as string;

    const res = await request(server())
      .post('/api/v1/business/deleteTempMedia')
      .set(AUTH)
      .send({ deleted_images: [path] })
      .expect(200);

    expect(res.body).toEqual({
      success: true,
      message: 'Data deleted successfully',
      data: { deleted_images: [path] },
    });
    expect(existsSync(join(storageDir, path))).toBe(false);
    expect(await prisma.tempMedia.count({ where: { url: path } })).toBe(0);
  });

  it('answers 500 when deleted_images is missing', async () => {
    const res = await request(server())
      .post('/api/v1/business/deleteTempMedia')
      .set(AUTH)
      .send({})
      .expect(500);

    expect(res.body.message).toBe('Some problem please try again');
  });
});
