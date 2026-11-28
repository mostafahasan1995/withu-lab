import { NestExpressApplication } from '@nestjs/platform-express';
import { storageDir } from './storage-env';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';
import { createActor, TestActor } from './actor-headers';

let AUTH: Record<string, string>;
let owner: TestActor;
let other: TestActor;
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('Temp media (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    owner = await createActor(app, 'business');
    other = await createActor(app, 'business');
    AUTH = owner.headers;
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await owner.remove();
    await other.remove();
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
    const rows = await prisma.tempMedia.findMany({ where: { url: path } });
    expect(rows.map((row) => row.userId)).toEqual([owner.id]);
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

  describe('deletes only temp media of the caller', () => {
    const NOT_OWNED =
      'The selected record does not belong to the authenticated user.';
    // A file where the unit photos are stored (`images/PropertySection/Unit`).
    const unitPhoto =
      'images/PropertySection/Unit/cover_20260101000000_abcdef.png';
    let ownerPath: string;

    const remove = (headers: Record<string, string>, paths: string[]) =>
      request(server())
        .post('/api/v1/business/deleteTempMedia')
        .set({ ...headers, lang: 'en' })
        .send({ deleted_images: paths });

    beforeAll(async () => {
      const saved = await request(server())
        .post('/api/v1/business/saveTempMedia')
        .set(AUTH)
        .attach('image', PNG, { filename: 'own.png', contentType: 'image/png' })
        .expect(200);
      ownerPath = saved.body.data as string;
      mkdirSync(dirname(join(storageDir, unitPhoto)), { recursive: true });
      writeFileSync(join(storageDir, unitPhoto), PNG);
    });

    const ownerFileKept = async () => {
      expect(existsSync(join(storageDir, ownerPath))).toBe(true);
      expect(await prisma.tempMedia.count({ where: { url: ownerPath } })).toBe(
        1,
      );
    };

    it("refuses another business user's temp media and keeps it", async () => {
      const res = await remove(other.headers, [ownerPath]).expect(400);

      expect(res.body).toEqual({ success: false, message: NOT_OWNED });
      await ownerFileKept();
    });

    it('refuses a unit photo path, for any business user', async () => {
      for (const headers of [other.headers, AUTH]) {
        const res = await remove(headers, [unitPhoto]).expect(400);
        expect(res.body.message).toBe(NOT_OWNED);
      }
      expect(existsSync(join(storageDir, unitPhoto))).toBe(true);
    });

    it('refuses traversal, absolute and other-folder paths', async () => {
      const name = ownerPath.split('/').pop() as string;
      for (const path of [
        `images/PropertySection/TempMedia/../Unit/${unitPhoto.split('/').pop()}`,
        `images/PropertySection/TempMedia/../TempMedia/${name}`,
        `images/PropertySection/TempMedia/./${name}`,
        `/${ownerPath}`,
        `../${ownerPath}`,
        '/etc/passwd',
        '../../etc/passwd',
        'images/PropertySection/TempMedia/..',
        'images/PropertySection/TempMedia',
        '',
      ]) {
        const res = await remove(AUTH, [path]);
        expect([path, res.status, res.body.message]).toEqual([
          path,
          400,
          NOT_OWNED,
        ]);
      }
      await ownerFileKept();
      expect(existsSync(join(storageDir, unitPhoto))).toBe(true);
    });

    it('deletes nothing when one of the paths is refused', async () => {
      const res = await remove(AUTH, [ownerPath, unitPhoto]).expect(400);

      expect(res.body.message).toBe(NOT_OWNED);
      await ownerFileKept();
    });

    it('lets the uploader delete it', async () => {
      await remove(AUTH, [ownerPath]).expect(200);

      expect(existsSync(join(storageDir, ownerPath))).toBe(false);
      expect(await prisma.tempMedia.count({ where: { url: ownerPath } })).toBe(
        0,
      );
    });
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
