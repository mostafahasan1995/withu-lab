import request from 'supertest';
import { JOURNAL_SOURCE } from '../../src/accounting/posting/source-types';
import { createActor, TestActor } from '../catalog/catalog-test-app';
import {
  createReservationsWorld,
  dayFromNow,
  ReservationsWorld,
} from './reservations-fixture';

type Json = Record<string, ReturnType<typeof JSON.parse>>;

describe('Lessor reception booking, invoices and cancellation (e2e)', () => {
  let w: ReservationsWorld;
  let intruder: TestActor;
  let customerId: string;
  let reservationId: string;
  const lessor = () => w.world.OWNER;
  const api = (path: string) => `/api/v1/business/${path}`;
  const quote = (body: object = {}, headers = lessor()) =>
    request(w.server())
      .post(api('reservation/CalculateTheReservationPrice'))
      .set(headers)
      .send({
        reservation_source: 'reception',
        status: 'day',
        unit_ids: [w.world.dayUnitId],
        from: dayFromNow(30),
        to: dayFromNow(31),
        tax_rate: true,
        ...body,
      })
      .expect(200)
      .then((res) => (res.body.data as Json).reservation_price_id as string);
  const add = (body: object, headers = lessor()) =>
    request(w.server())
      .post(api('reservation/add'))
      .set(headers)
      .send({ escorts: 2, escorts_child: 0, ...body });

  beforeAll(async () => {
    w = await createReservationsWorld();
    intruder = await createActor(w.ctx.app, 'business');
    const res = await request(w.server())
      .post(api('CustomerList/add'))
      .set(lessor())
      .send({
        username: 'Walk-in',
        identity_residence: '1234567890',
        identity_type: 'identity',
        nationality: 'SA',
        phone: '0555000111',
        city: 'Riyadh',
        country: 'SA',
        type: 'individual',
      })
      .expect(201);
    customerId = (res.body.data as Json).user_ordinary_id as string;
  }, 60_000);

  afterAll(async () => {
    await intruder.remove();
    await w.remove();
  }, 60_000);

  it('takes payments at the desk: invoice, receipt vouchers and journal entries', async () => {
    const snapshot = await quote({
      rent_discount_type: 'fixed',
      rent_discount_value: 30,
    });
    const res = await add({
      reservationPrice_id: snapshot,
      user_ordinary_id: customerId,
      note: 'VIP guest',
      payment_method: [
        { id: w.methods.Cash, amount: 50 },
        { id: w.methods.DeferredPayment, amount: 0 },
      ],
    });
    expect([res.status, res.body.message]).toEqual([
      201,
      'Data created successfully',
    ]);
    const data = res.body.data as Json;
    reservationId = data.id;
    expect(data).toMatchObject({
      status: 'accept',
      reservation_source: 'reception',
      received_amount: '50',
      rent_discount_type: 'fixed',
      rent_discount: '30',
      user_ordinary_id: customerId,
    });
    expect(data.payment).toBeUndefined();
    expect(Number(data.remaining_amount)).toBe(Number(data.final_price) - 50);

    const reservation = await w.prisma.reservation.findUniqueOrThrow({
      where: { id: reservationId },
      include: { notes: true },
    });
    expect(reservation.notes.map((note) => note.note)).toEqual(['VIP guest']);
    const invoice = await w.prisma.electronicInvoice.findUniqueOrThrow({
      where: { id: reservation.invoiceId ?? '' },
    });
    expect(invoice).toMatchObject({
      status: 'partiallyPaid',
      from: w.world.ownerId,
    });
    expect(invoice.partialPayment.toFixed(2)).toBe('50.00');
    expect(invoice.to).not.toBeNull();
    expect(
      await w.prisma.withUInvoice.count({ where: { reservationId } }),
    ).toBe(0);

    const bonds = await w.prisma.financialBond.findMany({
      where: { userId: w.world.ownerId, bondType: 'catch' },
    });
    expect(bonds).toHaveLength(2);
    expect(bonds.every((bond) => bond.accountTreeId !== null)).toBe(true);
    const cash = bonds.find((bond) => bond.amount?.toFixed(2) === '50.00');
    const posted = await w.prisma.journal.findMany({
      where: {
        sourceType: {
          in: [JOURNAL_SOURCE.EINVOICE, JOURNAL_SOURCE.FINANCIAL_BOND],
        },
        sourceId: { in: [invoice.id, cash?.id ?? ''] },
        deletedAt: null,
      },
    });
    expect(posted).toHaveLength(2);
  });

  it('refuses payments above the price and a missing payment method', async () => {
    const snapshot = await quote({ from: dayFromNow(35), to: dayFromNow(36) });
    const over = await add({
      reservationPrice_id: snapshot,
      user_ordinary_id: customerId,
      payment_method: [{ id: w.methods.Cash, amount: 99999 }],
    }).expect(400);
    expect(over.body.message).toBe(
      'The total payments must be less than or equal to the final price.',
    );
    const none = await add({
      reservationPrice_id: snapshot,
      user_ordinary_id: customerId,
    }).expect(400);
    expect(none.body.message).toBe(
      'The payment method field is required when reservation source is reception.',
    );
  });

  it('books only for the lessor’s own customers and units', async () => {
    const snapshot = await quote({ from: dayFromNow(37), to: dayFromNow(38) });
    const stranger = await w.newTenant();
    const notCustomer = await add({
      reservationPrice_id: snapshot,
      user_ordinary_id: stranger.id,
      payment_method: [{ id: w.methods.Cash, amount: 10 }],
    }).expect(400);
    expect(notCustomer.body.message).toBe(
      'you cannot make this action about customer not in your customers',
    );
    // Another lessor cannot book this lessor's unit, even with a quote of their own.
    const foreignQuote = await quote(
      { from: dayFromNow(37), to: dayFromNow(38) },
      {
        ...intruder.headers,
        lang: 'en',
      },
    );
    const foreign = await add(
      {
        reservationPrice_id: foreignQuote,
        user_ordinary_id: customerId,
        payment_method: [{ id: w.methods.Cash, amount: 10 }],
      },
      { ...intruder.headers, lang: 'en' },
    ).expect(400);
    expect(foreign.body.message).toContain(
      'The attribute does not belong to the authenticated user',
    );
  });

  it('lists the lessor’s reservations with filters and hides them from others', async () => {
    const list = await request(w.server())
      .get(api('reservation?status=accept&per_page=5'))
      .set(lessor())
      .expect(200);
    expect(list.body.data.total).toBe(1);
    expect(list.body.data.data[0]).toMatchObject({
      id: reservationId,
      can_cancel: true,
      user_ordinary: { id: customerId },
    });
    expect(list.body.data.data[0].units[0].reservation_details).toMatchObject({
      unit_id: w.world.dayUnitId,
    });
    const filtered = await request(w.server())
      .get(api('reservation/WithFilters?status=cancel&per_page=0'))
      .set(lessor())
      .expect(200);
    expect(filtered.body.data).toEqual([]);

    const totalFor = async (query: string) =>
      (
        await request(w.server())
          .get(api(`reservation?${query}`))
          .set(lessor())
          .expect(200)
      ).body.data.total;
    expect(await totalFor(`unit_id=${w.world.dayUnitId}`)).toBe(1);
    expect(await totalFor(`unit_id=${w.world.hourUnitId}`)).toBe(0);
    expect(await totalFor('unit_id=nope')).toBe(0);
    expect(await totalFor('payment_status=paid')).toBe(0);
    expect(await totalFor('payment_status=nope')).toBe(0);

    const show = await request(w.server())
      .get(api(`reservation/${reservationId}`))
      .set(lessor())
      .expect(200);
    expect(show.body.data.property.id).toBe(w.world.propertyId);
    expect(show.body.data.user_ordinary.id).toBe(customerId);
    await request(w.server())
      .get(api(`reservation/${reservationId}`))
      .set({ ...intruder.headers, lang: 'en' })
      .expect(404);

    // How it was paid and the guest as saved in the lessor's customer list.
    expect(show.body.data.payment_lines).toEqual([
      { name: 'Cash', amount: '50', bank_id: null },
      { name: 'DeferredPayment', amount: '0', bank_id: null },
    ]);
    expect(show.body.data.customer).toMatchObject({
      user_ordinary_id: customerId,
      username: 'Walk-in',
      identity_residence: '1234567890',
    });
    expect(show.body.data.invoice).toBeUndefined();
    expect(show.body.data.payments).toBeUndefined();
  });

  it('searches the list by booking number and guest name', async () => {
    const { uniqueId } = await w.prisma.reservation.findUniqueOrThrow({
      where: { id: reservationId },
    });
    const totalFor = async (search: string, headers = lessor()) =>
      (
        await request(w.server())
          .get(api(`reservation?search=${encodeURIComponent(search)}`))
          .set(headers)
          .expect(200)
      ).body.data.total;
    expect(await totalFor(`#${uniqueId}`)).toBe(1);
    expect(await totalFor((uniqueId ?? '').toLowerCase().slice(2))).toBe(1);
    expect(await totalFor('walk-IN')).toBe(1);
    expect(await totalFor('nobody here')).toBe(0);
    // The name the lessor saved for the guest also matches.
    const saved = { userId: w.world.ownerId, userOrdinaryId: customerId };
    await w.prisma.businessTenant.updateMany({
      where: saved,
      data: { username: 'Desk Name Zed' },
    });
    expect(await totalFor('name zed')).toBe(1);
    await w.prisma.businessTenant.updateMany({
      where: saved,
      data: { username: 'Walk-in' },
    });
    expect(await totalFor('', { ...intruder.headers, lang: 'en' })).toBe(0);
    expect(
      await totalFor(`#${uniqueId}`, { ...intruder.headers, lang: 'en' }),
    ).toBe(0);
    const admin = await request(w.server())
      .get(`/api/v1/admin/reservation/${reservationId}`)
      .set(w.admin.headers)
      .expect(200);
    expect(admin.body.data.id).toBe(reservationId);
  });

  it('offers the booking form data and the availability checks', async () => {
    const units = await request(w.server())
      .get(api('reservation/getPropertiesAndUnitsForBusiness'))
      .set(lessor())
      .expect(200);
    expect(units.body.data.map((unit: Json) => unit.id)).toContain(
      w.world.dayUnitId,
    );
    const dayUnit = (units.body.data as Json[]).find(
      (unit) => unit.id === w.world.dayUnitId,
    );
    expect(dayUnit).toMatchObject({
      rent_type: 'day',
      property: { id: w.world.propertyId },
    });
    expect(typeof dayUnit?.price).toBe('string');
    expect(typeof dayUnit?.num_person_guest).toBe('number');
    expect(Array.isArray(dayUnit?.services)).toBe(true);
    const free = await request(w.server())
      .post(api('reservation/checkUnitsAvailabilityByTimeFrame'))
      .set(lessor())
      .send({
        units_id: [w.world.dayUnitId],
        start_date: dayFromNow(60),
        end_date: dayFromNow(62),
        rent_type: 'daily',
      })
      .expect(200);
    expect(free.body.data.user_sent_date.availability).toBe(true);
    const taken = await request(w.server())
      .post(api('reservation/checkUnitsAvailabilityByTimeFrame'))
      .set(lessor())
      .send({
        units_id: [w.world.dayUnitId],
        start_date: dayFromNow(29),
        end_date: dayFromNow(30),
        rent_type: 'daily',
      })
      .expect(200);
    expect(taken.body.data.user_sent_date.availability).toBe(false);
    const calendar = await request(w.server())
      .post(api('reservation/getOverlappingDaysWithHours'))
      .set(lessor())
      .send({ units_id: [w.world.dayUnitId] })
      .expect(200);
    expect(calendar.body.message).toBe('Data displayed successfully');
  });

  it('cancels a reception booking, returns the invoice with a credit note and frees the unit', async () => {
    const reservation = await w.prisma.reservation.findUniqueOrThrow({
      where: { id: reservationId },
    });
    const cancelPath = api(`reservation/cancellation/${reservationId}/false`);
    // Another lessor gets the unknown-id answer, whatever the booking's amounts and state.
    const unknownPath = api(
      'reservation/cancellation/9d2e313c-0000-4000-8000-000000000000/false',
    );
    const foreign = async (body: object) => {
      for (const path of [cancelPath, unknownPath]) {
        const res = await request(w.server())
          .post(path)
          .set({ ...intruder.headers, lang: 'en' })
          .send(body)
          .expect(400);
        expect([path, res.body.message]).toEqual([
          path,
          'The selected id is invalid.',
        ]);
      }
    };
    await foreign({});
    await foreign({ payment_methods: [{ id: w.methods.Cash, amount: 51 }] });
    const noMethod = await request(w.server())
      .post(cancelPath)
      .set(lessor())
      .send({})
      .expect(400);
    expect(noMethod.body.message).toBe('The payment method is required.');
    const tooMuch = await request(w.server())
      .post(cancelPath)
      .set(lessor())
      .send({ payment_methods: [{ id: w.methods.Cash, amount: 51 }] })
      .expect(400);
    expect(tooMuch.body.message).toBe(
      'The payment amount must be less than or equal to the received amount.',
    );
    const res = await request(w.server())
      .post(cancelPath)
      .set(lessor())
      .send({ payment_methods: [{ id: w.methods.Cash, amount: 30 }] })
      .expect(200);
    expect(res.body.message).toBe(
      'The reservation has been successfully canceled',
    );
    expect(res.body.data.data[0]).toMatchObject({
      id: reservationId,
      status: 'cancel',
      can_cancel: false,
    });
    expect(
      await w.prisma.reservedUnit.count({ where: { reservationId } }),
    ).toBe(0);
    const note = await w.prisma.creditorEInvoice.findFirstOrThrow({
      where: { electronicInvoiceId: reservation.invoiceId },
    });
    expect(note.totalIncludingVat.toFixed(2)).toBe('30.00');
    expect(
      (
        await w.prisma.electronicInvoice.findUniqueOrThrow({
          where: { id: reservation.invoiceId ?? '' },
        })
      ).haveReturned,
    ).toBe(true);
    expect(
      await w.prisma.journal.count({
        where: {
          sourceType: JOURNAL_SOURCE.CREDITOR_EINVOICE,
          sourceId: note.id,
          deletedAt: null,
        },
      }),
    ).toBe(1);
    const again = await request(w.server())
      .post(cancelPath)
      .set(lessor())
      .send({ payment_methods: [{ id: w.methods.Cash, amount: 10 }] })
      .expect(400);
    expect(again.body.message).toBe(
      'The reservation has already been canceled.',
    );
    await foreign({ payment_methods: [{ id: w.methods.Cash, amount: 10 }] });
    // The dates are free again.
    const rebook = await add({
      reservationPrice_id: await quote(),
      user_ordinary_id: customerId,
      payment_method: [{ id: w.methods.Cash, amount: 10 }],
    }).expect(201);
    expect((rebook.body.data as Json).status).toBe('accept');
    const firstOf = async (query: string) =>
      (
        await request(w.server())
          .get(api(`reservation?per_page=5${query}`))
          .set(lessor())
          .expect(200)
      ).body.data.data[0].id;
    expect(await firstOf('')).toBe((rebook.body.data as Json).id);
    expect(await firstOf('&sort=oldest')).toBe(reservationId);
  });

  it('deletes only the lessor’s own reservation', async () => {
    await request(w.server())
      .delete(api(`reservation/${reservationId}`))
      .set({ ...intruder.headers, lang: 'en' })
      .expect(404);
    await request(w.server())
      .delete(api(`reservation/${reservationId}`))
      .set(lessor())
      .expect(200);
    await request(w.server())
      .delete(api(`reservation/${reservationId}`))
      .set(lessor())
      .expect(404);
  });
});
