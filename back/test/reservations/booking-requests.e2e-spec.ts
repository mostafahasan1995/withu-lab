import request from 'supertest';
import { ReservationActions } from '../../src/reservations/lifecycle/reservation-actions.service';
import {
  createReservationsWorld,
  dayFromNow,
  ReservationsWorld,
  Tenant,
} from './reservations-fixture';

type Json = Record<string, ReturnType<typeof JSON.parse>>;

const HOUR = 3_600_000;
const DAY_SECONDS = 24 * 3600;
const GUESTS = { escorts: 1, escorts_child: 0 };

describe('Booking requests: accept, refuse and the payment deadline (e2e)', () => {
  let w: ReservationsWorld;
  let tenant: Tenant;
  let day = 120;
  /** The nights of each request (`from`, `to` as quoted). */
  const nights = new Map<string, { from: string; to: string }>();
  const api = (path: string) => `/api/v1/${path}`;
  const owner = () => w.world.OWNER;
  const ownerAr = () => ({ ...w.world.OWNER, lang: 'ar' });

  /** A request of `who` on the request unit (two free nights by default; status `pending`). */
  const requestBooking = async (
    who: Tenant = tenant,
    nightsOf?: { from: string; to: string },
  ) => {
    day += 3;
    const period = nightsOf ?? {
      from: dayFromNow(day),
      to: dayFromNow(day + 2),
    };
    // Quoted first: supertest shares one server, so no request is built while another runs.
    const snapshot = await w.quote(who, {
      unit_ids: [w.requestUnitId],
      ...period,
    });
    const res = await request(w.server())
      .post(api('ordinaries/reservation/add'))
      .set(who.headers)
      .send({
        ...GUESTS,
        reservationPrice_id: snapshot,
        received_amount_tenant: 0,
      })
      .expect(201);
    const id = (res.body.data as Json).id as string;
    nights.set(id, period);
    return id;
  };
  const accept = (id: string, headers = owner()) =>
    request(w.server())
      .get(api(`business/reservation/accept/${id}`))
      .set(headers);
  const row = (id: string) =>
    w.prisma.reservation.findUniqueOrThrow({ where: { id } });

  beforeAll(async () => {
    w = await createReservationsWorld();
    tenant = await w.newTenant();
  }, 60_000);

  afterAll(async () => {
    await w.remove();
  }, 60_000);

  it('starts the 24 hours to pay on acceptance and shows them to both sides', async () => {
    const id = await requestBooking();
    const before = await request(w.server())
      .get(api(`business/reservation/${id}`))
      .set(owner())
      .expect(200);
    expect(before.body.data).toMatchObject({
      status: 'pending',
      payment_due_at: null,
      payment_due_in: null,
      refused_at: null,
    });

    const started = Date.now();
    await accept(id).expect(200);
    const saved = await row(id);
    expect(saved.status).toBe('payment_pending');
    const due = saved.paymentDueAt?.getTime() ?? 0;
    expect(due).toBeGreaterThanOrEqual(started + 24 * HOUR - 1000);
    expect(due).toBeLessThanOrEqual(Date.now() + 24 * HOUR);

    const views = [
      (
        await request(w.server())
          .get(api(`business/reservation/${id}`))
          .set(owner())
          .expect(200)
      ).body.data,
      (
        await request(w.server())
          .get(api('business/reservation?status=payment_pending&per_page=50'))
          .set(owner())
          .expect(200)
      ).body.data.data.find((r: Json) => r.id === id),
      (
        await request(w.server())
          .get(api(`ordinaries/reservation/${id}`))
          .set(tenant.headers)
          .expect(200)
      ).body.data,
      (
        await request(w.server())
          .get(api('ordinaries/reservation?status=payment_pending'))
          .set(tenant.headers)
          .expect(200)
      ).body.data.data.find((r: Json) => r.id === id),
    ] as Json[];
    for (const view of views) {
      expect(view.payment_due_at).toBe(
        saved.paymentDueAt?.toISOString().replace('Z', '000Z'),
      );
      expect(view.payment_due_in).toBeGreaterThan(DAY_SECONDS - 60);
      expect(view.payment_due_in).toBeLessThanOrEqual(DAY_SECONDS);
    }
  });

  it('starts them at creation for an instant booking made without its payment', async () => {
    const snapshot = await w.quote(tenant, {
      from: dayFromNow(60),
      to: dayFromNow(61),
    });
    const started = Date.now();
    const res = await request(w.server())
      .post(api('ordinaries/reservation/add'))
      .set(tenant.headers)
      .send({
        ...GUESTS,
        reservationPrice_id: snapshot,
        received_amount_tenant: 2,
      })
      .expect(201);
    const data = res.body.data as Json;
    expect(data.status).toBe('payment_pending');
    expect(Date.parse(data.payment_due_at as string)).toBeGreaterThanOrEqual(
      started + 24 * HOUR - 1000,
    );
    expect(data.payment_due_in).toBeGreaterThan(DAY_SECONDS - 60);
  });

  it('refuses to accept with translated reasons: not waiting, arrival passed, dates taken', async () => {
    const id = await requestBooking();
    const rivalId = await requestBooking(await w.newTenant(), nights.get(id));
    await accept(id).expect(200);
    const again = await accept(id).expect(400);
    expect(again.body.message).toBe('The reservation cannot be accepted.');
    const againAr = await accept(id, ownerAr()).expect(400);
    expect(againAr.body.message).toBe(
      'لا يمكن قبول الطلب لأنه لم يعد بالانتظار.',
    );

    const late = await requestBooking();
    await w.prisma.reservation.update({
      where: { id: late },
      data: { from: new Date(Date.now() - HOUR) },
    });
    expect((await accept(late, ownerAr()).expect(400)).body.message).toBe(
      'لا يمكن قبول الطلب لأن موعد الوصول قد مضى.',
    );
    expect((await accept(late).expect(400)).body.message).toBe(
      'The reservation cannot be accepted because the time has passed.',
    );

    // The rival asked for the same nights before the first one was accepted (held).
    expect((await accept(rivalId, ownerAr()).expect(400)).body.message).toBe(
      'الوحدة لم تعد متاحة للحجز في هذه التواريخ.',
    );
    expect((await accept(rivalId).expect(400)).body.message).toBe(
      'The selected unit(s) are no longer available for reservation.',
    );
    expect((await row(rivalId)).status).toBe('pending');
  });

  it('keeps a refusal (the lessor cancels a waiting request) with its optional reason', async () => {
    const id = await requestBooking();
    await request(w.server())
      .post(api(`business/reservation/cancellation/${id}/false`))
      .set(owner())
      .send({ reason: '  The dates are closed for maintenance.  ' })
      .expect(200);
    const refused = await row(id);
    expect(refused.status).toBe('cancel');
    expect(refused.refusedAt).toBeInstanceOf(Date);
    expect(refused.refusalReason).toBe('The dates are closed for maintenance.');
    const shown = (
      await request(w.server())
        .get(api(`ordinaries/reservation/${id}`))
        .set(tenant.headers)
        .expect(200)
    ).body.data as Json;
    expect(shown).toMatchObject({
      status: 'cancel',
      refusal_reason: 'The dates are closed for maintenance.',
      payment_due_at: null,
    });
    expect(typeof shown.refused_at).toBe('string');

    // Without a reason; and an accepted booking cancelled later is not a refusal.
    const silent = await requestBooking();
    await request(w.server())
      .post(api(`business/reservation/cancellation/${silent}/false`))
      .set(owner())
      .send({})
      .expect(200);
    expect(await row(silent)).toMatchObject({
      status: 'cancel',
      refusalReason: null,
    });
    expect((await row(silent)).refusedAt).toBeInstanceOf(Date);
    const accepted = await requestBooking();
    await accept(accepted).expect(200);
    await request(w.server())
      .post(api(`business/reservation/cancellation/${accepted}/false`))
      .set(owner())
      .send({ reason: 'late' })
      .expect(200);
    expect(await row(accepted)).toMatchObject({
      status: 'cancel',
      refusedAt: null,
      refusalReason: null,
    });
  });

  it('cancels by the stored deadline, and older rows 24 hours after their creation', async () => {
    const actions = w.ctx.app.get(ReservationActions);
    const overdue = await requestBooking();
    const waiting = await requestBooking();
    const oldOverdue = await requestBooking();
    const oldWaiting = await requestBooking();
    for (const id of [overdue, waiting, oldOverdue, oldWaiting]) {
      await accept(id).expect(200);
    }
    // Time moves on: the deadline of one passed; two rows from before the deadline column.
    await w.prisma.reservation.update({
      where: { id: overdue },
      data: { paymentDueAt: new Date(Date.now() - 60_000) },
    });
    await w.prisma.reservation.update({
      where: { id: oldOverdue },
      data: { paymentDueAt: null, createdAt: new Date(Date.now() - 25 * HOUR) },
    });
    await w.prisma.reservation.update({
      where: { id: oldWaiting },
      data: { paymentDueAt: null, createdAt: new Date(Date.now() - 23 * HOUR) },
    });
    const oldShown = (
      await request(w.server())
        .get(api(`business/reservation/${oldWaiting}`))
        .set(owner())
        .expect(200)
    ).body.data as Json;
    expect(oldShown.payment_due_in).toBeGreaterThan(3600 - 120);
    expect(oldShown.payment_due_in).toBeLessThanOrEqual(3600);

    expect(await actions.cancelUnpaid()).toBeGreaterThanOrEqual(2);
    expect((await row(overdue)).status).toBe('cancel');
    expect((await row(oldOverdue)).status).toBe('cancel');
    expect((await row(waiting)).status).toBe('payment_pending');
    expect((await row(oldWaiting)).status).toBe('payment_pending');
    expect(
      await w.prisma.reservedUnit.count({ where: { reservationId: overdue } }),
    ).toBe(0);
    // A cancelled booking is no refusal and waits for nothing.
    const cancelled = (
      await request(w.server())
        .get(api(`ordinaries/reservation/${overdue}`))
        .set(tenant.headers)
        .expect(200)
    ).body.data as Json;
    expect(cancelled).toMatchObject({
      status: 'cancel',
      refused_at: null,
      payment_due_at: null,
      payment_due_in: null,
    });
  });

  it('never cancels a paid booking, even past its old deadline', async () => {
    const actions = w.ctx.app.get(ReservationActions);
    const id = await requestBooking();
    await accept(id).expect(200);
    await request(w.server())
      .put(api(`ordinaries/reservation/complete/${id}`))
      .set(tenant.headers)
      .send({ received_amount_tenant: true })
      .expect(200);
    const payment = await w.prisma.reservationPayment.findFirstOrThrow({
      where: { reservationId: id },
    });
    await w.webhook(payment.providerPaymentId ?? '', 'paid').expect(200);
    await w.prisma.reservation.update({
      where: { id },
      data: { paymentDueAt: new Date(Date.now() - 60_000) },
    });
    await actions.cancelUnpaid();
    expect((await row(id)).status).toBe('accept');
  });
});
