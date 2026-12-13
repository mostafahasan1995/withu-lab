import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { InMemoryJobQueue, JOB_QUEUE } from '../../src/infra/queue';
import { ZATCA_API_CLIENT } from '../../src/zatca/api/zatca-api-client';
import { FakeZatcaApiClient } from '../../src/zatca/testing/fake-zatca-api-client';
import { PrismaService } from '../../src/prisma/prisma.service';
import { ChartSeeder } from '../../src/accounting/seed/chart-seeder.service';
import { TokenService } from '../../src/auth/token/token.service';
import {
  removeBusiness,
  uniqueName,
  type Business,
} from '../accounting/accounting-fixture';

export interface EInvoiceFixture {
  app: NestExpressApplication;
  prisma: PrismaService;
  business: Business;
  /** Another business, to prove one cannot reach the other's data. */
  other: Business;
  server: () => ReturnType<NestExpressApplication['getHttpServer']>;
  fake: FakeZatcaApiClient;
  queue: InMemoryJobQueue;
  taxId: string;
  tenantId: string;
  productId: string;
  methods: Record<'Cash' | 'Bank' | 'Network' | 'DeferredPayment', string>;
  /** Removes everything the tests created, then the businesses and the app. */
  dispose: () => Promise<void>;
}

const METHOD_NAMES = ['Cash', 'Bank', 'Network', 'DeferredPayment'] as const;

/** Boots the real app with the fake ZATCA client, two businesses, a customer, a product and a tax. */
export async function createEInvoiceFixture(): Promise<EInvoiceFixture> {
  const fake = new FakeZatcaApiClient();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ZATCA_API_CLIENT)
    .useValue(fake)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();

  const prisma = app.get(PrismaService);
  const business = await createBusiness(app, prisma);
  const other = await createBusiness(app, prisma);

  await prisma.user.update({
    where: { id: business.id },
    data: {
      taxNumber: '399999999900003',
      companyName: 'Al Noor Stays',
      commercialRegistrationNo: '1010010000',
      nationalAddressStreet: 'King Fahd Road',
      nationalAddressBuildingNum: '1234',
      nationalAddressNeighborhood: 'Al Olaya',
      nationalAddressPostalCode: '12211',
    },
  });
  const tax = await prisma.tax.create({
    data: { name: uniqueName('VAT'), value: 15 },
  });
  const tenant = await prisma.businessTenant.create({
    data: {
      userId: business.id,
      username: 'Customer Co',
      taxNumber: '311111111100003',
      phone: '0551234567',
      nationalAddressStreet: 'Olaya',
      nationalAddressBuildingNum: '4321',
      nationalAddressNeighborhood: 'Al Malaz',
      nationalAddressPostalCode: '11564',
    },
  });
  const product = await prisma.product.create({
    data: {
      userId: business.id,
      name: uniqueName('Room'),
      code: uniqueName('R'),
      count: 50,
      forSale: true,
      sellingPrice: 100,
    },
  });
  const methods = {} as EInvoiceFixture['methods'];
  const createdMethods: string[] = [];
  for (const name of METHOD_NAMES) {
    const existing = await prisma.paymentMethod.findUnique({ where: { name } });
    const row =
      existing ?? (await prisma.paymentMethod.create({ data: { name } }));
    if (!existing) createdMethods.push(row.id);
    methods[name] = row.id;
  }

  return {
    app,
    prisma,
    business,
    other,
    server: () => app.getHttpServer(),
    fake,
    queue: app.get<InMemoryJobQueue>(JOB_QUEUE),
    taxId: tax.id,
    tenantId: tenant.id,
    productId: product.id,
    methods,
    dispose: async () => {
      for (const userId of [business.id, other.id]) {
        await cleanEInvoices(prisma, userId);
        await removeBusiness(prisma, userId);
      }
      await prisma.tax.delete({ where: { id: tax.id } });
      if (createdMethods.length > 0) {
        await prisma.paymentMethod.deleteMany({
          where: { id: { in: createdMethods } },
        });
      }
      await app.close();
    },
  };
}

async function createBusiness(
  app: NestExpressApplication,
  prisma: PrismaService,
): Promise<Business> {
  const user = await prisma.user.create({
    data: {
      phone: `9665${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`,
      username: 'E-invoice Test',
    },
  });
  await app.get(ChartSeeder).seedBusiness(user.id);
  const { access_token } = await app
    .get(TokenService)
    .issue('business', user.id);
  return {
    id: user.id,
    headers: { Authorization: `Bearer ${access_token}`, lang: 'en' },
  };
}

/** Deletes the e-invoice rows of a business, children first. */
export async function cleanEInvoices(prisma: PrismaService, userId: string) {
  await prisma.zatcaDocument.deleteMany({ where: { userId } });
  await prisma.zatcaSetting.deleteMany({ where: { userId } });
  // Lines of the user's products, and the lines without a product of the user's invoices.
  const invoices = await prisma.electronicInvoice.findMany({
    where: { from: userId },
    select: { id: true },
  });
  await prisma.electronicInvoiceProduct.deleteMany({
    where: {
      OR: [
        { item: { userId } },
        { invoiceableId: { in: invoices.map((invoice) => invoice.id) } },
      ],
    },
  });
  await prisma.creditorEInvoice.deleteMany({ where: { userId } });
  await prisma.financialBond.deleteMany({ where: { userId } });
  await prisma.electronicInvoice.deleteMany({ where: { from: userId } });
  await prisma.coupon.deleteMany({ where: { userId } });
  await prisma.bankAccount.deleteMany({ where: { userId } });
}

/** A valid sales invoice body: one product line of 100 at 15% VAT, paid in cash. */
export function invoiceBody(
  f: EInvoiceFixture,
  extra: Record<string, unknown> = {},
) {
  return {
    invoice_type: 'simplified',
    to: f.tenantId,
    items: [
      {
        product_id: f.productId,
        price: 100,
        quantity: 2,
        unit: 'night',
        item_name: 'Room night',
        tax_id: f.taxId,
        category_name: 'Rooms',
      },
    ],
    payment_method: [{ id: f.methods.Cash, amount: 230 }],
    ...extra,
  };
}

/** Runs the two onboarding routes of the business with the fake ZATCA client. */
export async function onboard(
  f: EInvoiceFixture,
  otp = '123456',
): Promise<{ compliance: request.Response; production: request.Response }> {
  const server = f.server();
  const compliance = await request(server)
    .post('/api/v1/business/ERP/zatca/compliance-csid')
    .set(f.business.headers)
    .send({ otp });
  const production = await request(server)
    .post('/api/v1/business/ERP/zatca/production-csid')
    .set(f.business.headers)
    .send({});
  return { compliance, production };
}
