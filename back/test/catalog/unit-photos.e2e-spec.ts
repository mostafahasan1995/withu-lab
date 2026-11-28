import { storageDir } from '../infra/storage-env';
import { rmSync, writeFileSync } from 'node:fs';
import request from 'supertest';
import {
  businessIdOf,
  CatalogApp,
  createActor,
  createFixture,
  PNG,
  pngFile,
  removeBusiness,
  startCatalogApp,
  TestActor,
} from './catalog-test-app';

type Fixture = Awaited<ReturnType<typeof createFixture>>;

/** Unit photo uploads (type, size and count rules) and the local driver's read-only `/uploads`. */
describe('Unit photos and local uploads (e2e)', () => {
  let ctx: CatalogApp;
  let fx: Fixture;
  let owner: TestActor;
  let ownerId: string;
  let OWNER: Record<string, string>;
  let unitId: string;
  let coverPath: string;
  const outside = `${storageDir}-outside.txt`;
  const server = () => ctx.app.getHttpServer();
  const updateImages = () =>
    request(server())
      .put(`/api/v1/business/unit/updateImages/${unitId}`)
      .set(OWNER);
  const imageCount = () =>
    ctx.prisma.image.count({ where: { imageableId: unitId } });

  beforeAll(async () => {
    ctx = await startCatalogApp();
    fx = await createFixture(ctx.prisma);
    owner = await createActor(ctx.app, 'business');
    ownerId = await businessIdOf(ctx.prisma, owner.headers);
    OWNER = { ...owner.headers, lang: 'en' };
    const property = await ctx.prisma.property.create({
      data: { userId: ownerId, name: 'E2E photos', isComplete: true },
    });
    const unit = await ctx.prisma.unit.create({
      data: {
        propertyId: property.id,
        title: 'E2E photo unit',
        reservationType: 'auto',
        status: 'active',
        isComplete: true,
        unitCategoryId: fx.categoryId,
      },
    });
    unitId = unit.id;
    writeFileSync(outside, 'outside the storage folder');
  });

  afterAll(async () => {
    await removeBusiness(ctx.prisma, ownerId);
    await fx.remove();
    rmSync(outside, { force: true });
    await ctx.close();
  });

  it('stores a cover and gallery photos (JPEG, PNG, WebP)', async () => {
    const res = await updateImages()
      .attach('main-image', PNG, {
        filename: 'cover.png',
        contentType: 'image/png',
      })
      .attach('newImages[]', PNG, {
        filename: 'a.jpg',
        contentType: 'image/jpeg',
      })
      .attach('newImages[]', PNG, {
        filename: 'b.webp',
        contentType: 'image/webp',
      })
      .expect(200);

    coverPath = res.body.data['main-image'] as string;
    expect(coverPath).toMatch(
      /^images\/PropertySection\/Unit\/cover_\d{14}_.*\.png$/,
    );
    expect(await imageCount()).toBe(2);
  });

  it('serves a stored photo read-only with safe headers', async () => {
    const res = await request(server())
      .get(`/uploads/${coverPath}`)
      .expect(200);

    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBe(
      "default-src 'none'; sandbox",
    );
    expect(res.headers['cache-control']).toBe('public, max-age=86400');
    expect(res.headers.etag).toBeTruthy();
    expect(Buffer.compare(res.body as Buffer, PNG)).toBe(0);
    await request(server()).head(`/uploads/${coverPath}`).expect(200);

    for (const method of ['post', 'put', 'delete'] as const) {
      await request(server())[method](`/uploads/${coverPath}`).expect(404);
    }
    await request(server()).get(`/uploads/${coverPath}`).expect(200);
  });

  it('keeps the photos out of deleteTempMedia, for the owner and anyone else', async () => {
    const stranger = await createActor(ctx.app, 'business');
    try {
      for (const headers of [OWNER, { ...stranger.headers, lang: 'en' }]) {
        const res = await request(server())
          .post('/api/v1/business/deleteTempMedia')
          .set(headers)
          .send({ deleted_images: [coverPath] })
          .expect(400);
        expect(res.body.message).toBe(
          'The selected record does not belong to the authenticated user.',
        );
      }
    } finally {
      await stranger.remove();
    }
    await request(server()).get(`/uploads/${coverPath}`).expect(200);
  });

  it('lists no folders, hides dotfiles and never leaves the storage folder', async () => {
    writeFileSync(`${storageDir}/images/.hidden`, 'secret');
    const name = outside.split('/').pop() as string;
    for (const path of [
      '/uploads',
      '/uploads/',
      '/uploads/images',
      '/uploads/images/',
      '/uploads/images/.hidden',
      '/uploads/images/missing.png',
      `/uploads/..%2f${name}`,
      `/uploads/%2e%2e/${name}`,
    ]) {
      const res = await request(server()).get(path);
      expect([path, res.status]).toEqual([path, 404]);
    }
  });

  it('refuses SVG, oversized photos and more than 10 at once, and changes nothing', async () => {
    const svg = await updateImages()
      .attach(
        'main-image',
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
        {
          filename: 'x.svg',
          contentType: 'image/svg+xml',
        },
      )
      .expect(400);
    expect(svg.body).toEqual({
      success: false,
      message: 'The main-image must be a file of type: jpeg, jpg, png, webp.',
    });

    const big = Buffer.alloc(5120 * 1024 + 1);
    const tooBig = await updateImages()
      .attach('newImages[]', PNG, {
        filename: 'ok.png',
        contentType: 'image/png',
      })
      .attach('newImages[]', big, {
        filename: 'big.jpg',
        contentType: 'image/jpeg',
      })
      .expect(400);
    expect(tooBig.body.message).toBe(
      'The new images.1 may not be greater than 5120 kilobytes.',
    );

    let many = updateImages();
    for (let i = 0; i < 11; i++) {
      many = many.attach('newImages[]', PNG, pngFile(`p${i}.png`).options);
    }
    const tooMany = await many.expect(400);
    expect(tooMany.body.message).toBe(
      'The new images may not have more than 10 items.',
    );

    const unit = await ctx.prisma.unit.findUniqueOrThrow({
      where: { id: unitId },
    });
    expect(unit.mainImage).toBe(coverPath);
    expect(await imageCount()).toBe(2);
  });

  it('refuses an SVG photo in the add wizard too', async () => {
    const res = await request(server())
      .post('/api/v1/business/property/add')
      .set(OWNER)
      .field('num_step', '1')
      .field('nameProperty', 'E2E svg')
      .attach('images[]', Buffer.from('<svg/>'), {
        filename: 'x.svg',
        contentType: 'image/svg+xml',
      })
      .expect(400);
    expect(res.body.message).toContain(
      'The images.0 must be a file of type: jpeg, jpg, png, webp.',
    );
  });
});
