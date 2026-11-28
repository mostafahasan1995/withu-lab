import request from 'supertest';
import {
  createReservationsWorld,
  dayFromNow,
  ReservationsWorld,
  Tenant,
} from './reservations-fixture';

const byNumber = (a: number, b: number) => a - b;

describe('Simultaneous bookings (e2e)', () => {
  let w: ReservationsWorld;
  const add = (who: Tenant, snapshot: string) =>
    request(w.server())
      .post('/api/v1/ordinaries/reservation/add')
      .set(who.headers)
      .send({
        reservationPrice_id: snapshot,
        escorts: 1,
        escorts_child: 0,
        received_amount_tenant: 2,
      });

  beforeAll(async () => {
    w = await createReservationsWorld();
  }, 60_000);

  afterAll(async () => {
    await w.remove();
  }, 60_000);

  it('lets only one of three parallel bookings of the same unit and dates succeed', async () => {
    const tenants = await Promise.all([
      w.newTenant(),
      w.newTenant(),
      w.newTenant(),
    ]);
    const dates = { from: dayFromNow(40), to: dayFromNow(42) };
    const snapshots = await Promise.all(
      tenants.map((tenant) => w.quote(tenant, dates)),
    );

    const answers = await Promise.all(
      tenants.map((tenant, index) => add(tenant, snapshots[index])),
    );

    expect(answers.map((res) => res.status).sort(byNumber)).toEqual([
      201, 400, 400,
    ]);
    for (const res of answers.filter((item) => item.status === 400)) {
      expect(res.body.message).toBe(
        'The selected unit(s) are no longer available for reservation.',
      );
    }
    const held = await w.prisma.reservation.findMany({
      where: { userId: w.world.ownerId, status: { not: 'cancel' } },
    });
    expect(held).toHaveLength(1);
    expect(
      await w.prisma.reservedUnit.count({
        where: { unitId: w.world.dayUnitId },
      }),
    ).toBe(1);
  });

  it('overlapping dates are refused too, a neighbouring night is not', async () => {
    const tenant = await w.newTenant();
    const overlap = await add(
      tenant,
      await w.quote(tenant, { from: dayFromNow(41), to: dayFromNow(43) }),
    );
    expect(overlap.status).toBe(400);
    const next = await add(
      tenant,
      await w.quote(tenant, { from: dayFromNow(42), to: dayFromNow(44) }),
    );
    expect(next.status).toBe(201);
  });

  it('books hourly slots: the last booked hour is held, the next hour is free', async () => {
    const tenant = await w.newTenant();
    const day = dayFromNow(55);
    const hourly = (from: string, to: string) =>
      w.quote(tenant, {
        status: 'hour',
        unit_ids: [w.world.hourUnitId],
        from: `${day} ${from}:00:00`,
        to: `${day} ${to}:00:00`,
      });
    const first = await add(tenant, await hourly('10', '13'));
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({
      rent_type: 'hour',
      num_hours: 3,
      to: `${day} 13:00:00`,
    });
    const slots = await w.prisma.reservedUnit.findFirstOrThrow({
      where: { reservationId: first.body.data.id as string },
    });
    expect(slots.dayHour).toEqual([
      { day, hours: ['10:00', '11:00', '12:00'] },
    ]);
    // 12:00 is the last booked hour of the first booking, so booking from 12:00 overlaps.
    const overlap = await add(tenant, await hourly('12', '14'));
    expect(overlap.status).toBe(400);
    const next = await add(tenant, await hourly('13', '15'));
    expect(next.status).toBe(201);
  });

  it('confirms a payment once when the provider sends the webhook twice at the same time', async () => {
    const tenant = await w.newTenant();
    const snapshot = await w.quote(tenant, {
      from: dayFromNow(65),
      to: dayFromNow(66),
    });
    const created = await add(tenant, snapshot);
    const payment = await w.prisma.reservationPayment.findFirstOrThrow({
      where: { reservationId: created.body.data.id as string },
    });
    const answers = await Promise.all([
      w.webhook(payment.providerPaymentId ?? '', 'paid'),
      w.webhook(payment.providerPaymentId ?? '', 'paid'),
    ]);
    expect(answers.map((res) => res.status)).toEqual([200, 200]);
    expect(
      await w.prisma.accountStatement.count({
        where: { reservationId: created.body.data.id as string },
      }),
    ).toBe(1);
    expect(
      await w.prisma.withUInvoice.count({
        where: { reservationId: created.body.data.id as string },
      }),
    ).toBe(1);
  });

  it('gives a one-use coupon to one booking and rolls the other back whole', async () => {
    await w.prisma.coupon.create({
      data: {
        name: 'One use',
        code: 'RACE1',
        numUsage: 1,
        typeCoupon: 'percent',
        valueCoupon: 10,
        from: new Date(`${dayFromNow(-1)}T00:00:00Z`),
        to: new Date(`${dayFromNow(5)}T00:00:00Z`),
        userId: w.world.ownerId,
      },
    });
    const [a, b] = await Promise.all([w.newTenant(), w.newTenant()]);
    const first = await w.quote(a, {
      code_coupon: 'RACE1',
      unit_ids: [w.world.dayUnitId],
      from: dayFromNow(50),
      to: dayFromNow(51),
    });
    const second = await w.quote(b, {
      code_coupon: 'RACE1',
      unit_ids: [w.world.serviceUnitId],
      from: dayFromNow(50),
      to: dayFromNow(51),
    });

    const answers = await Promise.all([add(a, first), add(b, second)]);

    expect(answers.map((res) => res.status).sort(byNumber)).toEqual([201, 400]);
    const refused = answers.find((res) => res.status === 400);
    expect(refused?.body.message).toBe(
      'The selected coupon is no longer available.',
    );
    const coupon = await w.prisma.coupon.findFirstOrThrow({
      where: { code: 'RACE1' },
    });
    expect(coupon).toMatchObject({ remainingUsage: 1, status: 'inactive' });
    // The refused booking left nothing behind: its unit is still free.
    const loserUnitId =
      answers[0].status === 400 ? w.world.dayUnitId : w.world.serviceUnitId;
    expect(
      await w.prisma.reservedUnit.count({
        where: {
          unitId: loserUnitId,
          from: { gte: new Date(`${dayFromNow(49)}T00:00:00Z`) },
        },
      }),
    ).toBe(0);
  });
});
