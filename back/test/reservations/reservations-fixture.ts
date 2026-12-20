import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { ChartSeeder } from '../../src/accounting/seed/chart-seeder.service';
import { TokenService } from '../../src/auth/token/token.service';
import { removeBusiness } from '../accounting/accounting-fixture';
import { signFakeWebhook } from '../../src/payments/gateway/fake-payment-gateway';
import { PrismaService } from '../../src/prisma/prisma.service';
import { CatalogApp, startCatalogApp } from '../catalog/catalog-test-app';
import {
  createPricingWorld,
  dayFromNow,
  PricingWorld,
} from '../pricing/pricing-fixture';

export { dayFromNow };

export interface Tenant {
  id: string;
  /** Authorization header with `lang: en`. */
  headers: Record<string, string>;
}

export interface ReservationsWorld {
  ctx: CatalogApp;
  prisma: PrismaService;
  world: PricingWorld;
  /** A day unit that only books on the lessor's acceptance. */
  requestUnitId: string;
  methods: Record<'Cash' | 'Bank' | 'Network' | 'DeferredPayment', string>;
  tenants: Tenant[];
  admin: { headers: Record<string, string> };
  server: () => ReturnType<CatalogApp['app']['getHttpServer']>;
  newTenant: () => Promise<Tenant>;
  /** Quotes (as `tenant`) and returns the snapshot id. */
  quote: (tenant: Tenant, body?: object) => Promise<string>;
  /** Books an auto unit with full payment and confirms it with a paid webhook; returns the reservation id. */
  bookAndPay: (tenant: Tenant, quoteBody?: object) => Promise<string>;
  /** Sends a signed provider webhook for a payment. */
  webhook: (
    providerPaymentId: string,
    status: 'paid' | 'failed' | 'cancelled',
    extra?: object,
  ) => request.Test;
  remove: () => Promise<void>;
}

const SECRET = 'dev-payment-webhook-secret';
const METHODS = ['Cash', 'Bank', 'Network', 'DeferredPayment'] as const;

/** A seeded lessor with an auto unit and a request unit, payment methods, tenants and an admin. */
export async function createReservationsWorld(): Promise<ReservationsWorld> {
  const ctx = await startCatalogApp();
  const { app, prisma } = ctx;
  const world = await createPricingWorld(app);
  await app.get(ChartSeeder).seedBusiness(world.ownerId);
  const tag = randomUUID().slice(0, 8);
  const requestUnit = await prisma.unit.create({
    data: {
      propertyId: world.propertyId,
      title: `Request unit ${tag}`,
      status: 'active',
      isComplete: true,
      reservationType: 'request',
      deposit: 20,
      price: { create: { price: 100, type: 'day' } },
    },
  });
  const methods = {} as ReservationsWorld['methods'];
  for (const name of METHODS) {
    methods[name] = await paymentMethodId(prisma, name);
  }
  const tokens = app.get(TokenService);
  const tenants: Tenant[] = [];
  const newTenant = async () => {
    const user = await prisma.userOrdinary.create({
      data: {
        username: `Tenant ${randomUUID().slice(0, 6)}`,
        phone: `9665${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`,
      },
    });
    const { access_token } = await tokens.issue('ordinary', user.id);
    const tenant = {
      id: user.id,
      headers: { Authorization: `Bearer ${access_token}`, lang: 'en' },
    };
    tenants.push(tenant);
    return tenant;
  };
  const admin = await prisma.admin.create({
    data: {
      name: 'Reservations Admin',
      email: `${randomUUID()}@res.example`,
      password: 'x',
    },
  });
  const adminToken = (await tokens.issue('admin', admin.id)).access_token;
  const server = () => app.getHttpServer();
  const quote = async (tenant: Tenant, body: object = {}) => {
    const res = await request(server())
      .post('/api/v1/ordinaries/reservation/CalculateTheReservationPrice')
      .set(tenant.headers)
      .send({
        reservation_source: 'with_u',
        status: 'day',
        unit_ids: [world.dayUnitId],
        from: dayFromNow(30),
        to: dayFromNow(32),
        ...body,
      })
      .expect(200);
    return (res.body as { data: { reservation_price_id: string } }).data
      .reservation_price_id;
  };
  return {
    ctx,
    prisma,
    world,
    requestUnitId: requestUnit.id,
    methods,
    tenants,
    admin: { headers: { Authorization: `Bearer ${adminToken}`, lang: 'en' } },
    server,
    newTenant,
    quote,
    bookAndPay: async (tenant, quoteBody = {}) => {
      const snapshot = await quote(tenant, quoteBody);
      const res = await request(server())
        .post('/api/v1/ordinaries/reservation/add')
        .set(tenant.headers)
        .send({
          reservationPrice_id: snapshot,
          escorts: 1,
          escorts_child: 0,
          received_amount_tenant: 2,
        })
        .expect(201);
      const data = res.body.data as {
        id: string;
        payment: { id: string };
      };
      const payment = await prisma.reservationPayment.findUniqueOrThrow({
        where: { id: data.payment.id },
      });
      await request(server())
        .post('/api/v1/payments/webhook')
        .set('content-type', 'application/json')
        .set(
          'x-fake-signature',
          signFakeWebhook(
            SECRET,
            JSON.stringify({
              provider_payment_id: payment.providerPaymentId,
              status: 'paid',
            }),
          ),
        )
        .send(
          JSON.stringify({
            provider_payment_id: payment.providerPaymentId,
            status: 'paid',
          }),
        )
        .expect(200);
      return data.id;
    },
    webhook: (providerPaymentId, status, extra = {}) => {
      const body = JSON.stringify({
        provider_payment_id: providerPaymentId,
        status,
        ...extra,
      });
      return request(server())
        .post('/api/v1/payments/webhook')
        .set('content-type', 'application/json')
        .set('x-fake-signature', signFakeWebhook(SECRET, body))
        .send(body);
    },
    remove: async () => {
      const lessorId = world.ownerId;
      const tenantIds = tenants.map((tenant) => tenant.id);
      const reservations = await prisma.reservation.findMany({
        where: {
          OR: [{ userId: lessorId }, { userOrdinaryId: { in: tenantIds } }],
        },
        select: { id: true },
      });
      const ids = reservations.map((row) => row.id);
      await prisma.reservationPayment.deleteMany({
        where: { reservationId: { in: ids } },
      });
      await prisma.withUInvoice.deleteMany({
        where: { reservationId: { in: ids } },
      });
      await prisma.accountStatement.deleteMany({
        where: { reservationId: { in: ids } },
      });
      await prisma.paymentsDueToLessor.deleteMany({
        where: { userId: lessorId },
      });
      await prisma.paymentsToDelivered.deleteMany({
        where: { userId: lessorId },
      });
      await prisma.notification.deleteMany({
        where: { userId: { in: [lessorId, ...tenantIds] } },
      });
      await prisma.reservation.deleteMany({ where: { id: { in: ids } } });
      await prisma.creditorEInvoice.deleteMany({ where: { userId: lessorId } });
      await prisma.electronicInvoice.deleteMany({ where: { from: lessorId } });
      await prisma.unit.deleteMany({ where: { id: requestUnit.id } });
      await prisma.wayReceiveAmount.deleteMany({ where: { userId: lessorId } });
      await prisma.bankAccount.deleteMany({ where: { userId: lessorId } });
      await prisma.contract.deleteMany({ where: { userId: lessorId } });
      await prisma.termsConditionsUser.deleteMany({
        where: { userId: lessorId },
      });
      await prisma.coupon.deleteMany({ where: { userId: lessorId } });
      await prisma.businessTenant.deleteMany({ where: { userId: lessorId } });
      await prisma.allFeatureUnitPivot.deleteMany({
        where: { unit: { property: { userId: lessorId } } },
      });
      await prisma.unitServicePivot.deleteMany({
        where: { unit: { property: { userId: lessorId } } },
      });
      await prisma.service.deleteMany({ where: { userId: lessorId } });
      await prisma.reservationPrice.deleteMany({});
      await prisma.userOrdinary.deleteMany({
        where: { id: { in: tenantIds } },
      });
      await prisma.admin.delete({ where: { id: admin.id } });
      await removeBusiness(prisma, lessorId);
      await ctx.close();
    },
  };
}

/**
 * The id of a shared payment method row. Suites run in parallel: when another one creates the
 * same row at the same moment the upsert hits the unique name, and the row is read instead.
 */
async function paymentMethodId(
  prisma: PrismaService,
  name: string,
): Promise<string> {
  try {
    return (
      await prisma.paymentMethod.upsert({
        where: { name },
        create: { name },
        update: {},
      })
    ).id;
  } catch (error) {
    if ((error as { code?: string }).code !== 'P2002') {
      throw error;
    }
    return (await prisma.paymentMethod.findUniqueOrThrow({ where: { name } }))
      .id;
  }
}
