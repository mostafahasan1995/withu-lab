import request from 'supertest';
import { JOURNAL_SOURCE } from '../../src/accounting/posting/source-types';
import {
  createReservationsWorld,
  dayFromNow,
  ReservationsWorld,
  Tenant,
} from './reservations-fixture';

type Json = Record<string, ReturnType<typeof JSON.parse>>;

describe('Tenant booking, online payment and confirmation (e2e)', () => {
  let w: ReservationsWorld;
  let tenant: Tenant;
  const add = (who: Tenant, body: object) =>
    request(w.server())
      .post('/api/v1/ordinaries/reservation/add')
      .set(who.headers)
      .send({ escorts: 1, escorts_child: 0, ...body });
  let reservationId: string;
  let providerPaymentId: string;

  beforeAll(async () => {
    w = await createReservationsWorld();
    tenant = await w.newTenant();
  }, 60_000);

  afterAll(async () => {
    await w.remove();
  }, 60_000);

  it('books an auto unit: the dates are held and the online payment is opened', async () => {
    const snapshot = await w.quote(tenant);
    const res = await add(tenant, {
      reservationPrice_id: snapshot,
      received_amount_tenant: 2,
    }).expect(201);
    const data = res.body.data as Json;
    expect(res.body.message).toBe('Data created successfully');
    expect(data).toMatchObject({
      status: 'payment_pending',
      reservation_source: 'with_u',
      rent_type: 'day',
      num_days: 2,
      received_amount: '0',
      user_id: w.world.ownerId,
      user_ordinary_id: tenant.id,
      from: `${dayFromNow(30)} 00:00:00`,
      to: `${dayFromNow(32)} 00:00:00`,
    });
    expect(data.payment).toMatchObject({
      status: 'pending',
      amount: Number(data.final_price).toFixed(2),
      currency: 'SAR',
    });
    expect(data.payment.checkout_url).toContain('https://pay.fake.local/');
    reservationId = data.id;

    const units = await w.prisma.reservedUnit.findMany({
      where: { reservationId },
    });
    expect(units).toHaveLength(1);
    expect(units[0].to?.toISOString()).toBe(`${dayFromNow(30)}T21:00:00.000Z`);
    const payment = await w.prisma.reservationPayment.findFirstOrThrow({
      where: { reservationId },
    });
    providerPaymentId = payment.providerPaymentId ?? '';
    // The lessor is told, the tenant joins the customer list, nothing is invoiced before the payment.
    expect(
      await w.prisma.notification.count({ where: { userId: w.world.ownerId } }),
    ).toBe(1);
    expect(
      await w.prisma.businessTenant.count({
        where: { userId: w.world.ownerId, userOrdinaryId: tenant.id },
      }),
    ).toBe(1);
    expect(
      await w.prisma.accountStatement.count({ where: { reservationId } }),
    ).toBe(0);
  });

  it('rejects a payment webhook that is not signed by the provider', async () => {
    await request(w.server())
      .post('/api/v1/payments/webhook')
      .set('x-fake-signature', 'bad')
      .send({ provider_payment_id: providerPaymentId, status: 'paid' })
      .expect(401);
    await w.webhook('fake_unknown', 'paid').expect(404);
  });

  it('confirms the reservation, invoices it and books the lessor statement when the payment is paid', async () => {
    const reservation = await w.prisma.reservation.findUniqueOrThrow({
      where: { id: reservationId },
    });
    await w
      .webhook(providerPaymentId, 'paid', {
        amount: reservation.finalPrice.toFixed(2),
      })
      .expect(200);

    const confirmed = await w.prisma.reservation.findUniqueOrThrow({
      where: { id: reservationId },
    });
    expect(confirmed.status).toBe('accept');
    expect(confirmed.receivedAmount.toFixed(2)).toBe(
      reservation.finalPrice.toFixed(2),
    );
    expect(confirmed.remainingAmount.toFixed(2)).toBe('0.00');
    expect(confirmed.invoiceId).not.toBeNull();
    expect(
      await w.prisma.withUInvoice.count({ where: { reservationId } }),
    ).toBe(1);
    const statement = await w.prisma.accountStatement.findFirstOrThrow({
      where: { reservationId },
    });
    const owed = await w.prisma.paymentsToDelivered.findFirstOrThrow({
      where: { userId: w.world.ownerId },
    });
    expect(owed.remainingAmount.toFixed(2)).toBe(statement.netPrice.toFixed(2));
    expect(owed.numOrders).toBe(1);
    const journals = await w.prisma.journal.count({
      where: {
        sourceType: JOURNAL_SOURCE.EINVOICE,
        sourceId: confirmed.invoiceId ?? '',
        deletedAt: null,
      },
    });
    expect(journals).toBe(1);
    const payment = await w.prisma.reservationPayment.findFirstOrThrow({
      where: { reservationId },
    });
    expect(payment.status).toBe('paid');
  });

  it('ignores a repeated webhook', async () => {
    await w.webhook(providerPaymentId, 'paid').expect(200);
    expect(
      await w.prisma.accountStatement.count({ where: { reservationId } }),
    ).toBe(1);
    const owed = await w.prisma.paymentsToDelivered.findFirstOrThrow({
      where: { userId: w.world.ownerId },
    });
    expect(owed.numOrders).toBe(1);
  });

  it('refuses the same dates to another tenant', async () => {
    const other = await w.newTenant();
    const snapshot = await w.quote(other);
    const res = await add(other, {
      reservationPrice_id: snapshot,
      received_amount_tenant: 2,
    }).expect(400);
    expect(res.body).toEqual({
      success: false,
      message: 'The selected unit(s) are no longer available for reservation.',
    });
  });

  it('refuses a price snapshot that belongs to someone else', async () => {
    const other = await w.newTenant();
    const snapshot = await w.quote(other, {
      from: dayFromNow(60),
      to: dayFromNow(61),
    });
    const res = await add(tenant, {
      reservationPrice_id: snapshot,
      received_amount_tenant: 2,
    }).expect(400);
    expect(res.body.message).toBe(
      'The price is no longer valid. Please try again.',
    );
  });

  it('refuses a price snapshot that has expired', async () => {
    const snapshot = await w.quote(tenant, {
      from: dayFromNow(75),
      to: dayFromNow(76),
    });
    await w.prisma.reservationPrice.update({
      where: { id: snapshot },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const res = await add(tenant, {
      reservationPrice_id: snapshot,
      received_amount_tenant: 2,
    }).expect(400);
    expect(res.body.message).toBe(
      'The price is no longer valid. Please try again.',
    );
  });

  it('applies the received amount rules of the unit type and the required fields', async () => {
    const snapshot = await w.quote(tenant, {
      from: dayFromNow(70),
      to: dayFromNow(71),
    });
    const res = await add(tenant, {
      reservationPrice_id: snapshot,
      received_amount_tenant: 0,
    }).expect(400);
    expect(res.body.message).toBe(
      'For auto reservation type, the value must be 1 for deposit payment or 2 for full payment.',
    );
    const missing = await request(w.server())
      .post('/api/v1/ordinaries/reservation/add')
      .set(tenant.headers)
      .send({ reservationPrice_id: snapshot })
      .expect(400);
    expect(missing.body.message).toContain('The escorts field is required.');
  });

  it('does not let a tenant book a reception quote', async () => {
    const snapshot = await w.quote(tenant, {
      reservation_source: 'reception',
      from: dayFromNow(80),
      to: dayFromNow(81),
    });
    const res = await add(tenant, { reservationPrice_id: snapshot }).expect(
      400,
    );
    expect(res.body.message).toBe(
      'The price is no longer valid. Please try again.',
    );
  });

  it('keeps a request unit waiting until the lessor accepts, then the tenant pays', async () => {
    const pending = await w.quote(tenant, {
      unit_ids: [w.requestUnitId],
      from: dayFromNow(90),
      to: dayFromNow(92),
    });
    const created = await add(tenant, {
      reservationPrice_id: pending,
      received_amount_tenant: 0,
    }).expect(201);
    const requestId = (created.body.data as Json).id as string;
    expect(created.body.data).toMatchObject({ status: 'pending' });
    expect(created.body.data.payment).toBeUndefined();

    // A rival request for the same dates stays pending too, until the first one is paid.
    const rival = await w.newTenant();
    const rivalCreated = await add(rival, {
      reservationPrice_id: await w.quote(rival, {
        unit_ids: [w.requestUnitId],
        from: dayFromNow(91),
        to: dayFromNow(93),
      }),
      received_amount_tenant: 0,
    }).expect(201);
    const rivalId = (rivalCreated.body.data as Json).id as string;

    await request(w.server())
      .get(`/api/v1/business/reservation/accept/${requestId}`)
      .set(tenant.headers)
      .expect(401);
    await request(w.server())
      .get(`/api/v1/business/reservation/accept/${requestId}`)
      .set(w.world.OWNER)
      .expect(200);
    expect(
      (
        await w.prisma.reservation.findUniqueOrThrow({
          where: { id: requestId },
        })
      ).status,
    ).toBe('payment_pending');
    // The rival overlaps a held period now, so the lessor cannot accept it as well.
    const blocked = await request(w.server())
      .get(`/api/v1/business/reservation/accept/${rivalId}`)
      .set(w.world.OWNER)
      .expect(400);
    expect(blocked.body.message).toBe(
      'The selected unit(s) are no longer available for reservation.',
    );

    const complete = await request(w.server())
      .put(`/api/v1/ordinaries/reservation/complete/${requestId}`)
      .set(tenant.headers)
      .send({ received_amount_tenant: false })
      .expect(200);
    expect(complete.body.data).toMatchObject({ status: 'pending' });
    const payment = await w.prisma.reservationPayment.findFirstOrThrow({
      where: { reservationId: requestId },
    });
    await w.webhook(payment.providerPaymentId ?? '', 'paid').expect(200);
    const paid = await w.prisma.reservation.findUniqueOrThrow({
      where: { id: requestId },
    });
    expect(paid.status).toBe('accept');
    expect(paid.receivedAmount.toFixed(2)).toBe(payment.amount.toFixed(2));
    expect(paid.remainingAmount.gt(0)).toBe(true);
    // The waiting rival request is cancelled and its tenant told.
    expect(
      (await w.prisma.reservation.findUniqueOrThrow({ where: { id: rivalId } }))
        .status,
    ).toBe('cancel');
    expect(
      await w.prisma.notification.count({ where: { userId: rival.id } }),
    ).toBe(1);
  });
});
