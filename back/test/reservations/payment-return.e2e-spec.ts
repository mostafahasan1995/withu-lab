import request from 'supertest';
import {
  createReservationsWorld,
  dayFromNow,
  ReservationsWorld,
  Tenant,
} from './reservations-fixture';

type Json = Record<string, ReturnType<typeof JSON.parse>>;

const RETURN = 'http://localhost:3000/ar/booking/payment?choice=full';

/**
 * The web checkout: the client's return URL reaches the provider with the reservation and payment
 * ids, and the tenant reads the status of their own payment while the result page waits.
 */
describe('Payment return URL and the tenant payment status (e2e)', () => {
  let w: ReservationsWorld;
  let tenant: Tenant;
  let other: Tenant;
  const add = (who: Tenant, body: object) =>
    request(w.server())
      .post('/api/v1/ordinaries/reservation/add')
      .set(who.headers)
      .send({ escorts: 1, escorts_child: 0, ...body });
  const status = (who: Tenant, paymentId: string) =>
    request(w.server())
      .get(`/api/v1/ordinaries/reservation/payments/${paymentId}`)
      .set(who.headers);
  const providerIdOf = async (paymentId: string) =>
    (
      await w.prisma.reservationPayment.findUniqueOrThrow({
        where: { id: paymentId },
      })
    ).providerPaymentId ?? '';
  let reservationId: string;
  let firstPayment: string;

  beforeAll(async () => {
    w = await createReservationsWorld();
    tenant = await w.newTenant();
    other = await w.newTenant();
  }, 60_000);

  afterAll(async () => {
    await w.remove();
  }, 60_000);

  it('sends the return URL to the provider with the reservation and payment ids', async () => {
    const res = await add(tenant, {
      reservationPrice_id: await w.quote(tenant, {
        from: dayFromNow(60),
        to: dayFromNow(62),
      }),
      received_amount_tenant: 2,
      return_url: RETURN,
    }).expect(201);
    const data = res.body.data as Json;
    reservationId = data.id as string;
    firstPayment = data.payment.id as string;
    const checkout = new URL(data.payment.checkout_url as string);
    expect(checkout.origin).toBe('https://pay.fake.local');
    const back = new URL(checkout.searchParams.get('return_url') ?? '');
    expect(`${back.origin}${back.pathname}`).toBe(
      'http://localhost:3000/ar/booking/payment',
    );
    expect(back.searchParams.get('choice')).toBe('full');
    expect(back.searchParams.get('reservation_id')).toBe(reservationId);
    expect(back.searchParams.get('payment_id')).toBe(firstPayment);
  });

  it('lets only the tenant read the payment, pending until the provider answers', async () => {
    const res = await status(tenant, firstPayment).expect(200);
    expect(res.body.data).toMatchObject({
      id: firstPayment,
      reservation_id: reservationId,
      status: 'pending',
      currency: 'SAR',
      failure_reason: null,
      paid_at: null,
    });
    await status(other, firstPayment).expect(404);
    await status(tenant, '0b6c1c9e-0000-4000-8000-000000000000').expect(404);
    await status(tenant, 'nope').expect(404);
    await request(w.server())
      .get(`/api/v1/ordinaries/reservation/payments/${firstPayment}`)
      .expect(401);
  });

  it('shows a failed payment with its reason; the booking still waits for its payment', async () => {
    await w
      .webhook(await providerIdOf(firstPayment), 'failed', {
        reason: 'card_declined',
      })
      .expect(200);
    const res = await status(tenant, firstPayment).expect(200);
    expect(res.body.data).toMatchObject({
      status: 'failed',
      failure_reason: 'card_declined',
    });
    const booking = await w.prisma.reservation.findUniqueOrThrow({
      where: { id: reservationId },
    });
    expect(booking.status).toBe('payment_pending');
  });

  it('pays again through complete with a return URL, then reads it paid', async () => {
    const res = await request(w.server())
      .put(`/api/v1/ordinaries/reservation/complete/${reservationId}`)
      .set(tenant.headers)
      .send({ received_amount_tenant: true, return_url: RETURN })
      .expect(200);
    const second = res.body.data as Json;
    expect(second.id).not.toBe(firstPayment);
    const back = new URL(
      new URL(second.checkout_url as string).searchParams.get('return_url') ??
        '',
    );
    expect(back.searchParams.get('payment_id')).toBe(second.id);
    expect(back.searchParams.get('reservation_id')).toBe(reservationId);

    await w
      .webhook(await providerIdOf(second.id as string), 'paid')
      .expect(200);
    const paid = await status(tenant, second.id as string).expect(200);
    expect(paid.body.data.status).toBe('paid');
    expect(paid.body.data.paid_at).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/,
    );
    const booking = await w.prisma.reservation.findUniqueOrThrow({
      where: { id: reservationId },
    });
    expect(booking.status).toBe('accept');
    expect(booking.receivedAmount.toFixed(2)).toBe(
      booking.finalPrice.toFixed(2),
    );
  });

  it('refuses a return URL that is not an http(s) URL, before anything is booked', async () => {
    const before = await w.prisma.reservation.count({
      where: { userOrdinaryId: other.id },
    });
    for (const bad of [
      'javascript:alert(1)',
      'ftp://withu.sa/x',
      'not a url',
    ]) {
      const res = await add(other, {
        reservationPrice_id: await w.quote(other, {
          from: dayFromNow(70),
          to: dayFromNow(71),
        }),
        received_amount_tenant: 2,
        return_url: bad,
      });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/return url/i);
    }
    expect(
      await w.prisma.reservation.count({ where: { userOrdinaryId: other.id } }),
    ).toBe(before);
  });

  it('keeps old clients working: no return URL, no return_url in the checkout', async () => {
    const res = await add(other, {
      reservationPrice_id: await w.quote(other, {
        from: dayFromNow(75),
        to: dayFromNow(76),
      }),
      received_amount_tenant: 2,
    }).expect(201);
    const checkout = new URL(res.body.data.payment.checkout_url as string);
    expect(checkout.searchParams.get('return_url')).toBeNull();
  });
});
