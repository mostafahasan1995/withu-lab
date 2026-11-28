import { storageDir } from '../infra/storage-env';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';
import { Account, createActor, createLessor, TestActor } from './actors';

const PREFIX = 'E2E exp ';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const png = (filename: string) => ({ filename, contentType: 'image/png' });

describe('Exciting experiences (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: TestActor;
  let lessor: Account;
  let other: Account;
  const server = () => app.getHttpServer();
  const asAdmin = () => ({ ...admin.headers, lang: 'en' });
  const asLessor = (a = lessor) => ({ ...a.headers, lang: 'en' });
  const base = '/api/v1/admin/ExcitingExperiencesSection';

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    admin = await createActor(app, 'admin');
    lessor = await createLessor(app);
    other = await createLessor(app);
  });

  afterAll(async () => {
    const like = { startsWith: PREFIX };
    await lessor.remove();
    await other.remove();
    await admin.remove();
    await prisma.experiencesCategory.deleteMany({ where: { name: like } });
    await prisma.experiencesFeature.deleteMany({ where: { name: like } });
    await prisma.experiencesException.deleteMany({ where: { name: like } });
    await prisma.language.deleteMany({ where: { name: like } });
    await app.close();
    rmSync(storageDir, { recursive: true, force: true });
  });

  describe('admin dictionaries', () => {
    it('requires an admin', async () => {
      await request(server()).get(`${base}/Category/index`).expect(401);
      await request(server())
        .get(`${base}/Feature/index`)
        .set(lessor.headers)
        .expect(401);
    });

    it('answers 422 with the first rule errors', async () => {
      const res = await request(server())
        .post(`${base}/Feature/add`)
        .set(asAdmin())
        .send({})
        .expect(422);
      expect(res.body).toEqual({
        success: false,
        message: 'The name field is required.',
        errors: { name: ['The name field is required.'] },
      });
      await request(server())
        .post(`${base}/Category/add`)
        .set(asAdmin())
        .field('name', 'x')
        .attach('image', Buffer.from('x'), {
          filename: 'a.txt',
          contentType: 'text/plain',
        })
        .expect(422);
    });

    it('manages categories with an image and their children', async () => {
      const created = await request(server())
        .post(`${base}/Category/add`)
        .set(asAdmin())
        .field('name', `${PREFIX}tours`)
        .attach('image', PNG, png('c.png'))
        .expect(201);
      expect(created.body.message).toBe('Data created successfully');
      expect(created.body.data.image).toMatch(
        /^images\/ExcitingExperiencesSection\/ExperiencesCategory\//,
      );
      expect(created.body.data).not.toHaveProperty('created_at');
      const id = created.body.data.id as string;
      await prisma.categoryChild.create({
        data: { name: `${PREFIX}adults`, experiencesCategoryId: id },
      });

      const updated = await request(server())
        .post(`${base}/Category/update/${id}`)
        .set(asAdmin())
        .field('name', `${PREFIX}tours 2`)
        .attach('image', PNG, png('n.png'))
        .expect(200);
      expect(updated.body.data.name).toBe(`${PREFIX}tours 2`);
      expect(existsSync(join(storageDir, created.body.data.image))).toBe(false);

      const tree = await request(server())
        .get('/api/v1/business/getCategoryWithChild')
        .set(asLessor())
        .expect(200);
      const found = (
        tree.body.data as { id: string; child: { name: string }[] }[]
      ).find((c) => c.id === id);
      expect(found?.child.map((c) => c.name)).toEqual([`${PREFIX}adults`]);
      const list = await request(server())
        .get(`${base}/Category/index`)
        .set(asAdmin())
        .expect(200);
      expect(Array.isArray(list.body.data)).toBe(true);

      await request(server())
        .delete(`${base}/Category/delete/${id}`)
        .set(asAdmin())
        .expect(200);
      const gone = await request(server())
        .delete(`${base}/Category/delete/${id}`)
        .set(asAdmin())
        .expect(404);
      expect(gone.body).toEqual({ success: false, message: 'not found data' });
    });

    it('manages features, exceptions and languages', async () => {
      const feature = await request(server())
        .post(`${base}/Feature/add`)
        .set(asAdmin())
        .send({ name: `${PREFIX}wifi` })
        .expect(201);
      expect(feature.body.data).toHaveProperty('created_at');
      await request(server())
        .post(`${base}/Feature/update/${feature.body.data.id}`)
        .set(asAdmin())
        .send({ name: `${PREFIX}fast wifi` })
        .expect(200);
      const exception = await request(server())
        .post(`${base}/Exception/add`)
        .set(asAdmin())
        .send({ name: `${PREFIX}pets` })
        .expect(201);
      expect(exception.body.data).not.toHaveProperty('created_at');
      await request(server())
        .post(`${base}/Language/add`)
        .set(asAdmin())
        .send({ name: `${PREFIX}french` })
        .expect(201);

      const languages = await request(server())
        .get(`${base}/Language/index`)
        .set(asAdmin())
        .query({ search: PREFIX, per_page: 1 })
        .expect(200);
      expect(languages.body.data).toMatchObject({ per_page: 1, total: 1 });
      await request(server())
        .delete(`${base}/Language/delete/${languages.body.data.data[0].id}`)
        .set(asAdmin())
        .expect(200);
      await request(server())
        .post(`${base}/Exception/update/9d2e313c-0000-4000-8000-000000000000`)
        .set(asAdmin())
        .send({ name: 'x' })
        .expect(404);
      await request(server())
        .delete(`${base}/Exception/delete/${exception.body.data.id}`)
        .set(asAdmin())
        .expect(200);
      await request(server())
        .delete(`${base}/Feature/delete/${feature.body.data.id}`)
        .set(asAdmin())
        .expect(200);
    });
  });

  describe('lessor routes', () => {
    let id: string;
    let languageId: string;
    let exceptionId: string;
    let featureId: string;
    let categoryId: string;
    let childId: string;

    beforeAll(async () => {
      languageId = (
        await prisma.language.create({ data: { name: `${PREFIX}arabic` } })
      ).id;
      exceptionId = (
        await prisma.experiencesException.create({
          data: { name: `${PREFIX}no pets` },
        })
      ).id;
      featureId = (
        await prisma.experiencesFeature.create({
          data: { name: `${PREFIX}guide` },
        })
      ).id;
      categoryId = (
        await prisma.experiencesCategory.create({
          data: { name: `${PREFIX}desert` },
        })
      ).id;
      childId = (
        await prisma.categoryChild.create({
          data: { name: `${PREFIX}kids`, experiencesCategoryId: categoryId },
        })
      ).id;
    });

    it('requires a business token', async () => {
      await request(server())
        .get('/api/v1/business/excitingExperience')
        .expect(401);
      await request(server())
        .post('/api/v1/business/excitingExperience/add')
        .set(admin.headers)
        .expect(401);
    });

    it('creates an experience with relations and images (201)', async () => {
      const res = await request(server())
        .post('/api/v1/business/excitingExperience/add')
        .set(asLessor())
        .field({
          title: `${PREFIX}safari`,
          special: '1',
          main_price: '120',
          child_price: '60.5',
          infant_price: '0',
          cancel_description: 'free',
          package_price: 'price',
          experiences_category_id: categoryId,
          'language[0]': languageId,
          'exceptions[0]': exceptionId,
          'features[0][id]': featureId,
          'features[0][title]': 'Guide included',
          'category_child[0][id]': childId,
          'category_child[0][count]': '3',
          'location[lng]': '46.7',
          'location[lat]': '24.7',
        })
        .attach('main_image', PNG, png('m.png'))
        .attach('images', PNG, png('i1.png'))
        .attach('images', PNG, png('i2.png'))
        .expect(201);
      expect(res.body.message).toBe('Data created successfully');
      id = res.body.data.id as string;
      expect(res.body.data).toMatchObject({
        special: 1,
        status: 1,
        main_price: '120',
        child_price: '60.5',
        user_id: lessor.id,
        reservation_type: 'auto',
      });
      expect(res.body.data.main_image).toMatch(
        /^images\/ExperienceSection\/Experience\/m_/,
      );

      const row = await prisma.excitingExperience.findUniqueOrThrow({
        where: { id },
        include: {
          languages: true,
          exceptions: true,
          features: true,
          categoryChildren: true,
          locations: true,
        },
      });
      expect([
        row.languages.length,
        row.exceptions.length,
        row.features.length,
        row.locations.length,
      ]).toEqual([1, 1, 1, 1]);
      expect(row.categoryChildren[0].count).toBe(3);
      expect(await prisma.image.count({ where: { imageableId: id } })).toBe(2);
    });

    it('answers 500 and keeps nothing when a required column is missing', async () => {
      const before = await prisma.excitingExperience.count();
      const res = await request(server())
        .post('/api/v1/business/excitingExperience/add')
        .set(asLessor())
        .send({ title: `${PREFIX}broken` })
        .expect(500);
      expect(res.body).toEqual({
        success: false,
        message: 'Some problem please try again',
      });
      expect(await prisma.excitingExperience.count()).toBe(before);
    });

    it('shows one, lists all or a page, and keeps configData shadowed (404)', async () => {
      const show = await request(server())
        .get(`/api/v1/business/excitingExperience/${id}`)
        .set(asLessor(other))
        .expect(200);
      expect(show.body.data.id).toBe(id);
      const shadowed = await request(server())
        .get('/api/v1/business/excitingExperience/configData')
        .set(asLessor())
        .expect(404);
      expect(shadowed.body).toEqual({
        success: false,
        message: 'not found data',
      });

      const all = await request(server())
        .get('/api/v1/business/excitingExperience')
        .set(asLessor())
        .expect(200);
      const item = (all.body.data as { id: string }[]).find((e) => e.id === id);
      expect(item).toMatchObject({
        status: 1,
        special: 1,
        main_price: '120',
        category: { id: categoryId, name: `${PREFIX}desert` },
      });
      const paged = await request(server())
        .get('/api/v1/business/excitingExperience')
        .set(asLessor())
        .query({ with_paginate: 'yes', per_page: 1 })
        .expect(200);
      expect(paged.body.data.per_page).toBe(15);
    });

    it('changes the status only for the owner', async () => {
      const bad = await request(server())
        .put(`/api/v1/business/excitingExperience/updateStatus/${id}`)
        .set(asLessor())
        .send({ status: 'maybe' })
        .expect(400);
      expect(bad.body.message).toBe('The status field must be true or false.');
      await request(server())
        .put(`/api/v1/business/excitingExperience/updateStatus/${id}`)
        .set(asLessor(other))
        .send({ status: false })
        .expect(404);
      const ok = await request(server())
        .put(`/api/v1/business/excitingExperience/updateStatus/${id}`)
        .set(asLessor())
        .send({ status: 0 })
        .expect(200);
      expect(ok.body).toEqual({ success: true, message: 'ok', data: true });
      expect(
        (await prisma.excitingExperience.findUniqueOrThrow({ where: { id } }))
          .status,
      ).toBe(false);
    });

    it('deletes only the own experience and removes its images', async () => {
      const row = await prisma.excitingExperience.findUniqueOrThrow({
        where: { id },
      });
      const images = await prisma.image.findMany({
        where: { imageableId: id },
      });
      await request(server())
        .delete(`/api/v1/business/excitingExperience/${id}`)
        .set(asLessor(other))
        .expect(404);
      const res = await request(server())
        .delete(`/api/v1/business/excitingExperience/${id}`)
        .set(asLessor())
        .expect(200);
      expect(res.body).toEqual({ success: true, message: 'ok', data: true });
      expect(await prisma.image.count({ where: { imageableId: id } })).toBe(0);
      expect(existsSync(join(storageDir, row.mainImage as string))).toBe(false);
      expect(existsSync(join(storageDir, images[0].url as string))).toBe(false);
      await request(server())
        .delete(`/api/v1/business/excitingExperience/${id}`)
        .set(asLessor())
        .expect(404);
    });
  });
});
