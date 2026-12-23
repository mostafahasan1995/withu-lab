import '../infra/storage-env';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { JOURNAL_SOURCE } from '../../src/accounting/posting/source-types';
import { createWorld, World } from './world';

jest.setTimeout(60_000);

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const tag = randomUUID().slice(0, 8);

describe('Products and stock counts (e2e)', () => {
  let world: World;
  let taxId: string;
  let unitId: string;
  let brandId: string;
  let categoryId: string;
  let warehouseId: string;
  const server = () => world.app.getHttpServer();
  const inventory = '/api/v1/business/ERP/Inventory';

  const productBody = () => ({
    account_tree_id: world.accountId,
    name: 'Cola',
    details: '330 ml can',
    code: `COLA-${tag}`,
    purchase_price: 2.5,
    for_sale: true,
    selling_price: 4,
    tax_id: taxId,
    purchase_unit_id: unitId,
    product_unit_id: unitId,
    alert_quantity: 5,
    tax_type: 'excluded',
    product_brand_id: brandId,
    product_category_id: categoryId,
    ware_house_id: warehouseId,
    product_type: 'product',
  });

  beforeAll(async () => {
    world = await createWorld();
    const { prisma, userId } = world;
    taxId = (
      await prisma.tax.create({ data: { name: `WH VAT ${tag}`, value: '15' } })
    ).id;
    unitId = (
      await prisma.productUnit.create({
        data: { userId, name: 'Piece', symbol: 'pc' },
      })
    ).id;
    brandId = (
      await prisma.productBrand.create({ data: { userId, name: 'Fizz' } })
    ).id;
    categoryId = (
      await prisma.productCategory.create({ data: { userId, name: 'Soda' } })
    ).id;
    warehouseId = (
      await prisma.wareHouse.create({ data: { userId, name: 'Depot' } })
    ).id;
    // Approving a count posts to the business' inventory account (role `inventory`).
    await prisma.accountTree.create({
      data: {
        position: 2,
        nameEn: 'Inventory',
        nameAr: 'المخزون',
        code: `INV-${tag}`,
        accountKey: 'inventory',
        canReceiveAndPay: true,
        accountNature: 'debit',
        userId,
      },
    });
  });

  afterAll(() =>
    world.close(async () => {
      await world.prisma.tax.deleteMany({ where: { id: taxId } });
    }),
  );

  it('requires a business token', async () => {
    await request(server()).get(`${inventory}/product`).expect(401);
    await request(server()).get(`${inventory}/stocking`).expect(401);
  });

  describe('products', () => {
    let id: string;

    it('creates a product with an image and a unit price: {product, units}', async () => {
      const res = await request(server())
        .post(`${inventory}/product`)
        .set(world.headers)
        .field(productBody() as unknown as Record<string, string>)
        .field('units[0][price_type]', 'unit')
        .field('units[0][selling_price_tax]', '1')
        .field('units[0][selling_price]', '90')
        .field('units[0][main_unit_id]', unitId)
        .field('units[0][product_unit_id]', unitId)
        .field('units[0][purchase_price]', '60')
        .field('units[0][purchase_price_tax]', '0')
        .attach('image', PNG, { filename: 'c.png', contentType: 'image/png' })
        .expect(201);
      expect(res.body.message).toBe('Data created successfully');
      expect(res.body.data.product).toMatchObject({
        name: 'Cola',
        purchase_price: '2.50',
        selling_price: '4.00',
        for_sale: true,
        count: 0,
        product_type: 'product',
        user_id: world.userId,
      });
      expect(res.body.data.product.image).toMatch(
        /^images\/ERP\/Warehouse\/Products\/c_\d{14}_.*\.png$/,
      );
      expect(res.body.data.units).toHaveLength(1);
      expect(res.body.data.units[0]).toMatchObject({
        price_type: 'unit',
        selling_price: '90.00',
        purchase_price_tax: false,
      });
      expect(res.body.data.product_combined).toBeUndefined();
      id = res.body.data.product.id;
    });

    it('creates a combined product from existing products', async () => {
      const res = await request(server())
        .post(`${inventory}/product`)
        .set(world.headers)
        .send({
          ...productBody(),
          name: 'Cola pack',
          code: `PACK-${tag}`,
          product_type: 'combined',
          product_combined: [{ sub_product_id: id, count: 6 }],
        })
        .expect(201);
      expect(res.body.data.product_combined).toHaveLength(1);
      expect(res.body.data.product_combined[0]).toMatchObject({
        sub_product_id: id,
        count: 6,
      });
    });

    it('applies the required_if rules and checks that referenced rows exist', async () => {
      const omitted = ['purchase_price', 'selling_price', 'ware_house_id'];
      const rest = Object.fromEntries(
        Object.entries(productBody()).filter(([key]) => !omitted.includes(key)),
      );
      const missing = await request(server())
        .post(`${inventory}/product`)
        .set(world.headers)
        .send({ ...rest, for_sale: true })
        .expect(400);
      expect(missing.body.message).toContain(
        'The purchase price field is required.',
      );
      expect(missing.body.message).toContain(
        'The selling price field is required.',
      );
      expect(missing.body.message).toContain(
        'The ware house id field is required.',
      );

      const noCombined = await request(server())
        .post(`${inventory}/product`)
        .set(world.headers)
        .send({ ...productBody(), product_type: 'combined' })
        .expect(400);
      expect(noCombined.body.message).toBe(
        'The product combined field is required.',
      );

      const unknown = await request(server())
        .post(`${inventory}/product`)
        .set(world.headers)
        .send({
          ...productBody(),
          tax_id: randomUUID(),
          product_brand_id: randomUUID(),
        })
        .expect(400);
      expect(unknown.body.message).toContain('The selected tax id is invalid.');
      expect(unknown.body.message).toContain(
        'The selected product brand id is invalid.',
      );
    });

    it('lists all products by default and only sellable stock with `type`, with unit prices', async () => {
      const all = await request(server())
        .get(`${inventory}/product`)
        .set(world.headers)
        .expect(200);
      expect(all.body.message).toBe('ok');
      expect(all.body.data).toHaveLength(2);

      const none = await request(server())
        .get(`${inventory}/product?type=1`)
        .set(world.headers)
        .expect(200);
      expect(none.body.data).toEqual([]);

      await world.prisma.product.update({ where: { id }, data: { count: 8 } });
      const sellable = await request(server())
        .get(`${inventory}/product?type=1`)
        .set(world.headers)
        .expect(200);
      expect(sellable.body.data).toHaveLength(1);
      expect(sellable.body.data[0].product_units_pivot).toHaveLength(1);

      const paged = await request(server())
        .get(`${inventory}/product?per_page=1`)
        .set(world.headers)
        .expect(200);
      expect(paged.body.data).toMatchObject({ per_page: 1, total: 2 });
    });

    it('shows a product with account and category, and null for an unknown id (also `details`)', async () => {
      const show = await request(server())
        .get(`${inventory}/product/${id}`)
        .set(world.headers)
        .expect(200);
      expect(show.body.data).toMatchObject({
        id,
        account_tree: { id: world.accountId },
        product_category: { id: categoryId },
      });
      // `product/details` is shadowed by `product/{id}` in the old API too.
      const details = await request(server())
        .get(`${inventory}/product/details`)
        .set(world.headers)
        .expect(200);
      expect(details.body.data).toBeNull();
    });

    it('updates a product (product_type stays required) and refuses other users', async () => {
      const bad = await request(server())
        .put(`${inventory}/product/${id}`)
        .set(world.headers)
        .send({ name: 'Cola zero' })
        .expect(400);
      expect(bad.body.message).toBe('The product type field is required.');

      const updated = await request(server())
        .put(`${inventory}/product/${id}`)
        .set(world.headers)
        .send({
          name: 'Cola zero',
          purchase_price: '3',
          product_type: 'product',
        })
        .expect(200);
      expect(updated.body).toMatchObject({
        message: 'successfully',
        data: {
          id,
          name: 'Cola zero',
          purchase_price: '3.00',
          selling_price: '4.00',
        },
      });

      await request(server())
        .put(`${inventory}/product/${id}`)
        .set(world.otherHeaders)
        .send({ name: 'Hijack', product_type: 'product' })
        .expect(400);
    });

    it('lists each product with its units, category, brand and warehouse names (web list)', async () => {
      const all = await request(server())
        .get(`${inventory}/product?per_page=10`)
        .set(world.headers)
        .expect(200);
      const cola = (all.body.data.data as Record<string, unknown>[]).find(
        (row) => row.id === id,
      );
      expect(cola).toMatchObject({
        product_unit: { id: unitId, name: 'Piece', symbol: 'pc' },
        purchase_unit: { id: unitId, name: 'Piece', symbol: 'pc' },
        product_category: { id: categoryId, name: 'Soda' },
        product_brand: { id: brandId, name: 'Fizz' },
        ware_house: { id: warehouseId, name: 'Depot' },
      });
    });

    it('searches the list by name, code or readable id, only in the own products', async () => {
      const search = async (text: string, headers = world.headers) =>
        (
          await request(server())
            .get(`${inventory}/product`)
            .query({ search: text, per_page: 10 })
            .set(headers)
            .expect(200)
        ).body.data.data.map((row: { id: string }) => row.id) as string[];
      const pack = await world.prisma.product.findFirstOrThrow({
        where: { code: `PACK-${tag}` },
      });
      expect(await search('zero')).toEqual([id]);
      expect(await search(`pack-${tag}`)).toEqual([pack.id]);
      expect(await search(`#${pack.uniqueId}`)).toEqual([pack.id]);
      expect((await search(tag)).sort()).toEqual([id, pack.id].sort());
      expect(await search('nothing like it')).toEqual([]);
      expect(await search('zero', world.otherHeaders)).toEqual([]);
    });

    it('updates the selling price, tax and account (new optional fields), checked like the store', async () => {
      const otherTax = await world.prisma.tax.create({
        data: { name: `WH zero ${tag}`, value: '0' },
      });
      const updated = await request(server())
        .put(`${inventory}/product/${id}`)
        .set(world.headers)
        .send({
          selling_price: '5.5',
          tax_id: otherTax.id,
          account_tree_id: world.accountId,
          product_type: 'product',
        })
        .expect(200);
      expect(updated.body.data).toMatchObject({
        selling_price: '5.50',
        tax_id: otherTax.id,
        account_tree_id: world.accountId,
      });
      const bad = await request(server())
        .put(`${inventory}/product/${id}`)
        .set(world.headers)
        .send({ tax_id: randomUUID(), product_type: 'product' })
        .expect(400);
      expect(bad.body.message).toBe('The selected tax id is invalid.');
      // Back to the first tax, so the stock counts below keep their numbers.
      await request(server())
        .put(`${inventory}/product/${id}`)
        .set(world.headers)
        .send({ selling_price: 4, tax_id: taxId, product_type: 'product' })
        .expect(200);
      await world.prisma.tax.delete({ where: { id: otherTax.id } });
    });

    it('deletes a product (soft) and removes it from the lists', async () => {
      const pack = await world.prisma.product.findFirstOrThrow({
        where: { code: `PACK-${tag}` },
      });
      const res = await request(server())
        .delete(`${inventory}/product/${pack.id}`)
        .set(world.headers)
        .expect(200);
      expect(res.body).toMatchObject({ message: 'successfully', data: null });
      const list = await request(server())
        .get(`${inventory}/product`)
        .set(world.headers)
        .expect(200);
      expect(list.body.data.map((p: { id: string }) => p.id)).toEqual([id]);
    });
  });

  describe('stock counts', () => {
    let tea: string;
    let stockingId: string;

    const countBody = (
      lines: { id: string; current: number; actual: number }[],
    ) =>
      lines.reduce(
        (req, line, i) =>
          req
            .field(`products[${i}][product_id]`, line.id)
            .field(`products[${i}][current_quantity]`, String(line.current))
            .field(`products[${i}][actual_quantity]`, String(line.actual)),
        request(server())
          .post(`${inventory}/stocking`)
          .set(world.headers)
          .field('ware_house_id', warehouseId)
          .field('date', '2025-03-20')
          .field('revenue_excess_quantities', world.accountId)
          .field('cost_missing_quantities', world.accountId)
          .field('description', 'Monthly count'),
      );

    it('values the excess and missing quantities at the purchase price', async () => {
      const cola = await world.prisma.product.findFirstOrThrow({
        where: { code: `COLA-${tag}` },
      });
      tea = (
        await world.prisma.product.create({
          data: {
            userId: world.userId,
            name: 'Tea',
            code: `TEA-${tag}`,
            purchasePrice: '4',
          },
        })
      ).id;

      // Cola costs 3.00 now: +4 pieces = +12.00. Tea costs 4.00: -3 pieces = -12.00.
      const res = await countBody([
        { id: cola.id, current: 10, actual: 14 },
        { id: tea, current: 5, actual: 2 },
      ])
        .attach('file', PNG, {
          filename: 'count.png',
          contentType: 'image/png',
        })
        .expect(201);
      expect(res.body.message).toBe('Data created successfully');
      expect(res.body.data).toMatchObject({
        date: '2025-03-20',
        excess_quantity_amount: '12.00',
        missing_quantity_amount: '-12.00',
        is_draft: false,
      });
      expect(res.body.data.products).toEqual([
        {
          product_id: cola.id,
          current_quantity: 10,
          actual_quantity: 14,
          difference: 4,
          price: '3.00',
        },
        {
          product_id: tea,
          current_quantity: 5,
          actual_quantity: 2,
          difference: -3,
          price: '4.00',
        },
      ]);
      expect(res.body.data.file).toMatch(
        /^images\/ERP\/Warehouse\/Stocking\/count_\d{14}_.*\.png$/,
      );
      stockingId = res.body.data.id;

      // Saving without a draft approves at once: stock becomes the counted quantities...
      expect(
        (
          await world.prisma.product.findUniqueOrThrow({
            where: { id: cola.id },
          })
        ).count,
      ).toBe(14);
      expect(
        (await world.prisma.product.findUniqueOrThrow({ where: { id: tea } }))
          .count,
      ).toBe(2);
      // ...and one balanced journal is posted for the surplus and the shortage.
      const journal = await world.prisma.journal.findFirstOrThrow({
        where: { sourceType: JOURNAL_SOURCE.STOCKING, sourceId: stockingId },
        include: { lines: true },
      });
      const total = (side: 'debit' | 'credit') =>
        journal.lines.reduce((sum, line) => sum + Number(line[side]), 0);
      expect(total('debit')).toBeCloseTo(total('credit'));
      expect(total('debit')).toBeCloseTo(24); // inventory +12 surplus, cost 12 shortage
    });

    it('requires the file, a known warehouse of yours and existing products', async () => {
      const noFile = await countBody([
        { id: tea, current: 1, actual: 1 },
      ]).expect(400);
      expect(noFile.body.message).toBe('The file field is required.');

      const foreign = await request(server())
        .post(`${inventory}/stocking`)
        .set(world.otherHeaders)
        .send({
          ware_house_id: warehouseId,
          revenue_excess_quantities: world.accountId,
          cost_missing_quantities: world.accountId,
          products: [
            { product_id: tea, current_quantity: 1, actual_quantity: 1 },
          ],
        })
        .expect(400);
      expect(foreign.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );

      const unknown = await countBody([
        { id: randomUUID(), current: 1, actual: 2 },
      ])
        .attach('file', PNG, { filename: 'c.png', contentType: 'image/png' })
        .expect(400);
      expect(unknown.body.message).toBe(
        'The selected products.0.product id is invalid.',
      );
    });

    it('lists, shows and deletes a count with its file', async () => {
      const list = await request(server())
        .get(`${inventory}/stocking`)
        .set(world.headers)
        .expect(200);
      expect(list.body.data.map((s: { id: string }) => s.id)).toEqual([
        stockingId,
      ]);

      const show = await request(server())
        .get(`${inventory}/stocking/${stockingId}`)
        .set(world.headers)
        .expect(200);
      expect(show.body.data.id).toBe(stockingId);
      const foreign = await request(server())
        .get(`${inventory}/stocking/${stockingId}`)
        .set(world.otherHeaders)
        .expect(200);
      expect(foreign.body.data).toBeNull();

      const deleted = await request(server())
        .delete(`${inventory}/stocking/${stockingId}`)
        .set(world.headers)
        .expect(200);
      expect(deleted.body).toMatchObject({ message: 'ok', data: null });
      expect(
        await world.prisma.stocking.count({ where: { id: stockingId } }),
      ).toBe(0);
    });
  });

  describe('draft and approval', () => {
    let apple: string;
    let revenueId: string;
    let costId: string;
    let draftId: string;

    const draftCount = (
      lines: { id: string; current: number; actual: number }[],
    ) =>
      lines.reduce(
        (req, line, i) =>
          req
            .field(`products[${i}][product_id]`, line.id)
            .field(`products[${i}][current_quantity]`, String(line.current))
            .field(`products[${i}][actual_quantity]`, String(line.actual)),
        request(server())
          .post(`${inventory}/stocking`)
          .set(world.headers)
          .field('ware_house_id', warehouseId)
          .field('date', '2025-04-01')
          .field('is_draft', '1')
          .field('revenue_excess_quantities', revenueId)
          .field('cost_missing_quantities', costId)
          .field('description', 'Draft count'),
      );

    beforeAll(async () => {
      const { prisma, userId } = world;
      const makeAccount = async (name: string) =>
        (
          await prisma.accountTree.create({
            data: {
              position: 3,
              nameEn: name,
              nameAr: name,
              code: `${name}-${tag}`,
              canReceiveAndPay: true,
              accountNature: 'credit',
              userId,
            },
          })
        ).id;
      revenueId = await makeAccount('Surplus');
      costId = await makeAccount('Shortage');
      apple = (
        await prisma.product.create({
          data: {
            userId,
            name: 'Apple',
            code: `APPLE-${tag}`,
            purchasePrice: '5',
            count: 20,
          },
        })
      ).id;
    });

    it('saves a draft without touching the stock or the books', async () => {
      const res = await draftCount([{ id: apple, current: 20, actual: 12 }])
        .attach('file', PNG, {
          filename: 'draft.png',
          contentType: 'image/png',
        })
        .expect(201);
      expect(res.body.data).toMatchObject({
        is_draft: true,
        // (12 - 20) * 5 = -40
        missing_quantity_amount: '-40.00',
        excess_quantity_amount: '0.00',
      });
      draftId = res.body.data.id;
      // Stock is untouched and nothing is posted yet.
      expect(
        (await world.prisma.product.findUniqueOrThrow({ where: { id: apple } }))
          .count,
      ).toBe(20);
      expect(
        await world.prisma.journal.count({
          where: { sourceType: JOURNAL_SOURCE.STOCKING, sourceId: draftId },
        }),
      ).toBe(0);
    });

    it('approves the draft: counted quantity becomes the stock and a journal is posted', async () => {
      const res = await request(server())
        .patch(`${inventory}/stocking/${draftId}/approve`)
        .set(world.headers)
        .expect(200);
      expect(res.body).toMatchObject({
        message: 'Data updated successfully',
        data: { is_draft: false },
      });
      // Apple counted at 12: the shortage of 8 pieces leaves the stock.
      expect(
        (await world.prisma.product.findUniqueOrThrow({ where: { id: apple } }))
          .count,
      ).toBe(12);
      // Shortage of 40.00: Dr the cost account, Cr inventory.
      const journal = await world.prisma.journal.findFirstOrThrow({
        where: { sourceType: JOURNAL_SOURCE.STOCKING, sourceId: draftId },
        include: { lines: true },
      });
      const costLine = journal.lines.find((l) => l.accountTreeId === costId);
      expect(Number(costLine?.debit)).toBeCloseTo(40);
      const debit = journal.lines.reduce((s, l) => s + Number(l.debit), 0);
      const credit = journal.lines.reduce((s, l) => s + Number(l.credit), 0);
      expect(debit).toBeCloseTo(credit);
      expect(debit).toBeCloseTo(40);
    });

    it('refuses to approve a count that is already approved', async () => {
      const again = await request(server())
        .patch(`${inventory}/stocking/${draftId}/approve`)
        .set(world.headers)
        .expect(400);
      expect(again.body.message).toBe('warehouse.stocking_already_approved');
    });

    it('does not approve another business\u2019 count', async () => {
      const draft = await draftCount([{ id: apple, current: 12, actual: 10 }])
        .attach('file', PNG, { filename: 'd2.png', contentType: 'image/png' })
        .expect(201);
      await request(server())
        .patch(`${inventory}/stocking/${draft.body.data.id}/approve`)
        .set(world.otherHeaders)
        .expect(400);
      // The other business cannot see it, so the stock is still the draft's starting stock.
      expect(
        (await world.prisma.product.findUniqueOrThrow({ where: { id: apple } }))
          .count,
      ).toBe(12);
    });
  });
});
