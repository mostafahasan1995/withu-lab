import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DELETE_NOT_CANCELLED } from '../../src/reservations/lifecycle/reservation-actions.service';
import {
  createReservationsWorld,
  dayFromNow,
  ReservationsWorld,
  Tenant,
} from './reservations-fixture';

type Json = Record<string, ReturnType<typeof JSON.parse>>;

describe('Admin reservations: search, order, details, cancel and delete (e2e)', () => {
  let w: ReservationsWorld;
  let named: Tenant;
  let saved: Tenant;
  let firstId: string;
  let secondId: string;
  let firstCode: string;
  let tenantName: string;
  const api = (path: string) => `/api/v1/admin/reservation${path}`;
  const admin = () => w.admin.headers;
  const ids = (body: Json) =>
    (body.data.data as Json[]).map((row) => row.id as string);

  beforeAll(async () => {
    w = await createReservationsWorld();
    named = await w.newTenant();
    firstId = await w.bookAndPay(named, {
      from: dayFromNow(40),
      to: dayFromNow(42),
    });
    saved = await w.newTenant();
    secondId = await w.bookAndPay(saved, {
      from: dayFromNow(45),
      to: dayFromNow(47),
    });
    // A reception-style guest: no account name, only the name the lessor saved.
    await w.prisma.userOrdinary.update({
      where: { id: saved.id },
      data: { username: null },
    });
    // The booking already put the guest in the lessor's customer list: that record gets the name.
    const record = {
      username: 'Saved Guest Name',
      nationality: 'Saudi',
      identityResidence: '1234567890',
    };
    const { count } = await w.prisma.businessTenant.updateMany({
      where: { userId: w.world.ownerId, userOrdinaryId: saved.id },
      data: record,
    });
    if (count === 0) {
      await w.prisma.businessTenant.create({
        data: { userId: w.world.ownerId, userOrdinaryId: saved.id, ...record },
      });
    }
    const first = await w.prisma.reservation.findUniqueOrThrow({
      where: { id: firstId },
      include: { userOrdinary: true },
    });
    firstCode = first.uniqueId ?? '';
    tenantName = first.userOrdinary?.username ?? '';
  }, 90_000);

  afterAll(async () => {
    await w.remove();
  }, 60_000);

  it('searches by booking number and guest name, also the name the lessor saved', async () => {
    const byCode = await request(w.server())
      .get(api(`?search=${encodeURIComponent(`#${firstCode.toLowerCase()}`)}`))
      .set(admin())
      .expect(200);
    expect(ids(byCode.body)).toEqual([firstId]);

    const byName = await request(w.server())
      .get(api(`?search=${encodeURIComponent(tenantName.toUpperCase())}`))
      .set(admin())
      .expect(200);
    expect(ids(byName.body)).toEqual([firstId]);

    const bySaved = await request(w.server())
      .get(api('?search=saved%20guest'))
      .set(admin())
      .expect(200);
    expect(ids(bySaved.body)).toEqual([secondId]);
    expect(bySaved.body.data.data[0].customer).toMatchObject({
      username: 'Saved Guest Name',
      company_name: null,
    });

    const none = await request(w.server())
      .get(api(`?search=${randomUUID()}`))
      .set(admin())
      .expect(200);
    expect(none.body.data.total).toBe(0);
  });

  it('orders by creation, newest first unless sort=oldest', async () => {
    const order = async (query: string) => {
      const res = await request(w.server())
        .get(api(`?per_page=100${query}`))
        .set(admin())
        .expect(200);
      const list = ids(res.body);
      return list.indexOf(firstId) - list.indexOf(secondId);
    };
    expect(await order('')).toBeGreaterThan(0);
    expect(await order('&sort=oldest')).toBeLessThan(0);
  });

  it("shows a booking with its lessor, payments and the lessor's record of the guest", async () => {
    const res = await request(w.server())
      .get(api(`/${secondId}`))
      .set(admin())
      .expect(200);
    const data = res.body.data as Json;
    expect(data.customer).toMatchObject({
      username: 'Saved Guest Name',
      nationality: 'Saudi',
      identity_residence: '1234567890',
    });
    expect(data.property.user.id).toBe(w.world.ownerId);
    expect(data.payment_lines.length).toBeGreaterThan(0);
    expect(data.price_calculation_details).toBeTruthy();
  });

  it('cancels a booking now: units freed, invoices returned, the tenant told', async () => {
    const before = await w.prisma.notification.count({
      where: { userId: named.id },
    });
    const done = await request(w.server())
      .post(api(`/cancellation/${firstId}`))
      .set(admin())
      .expect(200);
    expect(done.body).toMatchObject({
      message: 'The reservation has been successfully canceled',
      data: true,
    });

    const cancelled = await w.prisma.reservation.findUniqueOrThrow({
      where: { id: firstId },
      include: { withUInvoices: true },
    });
    expect(cancelled.status).toBe('cancel');
    expect(cancelled.deletedAt).toBeNull();
    expect(
      await w.prisma.reservedUnit.count({ where: { reservationId: firstId } }),
    ).toBe(0);
    expect(
      cancelled.withUInvoices.every((invoice) => invoice.haveReturned),
    ).toBe(true);
    expect(
      await w.prisma.creditorEInvoice.count({
        where: { electronicInvoiceId: cancelled.invoiceId },
      }),
    ).toBe(1);
    expect(
      await w.prisma.notification.count({ where: { userId: named.id } }),
    ).toBe(before + 1);

    const again = await request(w.server())
      .post(api(`/cancellation/${firstId}`))
      .set(admin())
      .expect(400);
    expect(again.body.message).toBe(
      'The reservation has already been canceled.',
    );
    await request(w.server())
      .post(api(`/cancellation/${randomUUID()}`))
      .set(admin())
      .expect(404);
    await request(w.server())
      .post(api('/cancellation/not-a-uuid'))
      .set(admin())
      .expect(404);
  });

  it('deletes only a cancelled booking (soft delete)', async () => {
    const refused = await request(w.server())
      .delete(api(`/${secondId}`))
      .set(admin())
      .expect(400);
    expect(refused.body.message).toBe(DELETE_NOT_CANCELLED);
    expect(
      (
        await w.prisma.reservation.findUniqueOrThrow({
          where: { id: secondId },
        })
      ).deletedAt,
    ).toBeNull();

    const done = await request(w.server())
      .delete(api(`/${firstId}`))
      .set(admin())
      .expect(200);
    expect(done.body).toMatchObject({
      message: 'Data deleted successfully',
      data: true,
    });
    const row = await w.prisma.reservation.findUniqueOrThrow({
      where: { id: firstId },
    });
    expect(row.deletedAt).not.toBeNull();
    await request(w.server())
      .get(api(`/${firstId}`))
      .set(admin())
      .expect(404);
    const listed = await request(w.server())
      .get(api(`?search=${encodeURIComponent(firstCode)}`))
      .set(admin())
      .expect(200);
    expect(listed.body.data.total).toBe(0);
    await request(w.server())
      .delete(api(`/${firstId}`))
      .set(admin())
      .expect(404);
    await request(w.server())
      .post(api(`/cancellation/${firstId}`))
      .set(admin())
      .expect(404);
  });

  it('is for the admin only', async () => {
    await request(w.server())
      .post(api(`/cancellation/${secondId}`))
      .set(saved.headers)
      .expect(401);
    await request(w.server())
      .delete(api(`/${secondId}`))
      .set(saved.headers)
      .expect(401);
    await request(w.server()).get(api('?search=x')).expect(401);
    expect(
      (
        await w.prisma.reservation.findUniqueOrThrow({
          where: { id: secondId },
        })
      ).status,
    ).toBe('accept');
  });
});
