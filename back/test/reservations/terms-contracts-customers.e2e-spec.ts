import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createActor, TestActor } from '../catalog/catalog-test-app';
import {
  createReservationsWorld,
  ReservationsWorld,
} from './reservations-fixture';

type Json = Record<string, ReturnType<typeof JSON.parse>>;

describe('Terms, contracts and customer list (e2e)', () => {
  let w: ReservationsWorld;
  let other: TestActor;
  const lessor = () => w.world.OWNER;
  const otherHeaders = () => ({ ...other.headers, lang: 'en' });
  const api = (path: string) => `/api/v1/${path}`;

  beforeAll(async () => {
    w = await createReservationsWorld();
    other = await createActor(w.ctx.app, 'business');
  }, 60_000);

  afterAll(async () => {
    // Only this suite's lessors: other suites running at the same time keep their customers
    // (their reception invoices point at them).
    const lessors = { userId: { in: [w.world.ownerId, other.id] } };
    await w.prisma.contract.deleteMany({ where: lessors });
    await w.prisma.businessTenant.deleteMany({ where: lessors });
    await w.prisma.userOrdinary.deleteMany({ where: { phone: '0555111222' } });
    await other.remove();
    await w.remove();
  }, 60_000);

  describe('terms', () => {
    const terms = {
      insurance: true,
      insurance_value: 50,
      conditions: 'No smoking',
      cancellation_policy: 'Free until 3 days before',
      number_cancellation_days: true,
      number_cancellation_days_value: 3,
    };

    it('saves the lessor terms and serves them to the lessor and, without login, to anyone', async () => {
      const saved = await request(w.server())
        .post(api('business/terms'))
        .set(lessor())
        .send(terms)
        .expect(201);
      expect(saved.body.message).toBe('Data created successfully');
      expect(saved.body.data).toMatchObject({
        insurance: 1,
        insurance_value: 50,
        conditions: 'No smoking',
        number_cancellation_days: 1,
        number_cancellation_days_value: 3,
        user_id: w.world.ownerId,
      });
      const own = await request(w.server())
        .get(api('business/terms'))
        .set(lessor())
        .expect(200);
      expect(own.body.data.id).toBe(saved.body.data.id);
      const publicView = await request(w.server())
        .get(api(`terms/${w.world.ownerId}`))
        .expect(200);
      expect(publicView.body.data.cancellation_policy).toBe(
        'Free until 3 days before',
      );
      const none = await request(w.server())
        .get(api(`terms/${randomUUID()}`))
        .expect(200);
      expect(none.body.data).toBeNull();
    });

    it('updates in place and asks for the value when a switch changes', async () => {
      const missing = await request(w.server())
        .post(api('business/terms'))
        .set(lessor())
        .send({ ...terms, insurance: false, insurance_value: undefined })
        .expect(400);
      expect(missing.body.message).toBe(
        'The insurance value field is required.',
      );
      await request(w.server())
        .post(api('business/terms'))
        .set(lessor())
        .send({ ...terms, conditions: 'Quiet hours' })
        .expect(201);
      expect(
        await w.prisma.termsConditionsUser.count({
          where: { userId: w.world.ownerId },
        }),
      ).toBe(1);
      const invalid = await request(w.server())
        .post(api('business/terms'))
        .set(lessor())
        .send({ insurance: true })
        .expect(400);
      expect(invalid.body.message).toContain(
        'The conditions field is required.',
      );
    });

    it('stores the editor HTML sanitized and refuses an empty editor or a negative value', async () => {
      const saved = await request(w.server())
        .post(api('business/terms'))
        .set(lessor())
        .send({
          ...terms,
          conditions:
            '<p class="text-align-center" style="color:red"><strong>No</strong> smoking<img src=x onerror=alert(1)></p><script>alert(1)</script>',
          cancellation_policy: '<ul><li><p>Free</p></li></ul>',
        })
        .expect(201);
      expect(saved.body.data).toMatchObject({
        conditions:
          '<p class="text-align-center"><strong>No</strong> smoking</p>',
        cancellation_policy: '<ul><li><p>Free</p></li></ul>',
      });
      const row = await w.prisma.termsConditionsUser.findUnique({
        where: { userId: w.world.ownerId },
      });
      expect(row?.conditions).toBe(
        '<p class="text-align-center"><strong>No</strong> smoking</p>',
      );
      const empty = await request(w.server())
        .post(api('business/terms'))
        .set(lessor())
        .send({ ...terms, conditions: '<p></p>' })
        .expect(400);
      expect(empty.body.message).toBe('The conditions field is required.');
      const negative = await request(w.server())
        .post(api('business/terms'))
        .set(lessor())
        .send({ ...terms, number_cancellation_days_value: -1 })
        .expect(400);
      expect(negative.body.message).toContain('must be at least 0');
    });

    it('limits each text to 2500 visible characters; formatting does not count', async () => {
      const bold = `<p><strong>${'a'.repeat(2500)}</strong></p>`;
      await request(w.server())
        .post(api('business/terms'))
        .set(lessor())
        .send({
          ...terms,
          conditions: bold,
          cancellation_policy: 'x'.repeat(2500),
        })
        .expect(201);
      const before = await w.prisma.termsConditionsUser.findUnique({
        where: { userId: w.world.ownerId },
      });
      const tooLong = await request(w.server())
        .post(api('business/terms'))
        .set(lessor())
        .send({ ...terms, conditions: `<p>${'a'.repeat(2501)}</p>` })
        .expect(400);
      expect(tooLong.body.message).toBe(
        'The conditions may not be longer than 2500 characters (formatting does not count).',
      );
      const arabic = await request(w.server())
        .post(api('business/terms'))
        .set({ ...lessor(), lang: 'ar' })
        .send({ ...terms, cancellation_policy: 'x'.repeat(2501) })
        .expect(400);
      expect(arabic.body.message).toBe(
        'يجب ألا يتجاوز نص سياسة الإلغاء 2500 حرف (لا يُحتسب التنسيق).',
      );
      const after = await w.prisma.termsConditionsUser.findUnique({
        where: { userId: w.world.ownerId },
      });
      expect(after?.conditions).toBe(before?.conditions);
    });
  });

  describe('contracts', () => {
    let contractId: string;

    it('answers 422 in the Laravel style with the custom texts', async () => {
      const res = await request(w.server())
        .post(api('business/contract/add'))
        .set(lessor())
        .send({ description: 'd' })
        .expect(422);
      expect(res.body.errors).toMatchObject({
        name: ['Please enter the name'],
        content: ['Please enter the content'],
        active: ['Please enter contract status'],
      });
    });

    it('creates, lists, updates and deletes only the lessor’s own contracts', async () => {
      const created = await request(w.server())
        .post(api('business/contract/add'))
        .set(lessor())
        .send({
          name: 'Standard',
          description: 'Short stay',
          content: 'Terms…',
          active: true,
        })
        .expect(201);
      contractId = (created.body.data as Json).id as string;
      expect(created.body.data).toMatchObject({
        name: 'Standard',
        active: true,
        user_id: w.world.ownerId,
      });
      await request(w.server())
        .post(api('business/contract/add'))
        .set(otherHeaders())
        .send({ name: 'Theirs', description: 'x', content: 'y', active: false })
        .expect(201);

      const list = await request(w.server())
        .get(api('business/contract'))
        .set(lessor())
        .expect(200);
      expect(list.body.data.map((row: Json) => row.name)).toEqual(['Standard']);
      await request(w.server())
        .get(api(`business/contract/${contractId}`))
        .set(otherHeaders())
        .expect(404);
      await request(w.server())
        .post(api(`business/contract/update/${contractId}`))
        .set(otherHeaders())
        .send({ name: 'Hacked' })
        .expect(404);
      const updated = await request(w.server())
        .post(api(`business/contract/update/${contractId}`))
        .set(lessor())
        .send({ name: 'Renamed', active: false })
        .expect(200);
      expect(updated.body).toMatchObject({
        message: 'Update data successfully',
        data: { name: 'Renamed', active: false },
      });
      await request(w.server())
        .delete(api(`business/contract/${contractId}`))
        .set(otherHeaders())
        .expect(404);
      await request(w.server())
        .delete(api(`business/contract/${contractId}`))
        .set(lessor())
        .expect(200);
      await request(w.server())
        .get(api(`business/contract/${contractId}`))
        .set(lessor())
        .expect(404);
    });
  });

  describe('customer list', () => {
    const customer = {
      username: 'Ali',
      identity_residence: '2000000001',
      identity_type: 'identity',
      nationality: 'SA',
      phone: '0555111222',
      city: 'Jeddah',
      country: 'SA',
      type: 'individual',
    };
    let ordinaryId: string;

    it('adds a customer, creating the tenant account from the phone, once per phone', async () => {
      const res = await request(w.server())
        .post(api('business/CustomerList/add'))
        .set(lessor())
        .send(customer)
        .expect(201);
      ordinaryId = (res.body.data as Json).user_ordinary_id as string;
      expect(res.body.data).toMatchObject({
        user_id: w.world.ownerId,
        phone: '0555111222',
        type: 'individual',
      });
      expect(
        await w.prisma.userOrdinary.count({
          where: { id: ordinaryId, phone: '0555111222' },
        }),
      ).toBe(1);
      const duplicate = await request(w.server())
        .post(api('business/CustomerList/add'))
        .set(lessor())
        .send(customer)
        .expect(422);
      expect(duplicate.body).toEqual({
        success: false,
        message: 'phone exists in your customer before',
      });
    });

    it('lists, searches and filters the customers', async () => {
      const list = await request(w.server())
        .get(api('business/CustomerList/FiltersAndSearch?type=individual'))
        .set(lessor())
        .expect(200);
      expect(list.body.data.total).toBe(1);
      const none = await request(w.server())
        .get(api('business/CustomerList/FiltersAndSearch?type=company'))
        .set(lessor())
        .expect(200);
      expect(none.body.data.total).toBe(0);
      const own = await request(w.server())
        .get(api('business/CustomerList/search?type=1&phone=0555111222'))
        .set(lessor())
        .expect(200);
      expect(own.body.data).toHaveLength(1);
      // `q`: part of the name or phone of the lessor's own customers.
      const found = async (q: string, headers = lessor()) =>
        (
          await request(w.server())
            .get(
              api(
                `business/CustomerList/search?type=1&q=${encodeURIComponent(q)}`,
              ),
            )
            .set(headers)
            .expect(200)
        ).body.data as Json[];
      expect((await found('111 22')).length).toBe(0);
      expect((await found('5111')).map((row) => row.user_ordinary_id)).toEqual([
        ordinaryId,
      ]);
      expect((await found(' aL ')).length).toBe(1);
      expect((await found('nobody')).length).toBe(0);
      expect((await found('5111', otherHeaders())).length).toBe(0);
      const global = await request(w.server())
        .get(api('business/CustomerList/search?phone=0555111222'))
        .set(lessor())
        .expect(200);
      expect(global.body.data.map((row: Json) => row.id)).toEqual([ordinaryId]);
      expect(global.body.data[0]).not.toHaveProperty('password');
      // The list's own search (`FiltersAndSearch?q=`): name, phone, identity or number.
      const listed = async (q: string, headers = lessor()) =>
        (
          await request(w.server())
            .get(
              api(
                `business/CustomerList/FiltersAndSearch?q=${encodeURIComponent(q)}`,
              ),
            )
            .set(headers)
            .expect(200)
        ).body.data as { total: number; data: Json[] };
      const record = await w.prisma.businessTenant.findFirstOrThrow({
        where: { userOrdinaryId: ordinaryId, userId: w.world.ownerId },
      });
      for (const q of ['ali', '5111', '2000000001', `#${record.uniqueId}`]) {
        const page = await listed(q);
        expect(page.data.map((row) => row.user_ordinary_id)).toContain(
          ordinaryId,
        );
        expect(page.data[0]).toMatchObject({
          identity_residence: '2000000001',
          identity_type: 'identity',
          nationality: 'SA',
        });
      }
      expect((await listed('nobody')).total).toBe(0);
      expect((await listed('5111', otherHeaders())).total).toBe(0);
      const all = await request(w.server())
        .get(api('business/CustomerList/all'))
        .set(lessor())
        .expect(200);
      expect(all.body.data.map((row: Json) => row.id)).toEqual([ordinaryId]);
      const others = await request(w.server())
        .get(api('business/CustomerList/all'))
        .set(otherHeaders())
        .expect(200);
      expect(others.body.data).toEqual([]);
    });

    it('shows the customer’s reservations, updates and deletes only own customers', async () => {
      const shown = await request(w.server())
        .get(api(`business/CustomerList/show/${ordinaryId}`))
        .set(lessor())
        .expect(200);
      expect(shown.body.data).toMatchObject({
        num_reservations: 0,
        reservations: [],
        The_total_amount: '0.00',
      });
      const hidden = await request(w.server())
        .get(api(`business/CustomerList/show/${ordinaryId}`))
        .set(otherHeaders())
        .expect(200);
      expect(hidden.body.data).toBeNull();

      // The lessor's own record and the booking number of each reservation.
      const booking = await w.prisma.reservation.create({
        data: {
          userId: w.world.ownerId,
          userOrdinaryId: ordinaryId,
          propertyId: w.world.propertyId,
          totalPrice: 250,
        },
      });
      try {
        const withBooking = await request(w.server())
          .get(api(`business/CustomerList/show/${ordinaryId}`))
          .set(lessor())
          .expect(200);
        expect(withBooking.body.data).toMatchObject({
          num_reservations: 1,
          The_total_amount: '250.00',
          business_customer: {
            user_ordinary_id: ordinaryId,
            username: 'Ali',
            identity_residence: '2000000001',
            nationality: 'SA',
          },
          reservations: [{ id: booking.id, unique_id: booking.uniqueId }],
        });
        expect(booking.uniqueId).toMatch(/^BN\d{6,}$/);
        expect(withBooking.body.data.business_customer).not.toHaveProperty(
          'user_ordinary',
        );
      } finally {
        await w.prisma.reservation.delete({ where: { id: booking.id } });
      }

      const foreign = await request(w.server())
        .put(api(`business/CustomerList/updateCustomerInfo/${ordinaryId}`))
        .set(otherHeaders())
        .send({ username: 'Hacked' })
        .expect(400);
      expect(foreign.body.message).toBe(
        'you cannot make this action about customer not in your customers',
      );
      const updated = await request(w.server())
        .put(api(`business/CustomerList/updateCustomerInfo/${ordinaryId}`))
        .set(lessor())
        .send({ username: 'Ali Updated', city: 'Dammam' })
        .expect(200);
      expect(updated.body).toMatchObject({
        message: 'Update data successfully',
        data: 1,
      });
      expect(
        (
          await w.prisma.businessTenant.findFirstOrThrow({
            where: { userOrdinaryId: ordinaryId },
          })
        ).username,
      ).toBe('Ali Updated');
      await request(w.server())
        .delete(api(`business/CustomerList/${ordinaryId}`))
        .set(otherHeaders())
        .expect(400);
      const removed = await request(w.server())
        .delete(api(`business/CustomerList/${ordinaryId}`))
        .set(lessor())
        .expect(200);
      expect(removed.body.data).toBe(1);
      const gone = await request(w.server())
        .delete(api(`business/CustomerList/${ordinaryId}`))
        .set(lessor())
        .expect(400);
      expect(gone.body.message).toBe(
        'The selected user ordinary id is invalid.',
      );
    });
  });
});
