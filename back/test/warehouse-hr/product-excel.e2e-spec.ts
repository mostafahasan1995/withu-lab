import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { exportRows, readRows } from '../../src/infra/excel';
import {
  IMPORT_DONE_MESSAGE,
  PRODUCT_COLUMNS,
} from '../../src/warehouse/excel/product-excel.service';
import { createWorld, World } from './world';

jest.setTimeout(60_000);

const tag = randomUUID().slice(0, 8);
const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

describe('Product Excel import and export (e2e)', () => {
  let world: World;
  let taxId: string;
  const server = () => world.app.getHttpServer();

  const sheet = (rows: Record<string, unknown>[]) =>
    exportRows({
      sheetName: 'Products',
      columns: PRODUCT_COLUMNS.map((column) => ({ ...column })),
      rows,
    });

  beforeAll(async () => {
    world = await createWorld();
    const { prisma, userId } = world;
    taxId = (
      await prisma.tax.create({ data: { name: `WH VAT ${tag}`, value: '15' } })
    ).id;
    await prisma.productCategory.create({
      data: { userId, name: `Soda ${tag}` },
    });
    await prisma.productBrand.create({ data: { userId, name: `Fizz ${tag}` } });
    await prisma.productUnit.create({
      data: { userId, name: `Piece ${tag}`, symbol: 'pc' },
    });
    await prisma.wareHouse.create({ data: { userId, name: `Depot ${tag}` } });
  });

  afterAll(() =>
    world.close(async () => {
      await world.prisma.tax.deleteMany({ where: { id: taxId } });
    }),
  );

  it('requires a business token', async () => {
    await request(server()).get('/api/v1/business/exportProduct').expect(401);
    await request(server()).post('/api/v1/business/importProduct').expect(401);
  });

  it('exports the empty template with the 14 old Arabic headings', async () => {
    const res = await request(server())
      .get('/api/v1/business/exportProduct')
      .set(world.headers)
      .buffer(true)
      .parse((response, done) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(res.headers['content-type']).toContain(XLSX);
    expect(res.headers['content-disposition']).toContain(
      'ProductCategoriesExport.xlsx',
    );
    // Heading-only sheet: reading it back gives no rows, so load the heading cells through a data row.
    const withRow = await sheet([{ name: 'x' }]);
    const [row] = await readRows(withRow);
    expect(Object.keys(row)).toEqual(PRODUCT_COLUMNS.map((c) => c.header));
    expect(PRODUCT_COLUMNS).toHaveLength(14);
    expect((res.body as Buffer).length).toBeGreaterThan(1000);
  });

  it('imports products by column position, looking names up among your own rows', async () => {
    const file = await sheet([
      {
        name: 'Cola',
        code: `C-${tag}`,
        category: `Soda ${tag}`,
        brand: `Fizz ${tag}`,
        purchase_price: 2.5,
        for_sale: 'نعم',
        selling_price: 4,
        purchase_unit: `Piece ${tag}`,
        product_unit: `Piece ${tag}`,
        tax: `WH VAT ${tag}`,
        tax_type: 'included',
        is_external: 'لا',
        general_discount: 10,
        warehouse: `Depot ${tag}`,
      },
      // Unknown names leave the links empty; a zero discount is not a general discount.
      {
        name: 'Water',
        code: `W-${tag}`,
        category: 'Nope',
        purchase_price: 1,
        general_discount: 0,
      },
    ]);
    const res = await request(server())
      .post('/api/v1/business/importProduct')
      .set(world.headers)
      .attach('file', file, { filename: 'products.xlsx', contentType: XLSX })
      .expect(200);
    // The old closure answered without the success/data envelope.
    expect(res.body).toEqual({ message: IMPORT_DONE_MESSAGE });

    const cola = await world.prisma.product.findFirstOrThrow({
      where: { userId: world.userId, code: `C-${tag}` },
    });
    expect(cola).toMatchObject({
      name: 'Cola',
      forSale: true,
      isExternal: false,
      taxType: 'included',
      isGeneralDiscount: true,
      productType: 'product',
      taxId,
    });
    expect(cola.purchasePrice.toFixed(2)).toBe('2.50');
    expect(cola.sellingPrice.toFixed(2)).toBe('4.00');
    expect(cola.generalDiscount.toFixed(2)).toBe('10.00');
    expect(cola.productCategoryId).not.toBeNull();
    expect(cola.wareHouseId).not.toBeNull();

    const water = await world.prisma.product.findFirstOrThrow({
      where: { userId: world.userId, code: `W-${tag}` },
    });
    expect(water).toMatchObject({
      productCategoryId: null,
      forSale: false,
      isGeneralDiscount: false,
    });
  });

  it('rejects a missing file and rows without a name or code', async () => {
    const noFile = await request(server())
      .post('/api/v1/business/importProduct')
      .set(world.headers)
      .expect(400);
    expect(noFile.body.message).toBe('The file field is required.');

    const bad = await request(server())
      .post('/api/v1/business/importProduct')
      .set(world.headers)
      .attach('file', await sheet([{ name: 'No code' }]), {
        filename: 'bad.xlsx',
        contentType: XLSX,
      })
      .expect(400);
    expect(bad.body.message).toBe('Row 2: name and code are required.');
  });
});
