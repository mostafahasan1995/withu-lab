import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createWorld, World } from './world';

jest.setTimeout(60_000);

const DONE = 'The operation was successful.';
const tag = randomUUID().slice(0, 8);

describe('Warehouses, config and statistics (e2e)', () => {
  let world: World;
  let cityId: string;
  let taxId: string;
  const server = () => world.app.getHttpServer();
  const inventory = '/api/v1/business/ERP/Inventory';
  const warehouse = {
    name: 'Main store',
    phone: '0561112222',
    country: 'Saudi Arabia',
    street: 'King Fahd Rd',
    email: `main-${tag}@store.example`,
  };

  beforeAll(async () => {
    world = await createWorld();
    cityId = (
      await world.prisma.city.create({ data: { name: `WH city ${tag}` } })
    ).id;
    taxId = (
      await world.prisma.tax.create({
        data: { name: `WH VAT ${tag}`, value: '15' },
      })
    ).id;
  });

  afterAll(() =>
    world.close(async () => {
      await world.prisma.tax.deleteMany({ where: { id: taxId } });
      await world.prisma.city.deleteMany({ where: { id: cityId } });
    }),
  );

  it('requires a business token', async () => {
    await request(server()).get(`${inventory}/wareHouse`).expect(401);
    await request(server()).get(`${inventory}/getStatistics`).expect(401);
  });

  describe('warehouses', () => {
    let id: string;

    it('creates a warehouse (200 with the English text, like the old API)', async () => {
      const res = await request(server())
        .post(`${inventory}/wareHouse`)
        .set(world.headers)
        .send({ ...warehouse, city_id: cityId })
        .expect(200);
      expect(res.body).toMatchObject({
        success: true,
        message: DONE,
        data: {
          name: 'Main store',
          phone: '966561112222',
          user_id: world.userId,
          city_id: cityId,
        },
      });
      id = res.body.data.id;
    });

    it('validates fields, existing city and per-user unique phone and email', async () => {
      const missing = await request(server())
        .post(`${inventory}/wareHouse`)
        .set(world.headers)
        .send({})
        .expect(400);
      expect(missing.body.message).toContain('The name field is required.');
      expect(missing.body.message).toContain('The city id field is required.');

      const noCity = await request(server())
        .post(`${inventory}/wareHouse`)
        .set(world.headers)
        .send({
          ...warehouse,
          email: 'x@store.example',
          phone: '0561113333',
          city_id: randomUUID(),
        })
        .expect(400);
      expect(noCity.body.message).toBe('The selected city id is invalid.');

      const dup = await request(server())
        .post(`${inventory}/wareHouse`)
        .set(world.headers)
        .send({ ...warehouse, city_id: cityId })
        .expect(400);
      expect(dup.body.message).toBe('The phone must be unique for this user.');

      // Another user may use the same phone and email.
      await request(server())
        .post(`${inventory}/wareHouse`)
        .set(world.otherHeaders)
        .send({ ...warehouse, city_id: cityId })
        .expect(200);
    });

    it('lists with the city and the product count, searching by name', async () => {
      const list = await request(server())
        .get(`${inventory}/wareHouse?search=main&per_page=3`)
        .set(world.headers)
        .expect(200);
      expect(list.body.message).toBe(DONE);
      expect(list.body.data).toMatchObject({ per_page: 3, total: 1 });
      expect(list.body.data.data[0]).toMatchObject({
        id,
        products_count: 0,
        products: [],
        city: { id: cityId },
      });
      const none = await request(server())
        .get(`${inventory}/wareHouse?search=zzz`)
        .set(world.headers)
        .expect(200);
      expect(none.body.data.total).toBe(0);
    });

    it('shows a warehouse with its products, and null for a missing or foreign id', async () => {
      const unit = await world.prisma.productUnit.create({
        data: { userId: world.userId, name: 'Piece', symbol: 'pc' },
      });
      await world.prisma.product.create({
        data: {
          userId: world.userId,
          wareHouseId: id,
          name: 'Tea',
          code: 'T1',
          purchasePrice: '2.5',
          purchaseUnitId: unit.id,
          productUnitId: unit.id,
        },
      });
      const show = await request(server())
        .get(`${inventory}/wareHouse/${id}`)
        .set(world.headers)
        .expect(200);
      expect(show.body.data).toMatchObject({ id, products_count: 1 });
      expect(show.body.data.products[0]).toMatchObject({
        name: 'Tea',
        purchase_price: '2.50',
        purchase_unit: { id: unit.id },
        product_unit: { id: unit.id },
        product_brand: null,
        product_category: null,
      });

      for (const [headers, target] of [
        [world.otherHeaders, id],
        [world.headers, randomUUID()],
        [world.headers, 'not-a-uuid'],
      ] as const) {
        const res = await request(server())
          .get(`${inventory}/wareHouse/${target}`)
          .set(headers)
          .expect(200);
        expect(res.body.data).toBeNull();
      }
    });

    it('updates some fields and refuses another user', async () => {
      const updated = await request(server())
        .put(`${inventory}/wareHouse/${id}`)
        .set(world.headers)
        .send({ street: 'Olaya St' })
        .expect(200);
      expect(updated.body.data).toMatchObject({
        id,
        street: 'Olaya St',
        name: 'Main store',
      });

      const foreign = await request(server())
        .put(`${inventory}/wareHouse/${id}`)
        .set(world.otherHeaders)
        .send({ street: 'Hijack' })
        .expect(400);
      expect(foreign.body.message).toBe(
        'The selected record does not belong to the authenticated user.',
      );
    });
  });

  describe('invoices of a warehouse', () => {
    const morph =
      'App\\Models\\ERP\\Accounting\\ElectronicInvoices\\ElectronicInvoices';

    it('lists the sales e-invoices that sold its products, with only its lines', async () => {
      const main = await world.prisma.wareHouse.findFirstOrThrow({
        where: { userId: world.userId, deletedAt: null },
      });
      const tea = await world.prisma.product.findFirstOrThrow({
        where: { wareHouseId: main.id },
      });
      const second = await world.prisma.wareHouse.create({
        data: { userId: world.userId, name: 'Second store' },
      });
      const sugar = await world.prisma.product.create({
        data: {
          userId: world.userId,
          wareHouseId: second.id,
          name: 'Sugar',
          code: 'S1',
        },
      });
      const invoice = (total: string) =>
        world.prisma.electronicInvoice.create({
          data: {
            invoiceType: 'simplified',
            supplyDate: new Date('2026-12-01'),
            date: new Date('2026-12-01'),
            from: world.userId,
            paymentMethods: [],
            totalIncludingVat: total,
          },
        });
      const line = (invoiceId: string, item: { id: string; name: string }) =>
        world.prisma.electronicInvoiceProduct.create({
          data: {
            itemId: item.id,
            itemName: item.name,
            categoryName: '-',
            quantity: '1',
            invoiceableType: morph,
            invoiceableId: invoiceId,
          },
        });
      const purchases: string[] = [];
      const both = await invoice('20');
      const onlySugar = await invoice('5');
      try {
        await line(both.id, tea);
        await line(both.id, sugar);
        await line(onlySugar.id, sugar);

        const res = await request(server())
          .get(`${inventory}/wareHouse/${main.id}/invoices?per_page=10`)
          .set(world.headers)
          .expect(200);
        expect(res.body.message).toBe(DONE);
        expect(res.body.data).toMatchObject({ total: 1, per_page: 10 });
        expect(res.body.data.data[0]).toMatchObject({
          id: both.id,
          total_including_VAT: '20.00',
          invoice_type: 'simplified',
        });
        expect(
          res.body.data.data[0].products.map(
            (p: { item_id: string }) => p.item_id,
          ),
        ).toEqual([tea.id]);

        const other = await request(server())
          .get(`${inventory}/wareHouse/${second.id}/invoices`)
          .set(world.headers)
          .expect(200);
        expect(other.body.data.total).toBe(2);

        for (const [headers, target] of [
          [world.otherHeaders, main.id],
          [world.headers, 'not-a-uuid'],
        ] as const) {
          await request(server())
            .get(`${inventory}/wareHouse/${target}/invoices`)
            .set(headers)
            .expect(400);
        }
        await request(server())
          .get(`${inventory}/wareHouse/${main.id}/invoices`)
          .expect(401);

        // Purchase invoices (`type=purchases`): only this warehouse's lines, with the product name.
        const purchase = await world.prisma.accountingInvoice.create({
          data: {
            userId: world.userId,
            invoiceNumber: `P-${tag}`,
            supplierName: 'Tea supplier',
            totalBalance: '57.50',
          },
        });
        const returned = await world.prisma.accountingInvoice.create({
          data: {
            userId: world.userId,
            invoiceNumber: `R-${tag}`,
            type: 'returned',
          },
        });
        purchases.push(purchase.id, returned.id);
        await world.prisma.productInvoice.createMany({
          data: [
            {
              userId: world.userId,
              invoiceId: purchase.id,
              productId: tea.id,
              count: 20,
              total: '50',
            },
            {
              userId: world.userId,
              invoiceId: purchase.id,
              productId: sugar.id,
              count: 3,
              total: '7.5',
            },
            {
              userId: world.userId,
              invoiceId: returned.id,
              productId: tea.id,
              count: 1,
              total: '2.5',
            },
          ],
        });
        const bought = await request(server())
          .get(`${inventory}/wareHouse/${main.id}/invoices?type=purchases`)
          .set(world.headers)
          .expect(200);
        expect(bought.body.data.total).toBe(1);
        expect(bought.body.data.data[0]).toMatchObject({
          id: purchase.id,
          invoice_number: `P-${tag}`,
          supplier_name: 'Tea supplier',
          total_balance: '57.50',
          type: 'purchase',
        });
        expect(bought.body.data.data[0].products).toEqual([
          expect.objectContaining({
            product_id: tea.id,
            count: 20,
            product_name: 'Tea',
          }),
        ]);
        // Sales stay the default; another owner still gets 400.
        const sales = await request(server())
          .get(`${inventory}/wareHouse/${main.id}/invoices?type=sales`)
          .set(world.headers)
          .expect(200);
        expect(sales.body.data.data[0].id).toBe(both.id);
        await request(server())
          .get(`${inventory}/wareHouse/${main.id}/invoices?type=purchases`)
          .set(world.otherHeaders)
          .expect(400);
      } finally {
        await world.prisma.productInvoice.deleteMany({
          where: { invoiceId: { in: purchases } },
        });
        await world.prisma.accountingInvoice.deleteMany({
          where: { id: { in: purchases } },
        });
        await world.prisma.electronicInvoiceProduct.deleteMany({
          where: { invoiceableId: { in: [both.id, onlySugar.id] } },
        });
        await world.prisma.electronicInvoice.deleteMany({
          where: { id: { in: [both.id, onlySugar.id] } },
        });
        await world.prisma.product.delete({ where: { id: sugar.id } });
        await world.prisma.wareHouse.delete({ where: { id: second.id } });
      }
    });
  });

  describe('config and statistics', () => {
    it('lists the form lookups of the current user only, plus global taxes', async () => {
      await world.prisma.productBrand.createMany({
        data: [
          { userId: world.userId, name: 'Mine' },
          { userId: world.otherUserId, name: 'Theirs' },
        ],
      });
      const res = await request(server())
        .get(`${inventory}/wareHouse/config`)
        .set(world.headers)
        .expect(200);
      expect(res.body.message).toBe('The operation was successful');
      expect(Object.keys(res.body.data).sort()).toEqual([
        'payment_terms',
        'productBrands',
        'productCategories',
        'productUnits',
        'products',
        'suppliers',
        'taxes',
      ]);
      expect(
        res.body.data.productBrands.map((b: { name: string }) => b.name),
      ).toEqual(['Mine']);
      expect(
        res.body.data.taxes.some((t: { id: string }) => t.id === taxId),
      ).toBe(true);
      expect(res.body.data.products).toHaveLength(1);
    });

    it('reports stock and sales per warehouse', async () => {
      const res = await request(server())
        .get(`${inventory}/getStatistics`)
        .set(world.headers)
        .expect(200);
      expect(res.body.data.wareHouse_statistics).toEqual([
        {
          warehouse_name: 'Main store',
          total_invoice_sales: '0.00',
          total_products_count: 1,
        },
      ]);
      expect(res.body.data.products_statistics).toEqual([
        expect.objectContaining({
          product_name: 'Tea',
          warehouse_name: 'Main store',
          purchase_price: '2.50',
          count: 0,
        }),
      ]);
    });
  });

  it('soft-deletes only your own warehouse', async () => {
    const mine = await world.prisma.wareHouse.findFirstOrThrow({
      where: { userId: world.userId },
    });
    await request(server())
      .delete(`${inventory}/wareHouse/${mine.id}`)
      .set(world.otherHeaders)
      .expect(200);
    expect(
      await world.prisma.wareHouse.count({
        where: { id: mine.id, deletedAt: null },
      }),
    ).toBe(1);

    const res = await request(server())
      .delete(`${inventory}/wareHouse/${mine.id}`)
      .set(world.headers)
      .expect(200);
    expect(res.body).toMatchObject({ message: DONE, data: null });
    const list = await request(server())
      .get(`${inventory}/wareHouse`)
      .set(world.headers)
      .expect(200);
    expect(list.body.data.total).toBe(0);

    // The deleted warehouse's phone and email can be used again.
    const again = await request(server())
      .post(`${inventory}/wareHouse`)
      .set(world.headers)
      .send({
        ...warehouse,
        phone: mine.phone,
        email: mine.email,
        city_id: cityId,
      })
      .expect(200);
    expect(again.body.data).toMatchObject({
      phone: mine.phone,
      email: mine.email,
    });
  });
});
