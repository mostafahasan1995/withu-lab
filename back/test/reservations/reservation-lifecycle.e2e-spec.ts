import request from 'supertest';
import { ReservationActions } from '../../src/reservations/lifecycle/reservation-actions.service';
import {
  createReservationsWorld,
  dayFromNow,
  ReservationsWorld,
  Tenant,
} from './reservations-fixture';

type Json = Record<string, ReturnType<typeof JSON.parse>>;

describe('Cancellation, gifting, completion and the unpaid clean-up (e2e)', () => {
  let w: ReservationsWorld;
  let tenant: Tenant;
  let paidId: string;
  const api = (path: string) => `/api/v1/${path}`;
  const mine = (path: string) => api(`ordinaries/reservation/${path}`);

  beforeAll(async () => {
    w = await createReservationsWorld();
    tenant = await w.newTenant();
    paidId = await w.bookAndPay(tenant, {
      from: dayFromNow(20),
      to: dayFromNow(22),
    });
  }, 60_000);

  afterAll(async () => {
    await w.prisma.userOrdinary.deleteMany({ where: { phone: '0599888777' } });
    await w.remove();
  }, 60_000);

  describe('tenant views', () => {
    it('lists, shows and hides reservations by owner', async () => {
      const list = await request(w.server())
        .get(mine('?status=accept'))
        .set(tenant.headers)
        .expect(200);
      expect(list.body.data.data.map((row: Json) => row.id)).toEqual([paidId]);
      expect(list.body.data.data[0]).toMatchObject({
        can_cancel: true,
        property: { id: w.world.propertyId },
      });
      const stranger = await w.newTenant();
      expect(
        (
          await request(w.server())
            .get(mine(''))
            .set(stranger.headers)
            .expect(200)
        ).body.data.total,
      ).toBe(0);
      await request(w.server())
        .get(mine(paidId))
        .set(stranger.headers)
        .expect(404);
      const show = await request(w.server())
        .get(mine(paidId))
        .set(tenant.headers)
        .expect(200);
      expect(show.body.data.property.user.id).toBe(w.world.ownerId);
      // The old delete compared the lessor id, so a tenant never deletes.
      await request(w.server())
        .delete(mine(paidId))
        .set(tenant.headers)
        .expect(404);
      const admin = await request(w.server())
        .get(api('admin/reservation?per_page=3'))
        .set(w.admin.headers)
        .expect(200);
      expect(admin.body.data.data.map((row: Json) => row.id)).toContain(paidId);
      await request(w.server()).get(mine('')).expect(401);
    });

    it('searches the own list by booking number, property name or unit title', async () => {
      const booking = await w.prisma.reservation.findUniqueOrThrow({
        where: { id: paidId },
        include: { property: true, reservedUnits: { include: { unit: true } } },
      });
      const unitTitle = booking.reservedUnits[0]?.unit?.title ?? '';
      const found = async (search: string, who = tenant) =>
        (
          await request(w.server())
            .get(mine(''))
            .query({ search, sort: 'oldest' })
            .set(who.headers)
            .expect(200)
        ).body.data.data.map((row: Json) => row.id);
      expect(await found(`#${booking.uniqueId}`)).toEqual([paidId]);
      expect(await found(booking.property?.name ?? '')).toEqual([paidId]);
      expect(await found(unitTitle.toUpperCase())).toEqual([paidId]);
      expect(await found('no such place')).toEqual([]);
      // Another tenant searching the same name never sees it.
      expect(
        await found(booking.property?.name ?? '', await w.newTenant()),
      ).toEqual([]);
    });
  });

  describe('cancellation', () => {
    it('makes a tenant ask for the cancellation of a WithU booking', async () => {
      const direct = await request(w.server())
        .post(mine(`cancellation/${paidId}/false`))
        .set(tenant.headers)
        .send({})
        .expect(400);
      expect(direct.body.message).toBe(
        'You need to submit a cancellation request to cancel this reservation.',
      );
      const noReason = await request(w.server())
        .post(mine(`cancellation/${paidId}/true`))
        .set(tenant.headers)
        .send({})
        .expect(400);
      expect(noReason.body.message).toBe(
        'The reason field is required when cancellation request is true.',
      );
      const ok = await request(w.server())
        .post(mine(`cancellation/${paidId}/true`))
        .set(tenant.headers)
        .send({ reason: 'Plans changed' })
        .expect(200);
      expect(ok.body.message).toBe(
        'The cancellation request has been submitted successfully.',
      );
      expect(ok.body.data.data[0].id).toBe(paidId);
      const again = await request(w.server())
        .post(mine(`cancellation/${paidId}/true`))
        .set(tenant.headers)
        .send({ reason: 'Again' })
        .expect(400);
      expect(again.body.message).toBe(
        'A cancellation request has already been submitted for this reservation..',
      );
      const stranger = await w.newTenant();
      const foreign = await request(w.server())
        .post(mine(`cancellation/${paidId}/true`))
        .set(stranger.headers)
        .send({ reason: 'x' })
        .expect(400);
      expect(foreign.body.message).toBe(
        'The attribute does not belong to the authenticated user',
      );
    });

    it('lets the admin accept it: the booking is cancelled, the units freed and both sides told', async () => {
      const list = await request(w.server())
        .get(api('admin/reservation/cancellationRequests?status=pending'))
        .set(w.admin.headers)
        .expect(200);
      expect(list.body.data).toHaveLength(1);
      const row = list.body.data[0] as Json;
      expect(row).toMatchObject({
        reason: 'Plans changed',
        status: 'pending',
        requester: { id: tenant.id },
      });
      await request(w.server())
        .put(api('admin/reservation/handleCancellation'))
        .set(w.admin.headers)
        .send({ id: row.id, status: 'maybe' })
        .expect(400);
      const done = await request(w.server())
        .put(api('admin/reservation/handleCancellation'))
        .set(w.admin.headers)
        .send({ id: row.id, status: 'accepted' })
        .expect(200);
      expect(done.body).toMatchObject({
        message: 'Cancellation request processed successfully.',
        data: true,
      });

      const cancelled = await w.prisma.reservation.findUniqueOrThrow({
        where: { id: paidId },
        include: { withUInvoices: true },
      });
      expect(cancelled.status).toBe('cancel');
      expect(
        cancelled.withUInvoices.every((invoice) => invoice.haveReturned),
      ).toBe(true);
      expect(
        await w.prisma.reservedUnit.count({ where: { reservationId: paidId } }),
      ).toBe(0);
      expect(
        await w.prisma.creditorEInvoice.count({
          where: { electronicInvoiceId: cancelled.invoiceId },
        }),
      ).toBe(1);
      expect(
        await w.prisma.notification.count({ where: { userId: tenant.id } }),
      ).toBe(1);
      // New + cancelled reservation notice, and the returned WithU invoice notice.
      expect(
        await w.prisma.notification.count({
          where: { userId: w.world.ownerId },
        }),
      ).toBe(2);
      // A second accept changes nothing.
      await request(w.server())
        .put(api('admin/reservation/handleCancellation'))
        .set(w.admin.headers)
        .send({ id: row.id, status: 'accepted' })
        .expect(200);
      expect(
        await w.prisma.creditorEInvoice.count({
          where: { electronicInvoiceId: cancelled.invoiceId },
        }),
      ).toBe(1);
    });
  });

  describe('gift and completion', () => {
    it('gifts a booking once to a new tenant account', async () => {
      const giftId = await w.bookAndPay(tenant, {
        from: dayFromNow(25),
        to: dayFromNow(26),
      });
      const gift = {
        id: giftId,
        phone: '0599888777',
        identity_residence: '3000000003',
        username: 'Gift Receiver',
      };
      await request(w.server())
        .post(mine('bookingGift'))
        .set(tenant.headers)
        .send(gift)
        .expect(200);
      const receiver = await w.prisma.userOrdinary.findFirstOrThrow({
        where: { phone: '0599888777' },
      });
      expect(
        (
          await w.prisma.reservation.findUniqueOrThrow({
            where: { id: giftId },
          })
        ).giftedToUserOrdinaryId,
      ).toBe(receiver.id);
      const twice = await request(w.server())
        .post(mine('bookingGift'))
        .set(tenant.headers)
        .send(gift)
        .expect(400);
      expect(twice.body.message).toBe(
        'The reservation cannot be gifted because it has already been gifted to someone else.',
      );
    });

    it('lets a tenant pay an unpaid booking again, with the deposit rule', async () => {
      await w.prisma.unit.update({
        where: { id: w.world.serviceUnitId },
        data: { deposit: 0 },
      });
      const snapshot = await w.quote(tenant, {
        unit_ids: [w.world.serviceUnitId],
        from: dayFromNow(45),
        to: dayFromNow(46),
      });
      const created = await request(w.server())
        .post(mine('add'))
        .set(tenant.headers)
        .send({
          reservationPrice_id: snapshot,
          escorts: 1,
          escorts_child: 0,
          received_amount_tenant: 2,
        })
        .expect(201);
      const unpaid = created.body.data as Json;
      expect(unpaid.status).toBe('payment_pending');
      const deposit = await request(w.server())
        .put(mine(`complete/${unpaid.id}`))
        .set(tenant.headers)
        .send({ received_amount_tenant: false })
        .expect(400);
      expect(deposit.body.message).toBe(
        'A deposit payment is not allowed; the total amount must be paid.',
      );
      const again = await request(w.server())
        .put(mine(`complete/${unpaid.id}`))
        .set(tenant.headers)
        .send({ received_amount_tenant: true })
        .expect(200);
      expect(again.body.message).toBe(
        'Reservation has been completed successfully.',
      );
      expect(again.body.data.amount).toBe(
        Number(unpaid.final_price).toFixed(2),
      );
      expect(
        await w.prisma.reservationPayment.count({
          where: { reservationId: unpaid.id },
        }),
      ).toBe(2);
      // Paid reservations cannot be completed again; unknown ones fail the existence rule.
      const paid = await request(w.server())
        .put(mine(`complete/${paidId}`))
        .set(tenant.headers)
        .send({ received_amount_tenant: true })
        .expect(400);
      expect(paid.body.message).toBe(
        'The reservation is no longer available for completion.',
      );
      await request(w.server())
        .put(mine('complete'))
        .set(tenant.headers)
        .send({ received_amount_tenant: true })
        .expect(400);
    });

    it('records a failed payment without confirming the booking', async () => {
      const unpaid = await w.prisma.reservation.findFirstOrThrow({
        where: { status: 'payment_pending', userOrdinaryId: tenant.id },
      });
      const payment = await w.prisma.reservationPayment.findFirstOrThrow({
        where: { reservationId: unpaid.id },
      });
      await w
        .webhook(payment.providerPaymentId ?? '', 'failed', {
          reason: 'card declined',
        })
        .expect(200);
      expect(
        await w.prisma.reservationPayment.findUniqueOrThrow({
          where: { id: payment.id },
        }),
      ).toMatchObject({ status: 'failed', failureReason: 'card declined' });
      expect(
        (
          await w.prisma.reservation.findUniqueOrThrow({
            where: { id: unpaid.id },
          })
        ).status,
      ).toBe('payment_pending');
    });
  });

  describe('unpaid clean-up job', () => {
    it('cancels bookings that waited for payment more than 24 hours, and no younger ones', async () => {
      const actions = w.ctx.app.get(ReservationActions);
      const unpaid = await w.prisma.reservation.findFirstOrThrow({
        where: { status: 'payment_pending', userOrdinaryId: tenant.id },
      });
      const statusOf = async () =>
        (
          await w.prisma.reservation.findUniqueOrThrow({
            where: { id: unpaid.id },
          })
        ).status;
      // Other suites share the database: this booking is looked at, not the job's count.
      await actions.cancelUnpaid();
      expect(await statusOf()).toBe('payment_pending');
      expect(
        await actions.cancelUnpaid(new Date(Date.now() + 25 * 3_600_000)),
      ).toBeGreaterThanOrEqual(1);
      expect(await statusOf()).toBe('cancel');
      expect(
        await w.prisma.reservedUnit.count({
          where: { reservationId: unpaid.id },
        }),
      ).toBe(0);
    });
  });
});
