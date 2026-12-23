import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { localToday } from '../../src/catalog/common/app-days';
import {
  createReservationsWorld,
  dayFromNow,
  ReservationsWorld,
  Tenant,
} from '../reservations/reservations-fixture';
import { businessIdOf, createActor, TestActor } from './catalog-test-app';

type Json = Record<string, ReturnType<typeof JSON.parse>>;
type Day = {
  date: string;
  price: number | null;
  source: 'day' | 'weekend' | 'base';
  day_price: number | null;
  blocked: boolean;
  past: boolean;
  booking: { id: string; unique_id: string; guest: string | null } | null;
};

const DAY_MS = 86_400_000;
const NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];
const weekday = (day: string) =>
  NAMES[new Date(`${day}T00:00:00Z`).getUTCDay()];
const plus = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS)
    .toISOString()
    .slice(0, 10);
/** The first `name` day on or after `day`. */
const nextWeekday = (day: string, name: string) => {
  let d = day;
  while (weekday(d) !== name) d = plus(d, 1);
  return d;
};

describe('Business calendar (e2e)', () => {
  let w: ReservationsWorld;
  let tenant: Tenant;
  let stranger: TestActor;
  let STRANGER: Record<string, string>;
  let OWNER: Record<string, string>;
  let unitId: string;
  let hourUnitId: string;
  let longPriceId: string;
  let bookingId: string;
  const api = (path: string) => `/api/v1/${path}`;
  const month = (id: string, m: string, headers = OWNER) =>
    request(w.server())
      .get(api(`business/calendar/${id}?month=${m}`))
      .set(headers);
  const put = (id: string, body: object, headers = OWNER) =>
    request(w.server())
      .put(api(`business/calendar/${id}/days`))
      .set(headers)
      .send(body);
  const dayOf = async (id: string, day: string): Promise<Day> => {
    const res = await month(id, day.slice(0, 7)).expect(200);
    const found = (res.body.data.days as Day[]).find((d) => d.date === day);
    expect(found).toBeDefined();
    return found as Day;
  };
  const dayPriceRow = (id: string, day: string) =>
    w.prisma.unitDayPrice.findUnique({
      where: {
        unitId_date: { unitId: id, date: new Date(`${day}T00:00:00Z`) },
      },
    });
  const blockedRow = (id: string, day: string) =>
    w.prisma.blockedDate.findUnique({
      where: {
        unitId_blockedDate: {
          unitId: id,
          blockedDate: new Date(`${day}T00:00:00Z`),
        },
      },
    });

  // Booked nights: +30 and +31 (the fixture's quote).
  const booked = [dayFromNow(30), dayFromNow(31)];

  beforeAll(async () => {
    w = await createReservationsWorld();
    OWNER = w.world.OWNER;
    unitId = w.world.dayUnitId;
    hourUnitId = w.world.hourUnitId;
    tenant = await w.newTenant();
    stranger = await createActor(w.ctx.app, 'business');
    await businessIdOf(w.prisma, stranger.headers);
    STRANGER = { ...stranger.headers, lang: 'en' };
    await w.prisma.priceLastWeek.create({
      data: { unitId, day: 'thursday', price: 150 },
    });
    longPriceId = (
      await w.prisma.longPrice.create({
        data: {
          key: `e2e-calendar-${randomUUID().slice(0, 8)}`,
          name: 'Three nights',
          description: 'long stay',
          numDay: 3,
          type: 'day',
        },
      })
    ).id;
    bookingId = await w.bookAndPay(tenant);
  }, 60_000);

  afterAll(async () => {
    await w.remove();
    await w.prisma.longPrice.delete({ where: { id: longPriceId } });
    await stranger.remove();
  }, 60_000);

  it('lists the owner units for the picker, not another owner', async () => {
    const res = await request(w.server())
      .get(api('business/calendar/units'))
      .set(OWNER)
      .expect(200);
    const units = res.body.data as Json[];
    expect(units.map((u) => u.id)).toEqual(
      expect.arrayContaining([unitId, hourUnitId]),
    );
    expect(units.find((u) => u.id === hourUnitId)).toMatchObject({
      rent_type: 'hour',
      property_id: w.world.propertyId,
    });
    expect(String(units[0].property_name)).toContain('Pricing prop');
    const theirs = await request(w.server())
      .get(api('business/calendar/units'))
      .set(STRANGER)
      .expect(200);
    expect(theirs.body.data).toEqual([]);
  });

  it('shows a month: base and weekend prices, the booked days, past days and the settings', async () => {
    const today = localToday();
    const res = await month(unitId, today.slice(0, 7)).expect(200);
    const data = res.body.data as Json;
    expect(data.month).toBe(today.slice(0, 7));
    expect(data.today).toBe(today);
    expect(data.unit).toMatchObject({
      id: unitId,
      rent_type: 'day',
      base_price: 100,
      less_time_reservation: 0,
      more_time_reservation: 0,
      availability_window: '3',
      enabled_discounts: 0,
    });
    const discount = (data.unit.discounts as Json[]).find(
      (d) => d.id === longPriceId,
    );
    expect(discount).toMatchObject({
      enabled: false,
      percent: null,
      num_day: 3,
    });
    const days = data.days as Day[];
    for (const day of days) {
      expect(day.past).toBe(day.date < today);
      const thursday = weekday(day.date) === 'thursday';
      expect(day).toMatchObject({
        price: thursday ? 150 : 100,
        source: thursday ? 'weekend' : 'base',
        day_price: null,
      });
    }
    const held = await dayOf(unitId, booked[0]);
    const code = (
      await w.prisma.reservation.findUniqueOrThrow({ where: { id: bookingId } })
    ).uniqueId;
    expect(held.booking).toEqual({
      id: bookingId,
      unique_id: code,
      guest: expect.stringContaining('Tenant'),
    });
    expect((await dayOf(unitId, booked[1])).booking?.id).toBe(bookingId);
    // A guest without an account name shows the name the owner saved in the customer list
    // (the booking saved the tenant there).
    await w.prisma.userOrdinary.update({
      where: { id: tenant.id },
      data: { username: null },
    });
    const saved = await w.prisma.businessTenant.updateMany({
      where: { userId: w.world.ownerId, userOrdinaryId: tenant.id },
      data: { username: 'Saved Guest' },
    });
    expect(saved.count).toBeGreaterThan(0);
    expect((await dayOf(unitId, booked[0])).booking?.guest).toBe('Saved Guest');
    expect((await dayOf(unitId, plus(booked[1], 1))).booking).toBeNull();
  });

  it('sets the price of one day, then removes it (back to the weekend / base price)', async () => {
    const day = nextWeekday(dayFromNow(50), 'thursday');
    const res = await put(unitId, { from: day, price: 80 }).expect(200);
    expect(res.body.data).toMatchObject({ changed: 1, skipped_booked: 0 });
    expect(res.body.data.days).toEqual([
      expect.objectContaining({
        date: day,
        price: 80,
        source: 'day',
        day_price: 80,
      }),
    ]);
    expect(Number((await dayPriceRow(unitId, day))?.price)).toBe(80);
    expect(await dayOf(unitId, day)).toMatchObject({
      price: 80,
      source: 'day',
    });

    await put(unitId, { from: day, price: null }).expect(200);
    expect(await dayPriceRow(unitId, day)).toBeNull();
    expect(await dayOf(unitId, day)).toMatchObject({
      price: 150,
      source: 'weekend',
      day_price: null,
    });
  });

  it('blocks a day and frees it again', async () => {
    const day = dayFromNow(52);
    await put(unitId, { from: day, status: 'blocked' }).expect(200);
    const row = await blockedRow(unitId, day);
    expect(row).not.toBeNull();
    expect(row?.hours).toBeNull();
    expect((await dayOf(unitId, day)).blocked).toBe(true);
    await put(unitId, { from: day, status: 'available' }).expect(200);
    expect(await blockedRow(unitId, day)).toBeNull();
    expect((await dayOf(unitId, day)).blocked).toBe(false);
  });

  it('changes a range but skips the days a booking holds', async () => {
    const from = plus(booked[0], -1);
    const to = plus(booked[1], 1);
    const res = await put(unitId, {
      from,
      to,
      price: 90,
      status: 'blocked',
    }).expect(200);
    expect(res.body.data).toMatchObject({ changed: 2, skipped_booked: 2 });
    for (const day of [from, to]) {
      expect(Number((await dayPriceRow(unitId, day))?.price)).toBe(90);
      expect(await blockedRow(unitId, day)).not.toBeNull();
    }
    for (const day of booked) {
      expect(await dayPriceRow(unitId, day)).toBeNull();
      expect(await blockedRow(unitId, day)).toBeNull();
    }
    await put(unitId, { from, to, price: '', status: 'available' }).expect(200);
    expect(await w.prisma.unitDayPrice.count({ where: { unitId } })).toBe(0);
  });

  it('refuses past days, a reversed range, an empty change and a bad price or month', async () => {
    const past = await put(unitId, {
      from: dayFromNow(-1),
      price: 50,
    }).expect(422);
    expect(Object.keys(past.body.errors)).toEqual(['from']);
    const reversed = await put(unitId, {
      from: dayFromNow(40),
      to: dayFromNow(39),
      price: 50,
    }).expect(422);
    expect(Object.keys(reversed.body.errors)).toEqual(['to']);
    const empty = await put(unitId, { from: dayFromNow(40) }).expect(422);
    expect(Object.keys(empty.body.errors)).toEqual(['status']);
    for (const price of [-5, 'abc', 10.555]) {
      const bad = await put(unitId, { from: dayFromNow(40), price }).expect(
        422,
      );
      expect(Object.keys(bad.body.errors)).toEqual(['price']);
    }
    const status = await put(unitId, {
      from: dayFromNow(40),
      status: 'busy',
    }).expect(422);
    expect(Object.keys(status.body.errors)).toEqual(['status']);
    const date = await put(unitId, { from: '2030-02-30', price: 5 }).expect(
      422,
    );
    expect(Object.keys(date.body.errors)).toEqual(['from']);
    await month(unitId, '2030-13').expect(422);
    expect(await w.prisma.unitDayPrice.count({ where: { unitId } })).toBe(0);
  });

  it('saves the base price', async () => {
    await request(w.server())
      .put(api(`business/calendar/${unitId}/base-price`))
      .set(OWNER)
      .send({ price: 120 })
      .expect(200);
    const row = await w.prisma.price.findUniqueOrThrow({ where: { unitId } });
    expect(Number(row.price)).toBe(120);
    const day = nextWeekday(dayFromNow(60), 'monday');
    expect(await dayOf(unitId, day)).toMatchObject({
      price: 120,
      source: 'base',
    });
    await request(w.server())
      .put(api(`business/calendar/${unitId}/base-price`))
      .set(OWNER)
      .send({ price: -1 })
      .expect(422);
    await request(w.server())
      .put(api(`business/calendar/${unitId}/base-price`))
      .set(OWNER)
      .send({ price: 100 })
      .expect(200);
  });

  it('prices a stay with the day price, the weekend and base prices, and the discount on top', async () => {
    // Wed (day price 80), Thu (weekend 150), Fri (base 100); 10% off a stay of 3 nights.
    const wed = nextWeekday(dayFromNow(70), 'wednesday');
    await put(unitId, { from: wed, price: 80 }).expect(200);
    await w.prisma.longPriceUnitPivot.create({
      data: { unitId, longPriceId, price: 10 },
    });
    const quote = await request(w.server())
      .post(api('reservation/CalculateTheReservationPrice'))
      .set({ lang: 'en' })
      .send({
        reservation_source: 'with_u',
        status: 'day',
        unit_ids: [unitId],
        from: wed,
        to: plus(wed, 3),
      })
      .expect(200);
    const unit = quote.body.data.details_unit_prices[0] as Json;
    expect(unit.days).toEqual({
      [wed]: expect.objectContaining({
        beforePrice: 80,
        afterPrice: 72,
        count: 1,
      }),
      thursday: expect.objectContaining({
        beforePrice: 150,
        afterPrice: 135,
        count: 1,
      }),
      friday: expect.objectContaining({
        beforePrice: 100,
        afterPrice: 90,
        count: 1,
      }),
    });
    expect(unit).toMatchObject({
      long_term_offer: 10,
      total_unit_price_before: 330,
      total_unit_price_after: 297,
    });
    expect(quote.body.data.total_price).toBe(297);
    const settings = (await month(unitId, wed.slice(0, 7)).expect(200)).body
      .data.unit as Json;
    expect(settings.enabled_discounts).toBe(1);
    expect(
      (settings.discounts as Json[]).find((d) => d.id === longPriceId),
    ).toMatchObject({ enabled: true, percent: 10 });
    await w.prisma.longPriceUnitPivot.deleteMany({ where: { unitId } });
    await put(unitId, { from: wed, price: null }).expect(200);
  });

  it('prices the hours of a day with its day price (hour unit)', async () => {
    const day = dayFromNow(75);
    await put(hourUnitId, { from: day, price: 30 }).expect(200);
    const quote = await request(w.server())
      .post(api('reservation/CalculateTheReservationPrice'))
      .set({ lang: 'en' })
      .send({
        reservation_source: 'with_u',
        status: 'hour',
        unit_ids: [hourUnitId],
        from: `${plus(day, -1)} 22:00:00`,
        to: `${day} 02:00:00`,
      })
      .expect(200);
    // Two hours at 50 the day before, two at 30 on the day.
    expect(quote.body.data.details_unit_prices[0]).toMatchObject({
      num_hours: 4,
      total_unit_price_after: 160,
    });
    // "محجوز" on an hour unit blocks the whole day.
    await put(hourUnitId, { from: day, status: 'blocked' }).expect(200);
    expect((await blockedRow(hourUnitId, day))?.hours).toBeNull();
    expect((await dayOf(hourUnitId, day)).blocked).toBe(true);
  });

  it('a blocked day cannot be booked', async () => {
    const day = dayFromNow(80);
    await put(unitId, { from: day, status: 'blocked' }).expect(200);
    const calendar = await request(w.server())
      .post(api('reservation/getOverlappingDaysWithHours'))
      .send({ units_id: [unitId] })
      .expect(200);
    expect(calendar.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ day, is_blocked: true }),
      ]),
    );
    const snapshot = await w.quote(tenant, {
      from: plus(day, -1),
      to: plus(day, 1),
    });
    const res = await request(w.server())
      .post(api('ordinaries/reservation/add'))
      .set(tenant.headers)
      .send({
        reservationPrice_id: snapshot,
        escorts: 1,
        escorts_child: 0,
        received_amount_tenant: 2,
      })
      .expect(400);
    expect(res.body.message).toBe(
      'The selected unit(s) are no longer available for reservation.',
    );
  });

  it('another business can neither read nor change the calendar', async () => {
    const day = dayFromNow(85);
    await month(unitId, day.slice(0, 7), STRANGER).expect(404);
    await put(
      unitId,
      { from: day, price: 1, status: 'blocked' },
      STRANGER,
    ).expect(404);
    await request(w.server())
      .put(api(`business/calendar/${unitId}/base-price`))
      .set(STRANGER)
      .send({ price: 1 })
      .expect(404);
    expect(await dayPriceRow(unitId, day)).toBeNull();
    expect(await blockedRow(unitId, day)).toBeNull();
    expect(
      Number(
        (await w.prisma.price.findUniqueOrThrow({ where: { unitId } })).price,
      ),
    ).toBe(100);
    // An unknown unit answers the same; no token is a 401.
    await month(randomUUID(), day.slice(0, 7)).expect(404);
    await request(w.server())
      .get(api(`business/calendar/${unitId}`))
      .expect(401);
  });
});
