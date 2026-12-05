import '../infra/storage-env';
import { randomUUID } from 'node:crypto';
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
});
