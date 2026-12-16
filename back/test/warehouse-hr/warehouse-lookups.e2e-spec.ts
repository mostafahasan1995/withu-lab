import { storageDir } from '../infra/storage-env';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { createWorld, World } from './world';

jest.setTimeout(60_000);

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('Warehouse lookups: categories, brands, units, suppliers (e2e)', () => {
  let world: World;
  const server = () => world.app.getHttpServer();
  const inventory = '/api/v1/business/ERP/Inventory';

  beforeAll(async () => {
    world = await createWorld();
  });

  afterAll(() => world.close());

  it('requires a business token', async () => {
    await request(server()).get(`${inventory}/productBrand`).expect(401);
    await request(server()).get('/api/v1/business/productCategory').expect(401);
  });

  describe('product categories (two route prefixes)', () => {
    let id: string;

    it('creates, lists (no pagination by default) and updates', async () => {
      const created = await request(server())
        .post(`${inventory}/productCategory`)
        .set(world.headers)
        .send({ name: 'Drinks' })
        .expect(201);
      expect(created.body).toMatchObject({
        message: 'Data created successfully',
        data: { name: 'Drinks', user_id: world.userId, deleted_at: null },
      });
      id = created.body.data.id;

      // The legacy prefix serves the same rows.
      const list = await request(server())
        .get('/api/v1/business/productCategory')
        .set(world.headers)
        .expect(200);
      expect(list.body.message).toBe('ok');
      expect(list.body.data.map((c: { id: string }) => c.id)).toEqual([id]);

      const paged = await request(server())
        .get(`${inventory}/productCategory?per_page=1`)
        .set(world.headers)
        .expect(200);
      expect(paged.body.data).toMatchObject({ per_page: 1, total: 1 });

      const updated = await request(server())
        .put(`/api/v1/business/productCategory/${id}`)
        .set(world.headers)
        .send({ name: 'Cold drinks' })
        .expect(200);
      expect(updated.body).toMatchObject({
        message: 'successfully',
        data: { id, name: 'Cold drinks' },
      });
    });

    it('requires a name, refuses other users and soft-deletes only your own', async () => {
      const noName = await request(server())
        .post(`${inventory}/productCategory`)
        .set(world.headers)
        .send({})
        .expect(400);
      expect(noName.body.message).toBe('The name field is required.');

      await request(server())
        .put(`${inventory}/productCategory/${id}`)
        .set(world.otherHeaders)
        .send({ name: 'Hijack' })
        .expect(400);
      await request(server())
        .delete(`${inventory}/productCategory/${id}`)
        .set(world.otherHeaders)
        .expect(200);
      expect(
        await world.prisma.productCategory.count({
          where: { id, deletedAt: null },
        }),
      ).toBe(1);

      const deleted = await request(server())
        .delete(`${inventory}/productCategory/${id}`)
        .set(world.headers)
        .expect(200);
      expect(deleted.body).toMatchObject({
        message: 'successfully',
        data: null,
      });
      const list = await request(server())
        .get(`${inventory}/productCategory`)
        .set(world.headers)
        .expect(200);
      expect(list.body.data).toEqual([]);
    });
  });

  describe('product brands', () => {
    it('creates with an image, updates, lists and deletes the image with the brand', async () => {
      const created = await request(server())
        .post(`${inventory}/productBrand`)
        .set(world.headers)
        .field('name', 'Acme')
        .field('description', 'Best brand')
        .attach('image', PNG, { filename: 'b.png', contentType: 'image/png' })
        .expect(201);
      expect(created.body.data.image).toMatch(
        /^images\/ERP\/Warehouse\/ProductBrand\/b_\d{14}_.*\.png$/,
      );
      const id = created.body.data.id;

      const updated = await request(server())
        .put(`${inventory}/productBrand/${id}`)
        .set(world.headers)
        .send({ name: 'Acme 2' })
        .expect(200);
      expect(updated.body.data).toMatchObject({
        name: 'Acme 2',
        description: 'Best brand',
      });

      const list = await request(server())
        .get(`${inventory}/productBrand`)
        .set(world.headers)
        .expect(200);
      expect(list.body.data).toHaveLength(1);

      await request(server())
        .delete(`${inventory}/productBrand/${id}`)
        .set(world.headers)
        .expect(200);
      expect(
        await world.prisma.productBrand.count({
          where: { id, deletedAt: null },
        }),
      ).toBe(0);
    });

    it('validates the fields and the image type', async () => {
      const missing = await request(server())
        .post(`${inventory}/productBrand`)
        .set(world.headers)
        .send({})
        .expect(400);
      expect(missing.body.message).toBe(
        'The name field is required. \n The description field is required.',
      );
      const notImage = await request(server())
        .post(`${inventory}/productBrand`)
        .set(world.headers)
        .field('name', 'X')
        .field('description', 'Y')
        .attach('image', Buffer.from('plain'), {
          filename: 'a.txt',
          contentType: 'text/plain',
        })
        .expect(400);
      expect(notImage.body.message).toBe('The image must be an image.');
    });

    it('has no GET {id} route: the old one always failed with a 500', async () => {
      await request(server())
        .get(`${inventory}/productBrand/${randomUUID()}`)
        .set(world.headers)
        .expect(404);
    });
  });

  describe('product units', () => {
    it('creates, updates (name and symbol both required), lists and deletes', async () => {
      const created = await request(server())
        .post(`${inventory}/productUnit`)
        .set(world.headers)
        .send({ name: 'Box', symbol: 'bx' })
        .expect(201);
      const id = created.body.data.id;
      expect(created.body.data).toMatchObject({ name: 'Box', symbol: 'bx' });

      const bad = await request(server())
        .put(`${inventory}/productUnit/${id}`)
        .set(world.headers)
        .send({ name: 'Crate' })
        .expect(400);
      expect(bad.body.message).toBe('The symbol field is required.');

      const updated = await request(server())
        .put(`${inventory}/productUnit/${id}`)
        .set(world.headers)
        .send({ name: 'Crate', symbol: 'cr' })
        .expect(200);
      expect(updated.body.data).toMatchObject({ name: 'Crate', symbol: 'cr' });

      const list = await request(server())
        .get(`${inventory}/productUnit`)
        .set(world.headers)
        .expect(200);
      expect(list.body.data).toHaveLength(1);
      await request(server())
        .delete(`${inventory}/productUnit/${id}`)
        .set(world.headers)
        .expect(200);
    });
  });

  describe('suppliers', () => {
    const supplier = {
      name: 'Gulf Foods',
      company_name: 'Gulf Foods Co',
      phone: '0551234567',
      email: 'sales@gulf.example',
      address: 'Riyadh',
      payment_method: 'cache',
    };
    let id: string;

    it('creates a supplier with a normalised phone', async () => {
      const created = await request(server())
        .post(`${inventory}/supplier`)
        .set(world.headers)
        .send(supplier)
        .expect(201);
      expect(created.body.data).toMatchObject({
        phone: '966551234567',
        payment_method: 'cache',
        user_id: world.userId,
      });
      id = created.body.data.id;
    });

    it('keeps phone and email unique per user, but not across users', async () => {
      const dup = await request(server())
        .post(`${inventory}/supplier`)
        .set(world.headers)
        .send(supplier)
        .expect(400);
      expect(dup.body.message).toBe('The phone must be unique for this user.');

      await request(server())
        .post(`${inventory}/supplier`)
        .set(world.otherHeaders)
        .send(supplier)
        .expect(201);
    });

    it('validates the payment method and phone', async () => {
      const res = await request(server())
        .post(`${inventory}/supplier`)
        .set(world.headers)
        .send({ ...supplier, payment_method: 'card', email: 'nope' })
        .expect(400);
      expect(res.body.message).toContain(
        'The selected payment method is invalid.',
      );
      expect(res.body.message).toContain(
        'The email must be a valid email address.',
      );

      const phone = await request(server())
        .post(`${inventory}/supplier`)
        .set(world.headers)
        .send({ ...supplier, phone: '12345' })
        .expect(400);
      expect(phone.body.message).toBe('The phone field is required.');
    });

    it('updates (only name required), lists and deletes', async () => {
      const updated = await request(server())
        .put(`${inventory}/supplier/${id}`)
        .set(world.headers)
        .send({ name: 'Gulf Foods 2' })
        .expect(200);
      expect(updated.body.data).toMatchObject({
        name: 'Gulf Foods 2',
        phone: '966551234567',
      });

      const list = await request(server())
        .get(`${inventory}/supplier`)
        .set(world.headers)
        .expect(200);
      expect(list.body.data).toHaveLength(1);

      await request(server())
        .delete(`${inventory}/supplier/${id}`)
        .set(world.headers)
        .expect(200);
      const after = await request(server())
        .get(`${inventory}/supplier`)
        .set(world.headers)
        .expect(200);
      expect(after.body.data).toEqual([]);
    });

    it('frees the phone and email of a deleted supplier', async () => {
      const again = await request(server())
        .post(`${inventory}/supplier`)
        .set(world.headers)
        .send(supplier)
        .expect(201);
      id = again.body.data.id;
    });

    it('searches by name, company, phone, email, address or readable id', async () => {
      const unique = (
        await request(server())
          .get(`${inventory}/supplier`)
          .set(world.headers)
          .expect(200)
      ).body.data[0].unique_id as string;
      const search = (text: string, headers = world.headers) =>
        request(server())
          .get(`${inventory}/supplier`)
          .query({ search: text })
          .set(headers)
          .expect(200);
      for (const text of [
        'gulf foods',
        'FOODS CO',
        '0551234567'.slice(1),
        'sales@',
        'riyadh',
        unique,
        `#${unique}`,
      ]) {
        const res = await search(text);
        expect(res.body.data.map((row: { id: string }) => row.id)).toEqual([
          id,
        ]);
      }
      expect((await search('nobody')).body.data).toEqual([]);
      const paged = await request(server())
        .get(`${inventory}/supplier`)
        .query({ search: 'gulf', per_page: 10 })
        .set(world.headers)
        .expect(200);
      expect(paged.body.data).toMatchObject({ total: 1, per_page: 10 });
    });
  });

  describe('list search, brand image replace / remove, delete while in use', () => {
    const ids = (res: request.Response) =>
      (res.body.data as { id: string }[]).map((row) => row.id);
    const search = (
      kind: string,
      text: string,
      headers = world.headers,
      perPage?: number,
    ) =>
      request(server())
        .get(`${inventory}/${kind}`)
        .query({ search: text, ...(perPage ? { per_page: perPage } : {}) })
        .set(headers)
        .expect(200);

    it('searches categories by name or readable id, only your own', async () => {
      const make = async (name: string, headers = world.headers) =>
        (
          await request(server())
            .post(`${inventory}/productCategory`)
            .set(headers)
            .send({ name })
            .expect(201)
        ).body.data as { id: string; unique_id: string };
      const fruit = await make('Fresh Fruit');
      await make('Bakery');
      await make('Fresh Fruit', world.otherHeaders);

      expect(ids(await search('productCategory', 'fresh'))).toEqual([fruit.id]);
      expect(ids(await search('productCategory', fruit.unique_id))).toEqual([
        fruit.id,
      ]);
      expect(
        ids(await search('productCategory', `#${fruit.unique_id}`)),
      ).toEqual([fruit.id]);
      expect((await search('productCategory', 'nothing')).body.data).toEqual(
        [],
      );
      // The legacy prefix searches too; a page answers its total.
      const legacy = await request(server())
        .get('/api/v1/business/productCategory')
        .query({ search: 'FRUIT' })
        .set(world.headers)
        .expect(200);
      expect(ids(legacy)).toEqual([fruit.id]);
      const paged = await search('productCategory', 'fresh', world.headers, 5);
      expect(paged.body.data).toMatchObject({ total: 1, per_page: 5 });
    });

    it('searches units by name, symbol or readable id', async () => {
      const kg = (
        await request(server())
          .post(`${inventory}/productUnit`)
          .set(world.headers)
          .send({ name: 'Kilogram', symbol: 'kg' })
          .expect(201)
      ).body.data as { id: string; unique_id: string };
      await request(server())
        .post(`${inventory}/productUnit`)
        .set(world.headers)
        .send({ name: 'Piece', symbol: 'pc' })
        .expect(201);
      await request(server())
        .post(`${inventory}/productUnit`)
        .set(world.otherHeaders)
        .send({ name: 'Kilogram', symbol: 'kg' })
        .expect(201);

      expect(ids(await search('productUnit', 'kilo'))).toEqual([kg.id]);
      expect(ids(await search('productUnit', 'KG'))).toEqual([kg.id]);
      expect(ids(await search('productUnit', `#${kg.unique_id}`))).toEqual([
        kg.id,
      ]);
      expect((await search('productUnit', 'litre')).body.data).toEqual([]);
    });

    it('searches brands by name, description or readable id', async () => {
      const brand = (
        await request(server())
          .post(`${inventory}/productBrand`)
          .set(world.headers)
          .send({ name: 'Nadec', description: 'Dairy from Riyadh' })
          .expect(201)
      ).body.data as { id: string; unique_id: string };
      expect(ids(await search('productBrand', 'nad'))).toEqual([brand.id]);
      expect(ids(await search('productBrand', 'dairy'))).toEqual([brand.id]);
      expect(ids(await search('productBrand', brand.unique_id))).toEqual([
        brand.id,
      ]);
      expect(
        (await search('productBrand', 'nadec', world.otherHeaders)).body.data,
      ).toEqual([]);
    });

    // The second account owns the rows of the next two tests: the first one is near the API's
    // limit of 60 calls a minute by now.
    it('replaces, then removes, the image of a brand (old files deleted)', async () => {
      const OWNER = world.otherHeaders;
      const created = await request(server())
        .post(`${inventory}/productBrand`)
        .set(OWNER)
        .field('name', 'Almarai')
        .field('description', 'Milk')
        .attach('image', PNG, { filename: 'a.png', contentType: 'image/png' })
        .expect(201);
      const id = created.body.data.id as string;
      const first = created.body.data.image as string;
      expect(existsSync(join(storageDir, first))).toBe(true);

      // A new image replaces the old one, even with remove_image.
      const replaced = await request(server())
        .put(`${inventory}/productBrand/${id}`)
        .set(OWNER)
        .field('name', 'Almarai')
        .field('remove_image', '1')
        .attach('image', PNG, { filename: 'n.png', contentType: 'image/png' })
        .expect(200);
      const second = replaced.body.data.image as string;
      expect(second).toMatch(/^images\/ERP\/Warehouse\/ProductBrand\/n_/);
      expect(existsSync(join(storageDir, first))).toBe(false);
      expect(existsSync(join(storageDir, second))).toBe(true);

      // Without remove_image the image stays.
      const kept = await request(server())
        .put(`${inventory}/productBrand/${id}`)
        .set(OWNER)
        .field('description', 'Fresh milk')
        .expect(200);
      expect(kept.body.data).toMatchObject({
        image: second,
        description: 'Fresh milk',
      });

      const bad = await request(server())
        .put(`${inventory}/productBrand/${id}`)
        .set(OWNER)
        .send({ remove_image: 'maybe' })
        .expect(400);
      expect(bad.body.message).toBe(
        'The remove image field must be true or false.',
      );

      // The first account cannot remove it.
      await request(server())
        .put(`${inventory}/productBrand/${id}`)
        .set(world.headers)
        .send({ remove_image: true })
        .expect(400);

      const removed = await request(server())
        .put(`${inventory}/productBrand/${id}`)
        .set(OWNER)
        .field('remove_image', 'true')
        .expect(200);
      expect(removed.body.data).toMatchObject({ name: 'Almarai', image: null });
      expect(existsSync(join(storageDir, second))).toBe(false);
      expect(
        (await world.prisma.productBrand.findUnique({ where: { id } }))?.image,
      ).toBeNull();
    });

    it('deletes a category, brand or unit that a product still uses (soft delete; the product keeps it)', async () => {
      const [category, brand, unit] = await Promise.all([
        world.prisma.productCategory.create({
          data: { userId: world.otherUserId, name: 'Used category' },
        }),
        world.prisma.productBrand.create({
          data: { userId: world.otherUserId, name: 'Used brand' },
        }),
        world.prisma.productUnit.create({
          data: { userId: world.otherUserId, name: 'Used unit', symbol: 'uu' },
        }),
      ]);
      const product = await world.prisma.product.create({
        data: {
          userId: world.otherUserId,
          name: 'Milk 1L',
          code: `P-${randomUUID().slice(0, 6)}`,
          productCategoryId: category.id,
          productBrandId: brand.id,
          productUnitId: unit.id,
          purchaseUnitId: unit.id,
        },
      });
      for (const [kind, id] of [
        ['productCategory', category.id],
        ['productBrand', brand.id],
        ['productUnit', unit.id],
      ]) {
        await request(server())
          .delete(`${inventory}/${kind}/${id}`)
          .set(world.otherHeaders)
          .expect(200);
      }
      const [c, b, u] = await Promise.all([
        world.prisma.productCategory.findUnique({ where: { id: category.id } }),
        world.prisma.productBrand.findUnique({ where: { id: brand.id } }),
        world.prisma.productUnit.findUnique({ where: { id: unit.id } }),
      ]);
      expect([c?.deletedAt, b?.deletedAt, u?.deletedAt]).toEqual([
        expect.any(Date),
        expect.any(Date),
        expect.any(Date),
      ]);
      expect(
        await world.prisma.product.findUnique({ where: { id: product.id } }),
      ).toMatchObject({
        productCategoryId: category.id,
        productBrandId: brand.id,
        productUnitId: unit.id,
        deletedAt: null,
      });
    });
  });
});
