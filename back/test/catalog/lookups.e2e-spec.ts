import request from 'supertest';
import {
  CatalogApp,
  createActor,
  pngFile,
  startCatalogApp,
  TestActor,
} from './catalog-test-app';

const PREFIX = 'E2E lookup ';

describe('Catalog lookups (e2e)', () => {
  let ctx: CatalogApp;
  let admin: TestActor;
  let business: TestActor;
  let ADMIN: Record<string, string>;
  let BUSINESS: Record<string, string>;
  const server = () => ctx.app.getHttpServer();

  beforeAll(async () => {
    ctx = await startCatalogApp();
    admin = await createActor(ctx.app, 'admin');
    business = await createActor(ctx.app, 'business');
    ADMIN = { ...admin.headers, lang: 'en' };
    BUSINESS = { ...business.headers, lang: 'en' };
  });

  afterAll(async () => {
    const { prisma } = ctx;
    await prisma.unitCategory.deleteMany({
      where: { name: { startsWith: PREFIX } },
    });
    await prisma.unitType.deleteMany({
      where: { name: { startsWith: PREFIX } },
    });
    await prisma.unitMainInfo.deleteMany({
      where: { name: { startsWith: PREFIX } },
    });
    await prisma.unitMainDescription.deleteMany({
      where: { name: { startsWith: PREFIX } },
    });
    await prisma.allFeature.deleteMany({
      where: { name: { startsWith: PREFIX } },
    });
    await prisma.exception.deleteMany({
      where: { title: { startsWith: PREFIX } },
    });
    await admin.remove();
    await business.remove();
    await ctx.close();
  });

  it('protects the admin routes per actor', async () => {
    await request(server())
      .get('/api/v1/admin/PropertySection/Category')
      .expect(401);
    await request(server())
      .get('/api/v1/admin/PropertySection/Category')
      .set(BUSINESS)
      .expect(401);
    await request(server())
      .get('/api/v1/business/allFeatures')
      .set(ADMIN)
      .expect(401);
    await request(server())
      .get('/api/v1/admin/allFeatures')
      .set(ADMIN)
      .expect(200);
  });

  describe('categories', () => {
    let id: string;

    it('adds a category with an image, queues the translation and lists it', async () => {
      ctx.queue.jobs.length = 0;
      const image = pngFile('category.png');
      const res = await request(server())
        .post('/api/v1/admin/PropertySection/Category/add')
        .set(ADMIN)
        .field({
          name: `${PREFIX}Villa`,
          description: 'Large houses',
          address: '1',
          sort_number: '5',
        })
        .attach('image', image.buffer, image.options)
        .expect(201);
      expect(res.body.message).toBe('Data created successfully');
      expect(res.body.data).toMatchObject({
        name: `${PREFIX}Villa`,
        address: true,
        sort_number: 5,
      });
      expect(res.body.data.image).toMatch(
        /^images\/PropertySection\/UnitCategory\//,
      );
      expect(res.body.data).not.toHaveProperty('created_at');
      id = res.body.data.id as string;
      expect(ctx.queue.jobs).toContainEqual(
        expect.objectContaining({
          name: 'constants',
          data: { key: 'UnitCategories' },
        }),
      );

      const list = await request(server())
        .get('/api/v1/admin/PropertySection/Category')
        .query({ search: 'e2e lookup' })
        .set(ADMIN)
        .expect(200);
      expect(list.body.data.map((row: { id: string }) => row.id)).toContain(id);
    });

    it('rejects a missing name in the 400 message style', async () => {
      const res = await request(server())
        .post('/api/v1/admin/PropertySection/Category/add')
        .set(ADMIN)
        .send({ description: 'x' })
        .expect(400);
      expect(res.body).toEqual({
        success: false,
        message: 'The name field is required.',
      });
    });

    it('updates, sorts and answers 404 for an unknown id', async () => {
      const updated = await request(server())
        .post(`/api/v1/admin/PropertySection/Category/update/${id}`)
        .set(ADMIN)
        .send({ description: 'Bigger houses' })
        .expect(200);
      expect(updated.body.data.description).toBe('Bigger houses');

      const sorted = await request(server())
        .post('/api/v1/admin/PropertySection/Category/updateSort')
        .set(ADMIN)
        .send({ ids: [id], sort_number: [2] })
        .expect(200);
      expect(sorted.body).toEqual({
        success: true,
        message: 'Update data successfully',
        data: null,
      });

      const wrongSize = await request(server())
        .post('/api/v1/admin/PropertySection/Category/updateSort')
        .set(ADMIN)
        .send({ ids: [id], sort_number: [1, 2] })
        .expect(400);
      expect(wrongSize.body.message).toContain('must contain 1 items');

      await request(server())
        .post(
          '/api/v1/admin/PropertySection/Category/update/9d2e313c-0000-4000-8000-000000000000',
        )
        .set(ADMIN)
        .expect(404);
    });

    it('refuses to delete a category with units unless {status} is true', async () => {
      const owner = await ctx.prisma.user.create({
        data: {
          phone: `9665${Math.floor(Math.random() * 1e8)}`,
          username: 'cat owner',
        },
      });
      const property = await ctx.prisma.property.create({
        data: { userId: owner.id },
      });
      const unit = await ctx.prisma.unit.create({
        data: {
          propertyId: property.id,
          unitCategoryId: id,
          reservationType: 'auto',
        },
      });

      const blocked = await request(server())
        .delete(`/api/v1/admin/PropertySection/Category/${id}/0`)
        .set(ADMIN)
        .expect(400);
      expect(blocked.body.message).toBe(
        "Relation 'units' has 1 related records.",
      );

      await request(server())
        .delete(`/api/v1/admin/PropertySection/Category/${id}/1`)
        .set(ADMIN)
        .expect(200);
      expect(
        await ctx.prisma.unit.findUnique({ where: { id: unit.id } }),
      ).toBeNull();
      await ctx.prisma.property.delete({ where: { id: property.id } });
      await ctx.prisma.user.delete({ where: { id: owner.id } });
    });
  });

  describe('types and their main infos', () => {
    let typeId: string;
    let infoId: string;

    it('adds a type, lists it paginated and reads its main infos', async () => {
      const added = await request(server())
        .post('/api/v1/admin/PropertySection/Type/add')
        .set(ADMIN)
        .send({ name: `${PREFIX}Chalet`, description: 'Weekend places' })
        .expect(201);
      typeId = added.body.data.id as string;

      const list = await request(server())
        .get('/api/v1/admin/PropertySection/Type')
        .query({ per_page: 2, search: PREFIX })
        .set(ADMIN)
        .expect(200);
      expect(list.body.data).toMatchObject({ current_page: 1, per_page: 2 });
      expect(list.body.data.data[0]).not.toHaveProperty('updated_at');

      const info = await request(server())
        .post('/api/v1/admin/PropertySection/MainInfo/add')
        .set(ADMIN)
        .field('name', `${PREFIX}Bedrooms`)
        .attach('image', pngFile().buffer, pngFile().options)
        .expect(201);
      infoId = info.body.data.id as string;

      const link = await request(server())
        .post('/api/v1/admin/PropertySection/MainInfoForType/add')
        .set(ADMIN)
        .send({ id: typeId, mainInfo: [{ id: infoId }] })
        .expect(201);
      expect(link.body.data.main_infos[0]).toMatchObject({
        id: infoId,
        pivot: { unit_type_id: typeId, unit_main_info_id: infoId },
      });

      const show = await request(server())
        .get(
          `/api/v1/admin/PropertySection/Type/getTypeUnitwithMainInfo/${typeId}`,
        )
        .set(ADMIN)
        .expect(200);
      expect(show.body.data.main_infos).toEqual([
        {
          id: infoId,
          name: `${PREFIX}Bedrooms`,
          image: expect.any(String) as string,
        },
      ]);

      await request(server())
        .get(`/api/v1/admin/PropertySection/MainInfoForType/index/${typeId}`)
        .set(ADMIN)
        .expect(200);
    });

    it('validates the main info link in the 422 style and removes it', async () => {
      const invalid = await request(server())
        .post('/api/v1/admin/PropertySection/MainInfoForType/add')
        .set(ADMIN)
        .send({
          id: typeId,
          mainInfo: [{ id: '9d2e313c-0000-4000-8000-000000000000' }],
        })
        .expect(422);
      expect(invalid.body.errors['mainInfo.0.id']).toEqual([
        'The selected main info.0.id is invalid.',
      ]);

      const removed = await request(server())
        .delete(
          `/api/v1/admin/PropertySection/MainInfoForType/${infoId}/${typeId}`,
        )
        .set(ADMIN)
        .expect(200);
      expect(removed.body.data).toBe(1);
      await request(server())
        .delete(
          `/api/v1/admin/PropertySection/MainInfoForType/${infoId}/${typeId}`,
        )
        .set(ADMIN)
        .expect(404);
    });

    it('requires the image of a main info and updates only its name', async () => {
      const missing = await request(server())
        .post('/api/v1/admin/PropertySection/MainInfo/add')
        .set(ADMIN)
        .field('name', `${PREFIX}Baths`)
        .expect(400);
      expect(missing.body.message).toBe('The image field is required.');

      const updated = await request(server())
        .post(`/api/v1/admin/PropertySection/MainInfo/update/${infoId}`)
        .set(ADMIN)
        .send({ name: `${PREFIX}Rooms`, count: 3 })
        .expect(200);
      expect(updated.body.data.name).toBe(`${PREFIX}Rooms`);
    });

    it('sorts types, and reports an unknown type on delete', async () => {
      await request(server())
        .post('/api/v1/admin/PropertySection/Type/updateSort')
        .set(ADMIN)
        .send({ ids: [typeId], sort_number: [7] })
        .expect(200);
      const unknown = await request(server())
        .delete(
          '/api/v1/admin/PropertySection/Type/9d2e313c-0000-4000-8000-000000000000',
        )
        .set(ADMIN)
        .expect(400);
      expect(unknown.body.message).toBe('Type not found.');
      await request(server())
        .delete(`/api/v1/admin/PropertySection/Type/${typeId}`)
        .set(ADMIN)
        .expect(200);
      await request(server())
        .delete(`/api/v1/admin/PropertySection/MainInfo/delete/${infoId}`)
        .set(ADMIN)
        .expect(200);
    });
  });

  describe('main descriptions and features', () => {
    it('manages main descriptions (validation errors use the 422 style)', async () => {
      const invalid = await request(server())
        .post('/api/v1/admin/PropertySection/MainDescription/add')
        .set(ADMIN)
        .send({})
        .expect(422);
      expect(invalid.body.errors.name).toEqual(['The name field is required.']);
      expect(invalid.body.message).toBe(
        'The name field is required. (and 1 more error)',
      );

      const added = await request(server())
        .post('/api/v1/admin/PropertySection/MainDescription/add')
        .set(ADMIN)
        .send({ name: `${PREFIX}Sea view`, description: 'View of the sea' })
        .expect(201);
      const id = added.body.data.id as string;
      const list = await request(server())
        .get('/api/v1/admin/PropertySection/MainDescription/index')
        .set(ADMIN)
        .expect(200);
      expect(list.body.data.map((row: { id: string }) => row.id)).toContain(id);
      await request(server())
        .post(`/api/v1/admin/PropertySection/MainDescription/update/${id}`)
        .set(ADMIN)
        .send({ name: `${PREFIX}Garden view` })
        .expect(200);
      await request(server())
        .delete(`/api/v1/admin/PropertySection/MainDescription/delete/${id}`)
        .set(ADMIN)
        .expect(200);
      await request(server())
        .delete(`/api/v1/admin/PropertySection/MainDescription/delete/${id}`)
        .set(ADMIN)
        .expect(404);
    });

    it('manages features, filters them by type and serves the wizard lookups', async () => {
      const added = await request(server())
        .post('/api/v1/admin/PropertySection/Feature/add')
        .set(ADMIN)
        .field({
          name: `${PREFIX}Wifi`,
          description: 'Internet',
          type: 'feature',
        })
        .attach('image', pngFile().buffer, pngFile().options)
        .expect(201);
      const id = added.body.data.id as string;
      expect(added.body.data.image_url).toMatch(
        /^images\/PropertySection\/UnitFeature\//,
      );

      const missingImage = await request(server())
        .post('/api/v1/admin/PropertySection/Feature/add')
        .set(ADMIN)
        .field({ name: `${PREFIX}Pool`, description: 'Pool', type: 'feature' })
        .expect(400);
      expect(missingImage.body.message).toBe('The image field is required.');

      const wrongType = await request(server())
        .post('/api/v1/admin/PropertySection/Feature/add')
        .set(ADMIN)
        .field({ name: `${PREFIX}Pool`, description: 'Pool', type: 'nonsense' })
        .attach('image', pngFile().buffer, pngFile().options)
        .expect(500);
      expect(wrongType.body.message).toBe('Some problem please try again');

      const safety = await request(server())
        .get('/api/v1/admin/PropertySection/Feature/index')
        .query({ type: 'safety_element', search: PREFIX })
        .set(ADMIN)
        .expect(200);
      expect(safety.body.data).toEqual([]);

      const lookups = await request(server())
        .get('/api/v1/business/allFeatures')
        .set(BUSINESS)
        .expect(200);
      expect(Object.keys(lookups.body.data)).toEqual(
        expect.arrayContaining([
          'features',
          'exceptional',
          'safety_element',
          'unit_types',
          'exceptions',
          'main_description',
          'property',
          'category',
          'reservation_type',
          'long_price',
          'hosting_type',
          'entryMethods',
          'services',
        ]),
      );
      expect(
        lookups.body.data.features.map((row: { id: string }) => row.id),
      ).toContain(id);

      await request(server())
        .post(`/api/v1/admin/PropertySection/Feature/update/${id}`)
        .set(ADMIN)
        .send({ type: 7 })
        .expect(500);
      await request(server())
        .delete(`/api/v1/admin/PropertySection/Feature/delete/${id}`)
        .set(ADMIN)
        .expect(200);
    });
  });

  describe('exceptions (resource routes)', () => {
    it('stores, lists, shows, updates and deletes a rule', async () => {
      const stored = await request(server())
        .post('/api/v1/admin/PropertySection/exceptions')
        .set(ADMIN)
        .send({
          title: `${PREFIX}No smoking`,
          description: 'Smoking is not allowed',
        })
        .expect(201);
      expect(stored.body).toEqual({
        success: true,
        message: 'Data displayed successfully',
        data: true,
      });

      const list = await request(server())
        .get('/api/v1/admin/PropertySection/exceptions')
        .query({ per_page: 100 })
        .set(ADMIN)
        .expect(200);
      expect(list.body.data.per_page).toBe(100);
      const row = list.body.data.data.find(
        (item: { title: string }) => item.title === `${PREFIX}No smoking`,
      ) as { id: string };
      expect(row).toBeDefined();

      await request(server())
        .get(`/api/v1/admin/PropertySection/exceptions/${row.id}`)
        .set(ADMIN)
        .expect(200);
      await request(server())
        .put(`/api/v1/admin/PropertySection/exceptions/${row.id}`)
        .set(ADMIN)
        .send({ title: `${PREFIX}No pets` })
        .expect(200);
      await request(server())
        .patch(`/api/v1/admin/PropertySection/exceptions/${row.id}`)
        .set(ADMIN)
        .send({ description: 'Pets are not allowed' })
        .expect(200);
      await request(server())
        .delete(`/api/v1/admin/PropertySection/exceptions/${row.id}`)
        .set(ADMIN)
        .expect(200);
    });

    it('validates input and keeps the two broken routes failing with 500', async () => {
      const perPage = await request(server())
        .get('/api/v1/admin/PropertySection/exceptions')
        .query({ per_page: 0 })
        .set(ADMIN)
        .expect(400);
      expect(perPage.body.message).toBe('The per page must be at least 1.');

      const unknown = await request(server())
        .delete(
          '/api/v1/admin/PropertySection/exceptions/9d2e313c-0000-4000-8000-000000000000',
        )
        .set(ADMIN)
        .expect(400);
      expect(unknown.body.message).toBe('The selected id is invalid.');

      await request(server())
        .get('/api/v1/admin/PropertySection/exceptions/create')
        .set(ADMIN)
        .expect(500);
      await request(server())
        .get(
          '/api/v1/admin/PropertySection/exceptions/9d2e313c-0000-4000-8000-000000000000/edit',
        )
        .set(ADMIN)
        .expect(500);
    });
  });
});
