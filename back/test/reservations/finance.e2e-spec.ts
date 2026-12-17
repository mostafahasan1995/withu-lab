import request from 'supertest';
import { PNG, createActor, TestActor } from '../catalog/catalog-test-app';
import {
  createReservationsWorld,
  dayFromNow,
  ReservationsWorld,
} from './reservations-fixture';

type Json = Record<string, ReturnType<typeof JSON.parse>>;

describe('Payment methods, payout methods, payments due and statements (e2e)', () => {
  let w: ReservationsWorld;
  let other: TestActor;
  let bankId: string;
  const lessor = () => w.world.OWNER;
  const otherHeaders = () => ({ ...other.headers, lang: 'en' });
  const api = (path: string) => `/api/v1/${path}`;

  beforeAll(async () => {
    w = await createReservationsWorld();
    other = await createActor(w.ctx.app, 'business');
    bankId = (await w.prisma.bank.create({ data: { name: 'E2E Bank' } })).id;
  }, 60_000);

  afterAll(async () => {
    await w.prisma.wayReceiveAmount.deleteMany({ where: { bankId } });
    await w.prisma.bank.delete({ where: { id: bankId } });
    await other.remove();
    await w.remove();
  }, 60_000);

  it('lists the payment methods 8 per page for lessors and the admin', async () => {
    const business = await request(w.server())
      .get(api('business/paymentMethod?per_page=1'))
      .set(lessor())
      .expect(200);
    expect(business.body.data.per_page).toBe(8);
    expect(business.body.data.data.map((row: Json) => row.name)).toEqual(
      expect.arrayContaining(['Cash']),
    );
    await request(w.server())
      .get(api('admin/paymentMethod'))
      .set(w.admin.headers)
      .expect(200);
    await request(w.server())
      .get(api('admin/paymentMethod'))
      .set(lessor())
      .expect(401);
  });

  it('needs linked bank and network accounts before it serves the booking payment methods', async () => {
    const blocked = await request(w.server())
      .get(api('business/reservation/payment-methods'))
      .set(lessor())
      .expect(400);
    expect(blocked.body.message).toContain(
      'at least one bank linked to the bank transfer payment method',
    );
    expect(blocked.body.message).toContain('network payment method');
    const accounts = await w.prisma.accountTree.findMany({
      where: { userId: w.world.ownerId },
      take: 2,
    });
    await w.prisma.bankAccount.create({
      data: {
        userId: w.world.ownerId,
        accountName: 'Main account',
        accountTreeBank: accounts[0].id,
        accountTreeNetwork: accounts[1].id,
      },
    });
    const res = await request(w.server())
      .get(api('business/reservation/payment-methods'))
      .set(lessor())
      .expect(200);
    expect(res.body.message).toBe('Payment methods retrieved successfully.');
    expect(
      res.body.data.paymentMethods.map((row: Json) => row.name).sort(),
    ).toEqual(['Bank', 'Cash', 'DeferredPayment', 'Network']);
    expect(res.body.data.banks).toEqual([
      { id: expect.any(String), account_name: 'Main account', bank_name: null },
    ]);
  });

  describe('payout method', () => {
    const body = () => ({
      payment_method_id: w.methods.Bank,
      bank_id: bankId,
      account_holder_name: 'Owner',
      num_account: 'SA0380000000608010167519',
    });

    it('validates the payment method rules', async () => {
      const noBank = await request(w.server())
        .post(api('business/wayToReceive'))
        .set(lessor())
        .send({ payment_method_id: w.methods.Bank })
        .expect(400);
      expect(noBank.body.message).toBe('The bank id field is required.');
      const stc = await w.prisma.paymentMethod.upsert({
        where: { name: 'Stc' },
        create: { name: 'Stc' },
        update: {},
      });
      const noPhone = await request(w.server())
        .post(api('business/wayToReceive'))
        .set(lessor())
        .send({ payment_method_id: stc.id, phone: '0111' })
        .expect(400);
      expect(noPhone.body.message).toBe('The phone field is required.');
      const unknown = await request(w.server())
        .post(api('business/wayToReceive'))
        .set(lessor())
        .send({ payment_method_id: '11111111-1111-4111-8111-111111111111' })
        .expect(400);
      expect(unknown.body.message).toBe(
        'The selected payment method id is invalid.',
      );
    });

    it('keeps one method per lessor and replaces it on update', async () => {
      const created = await request(w.server())
        .post(api('business/wayToReceive'))
        .set(lessor())
        .send(body())
        .expect(201);
      expect(created.body.data).toMatchObject({
        user_id: w.world.ownerId,
        bank_id: bankId,
      });
      const second = await request(w.server())
        .post(api('business/wayToReceive'))
        .set(lessor())
        .send(body())
        .expect(400);
      expect(second.body.message).toBe('you cant add new payment way');
      const shown = await request(w.server())
        .get(api('business/wayToReceive/show'))
        .set(lessor())
        .expect(200);
      expect(shown.body.data).toMatchObject({
        bank: { name: 'E2E Bank' },
        payment_method: { name: 'Bank' },
      });
      const replaced = await request(w.server())
        .put(api(`business/wayToReceive/${created.body.data.id}`))
        .set(lessor())
        .send({ payment_method_id: w.methods.Cash })
        .expect(201);
      expect(replaced.body.message).toBe('Update data successfully');
      expect(
        await w.prisma.wayReceiveAmount.count({
          where: { userId: w.world.ownerId },
        }),
      ).toBe(1);
      await request(w.server())
        .delete(api(`business/wayToReceive/${replaced.body.data.id}`))
        .set(otherHeaders())
        .expect(404);
      await request(w.server())
        .delete(api(`business/wayToReceive/${replaced.body.data.id}`))
        .set(lessor())
        .expect(200);
      const empty = await request(w.server())
        .get(api('business/wayToReceive/show'))
        .set(lessor())
        .expect(200);
      expect(empty.body.data).toBeNull();
    });
  });

  describe('statements and payouts', () => {
    it('writes a statement per paid WithU booking and shows the tenant side to the admin only', async () => {
      const tenant = await w.newTenant();
      const reservationId = await w.bookAndPay(tenant, {
        from: dayFromNow(20),
        to: dayFromNow(21),
      });
      const mine = await request(w.server())
        .get(api('business/accountStatements/myAccountStatements'))
        .set(lessor())
        .expect(200);
      expect(mine.body.data.data).toHaveLength(1);
      expect(mine.body.data.data[0]).toMatchObject({
        reservation_id: reservationId,
        final_price: null,
        received_amount: null,
        data: expect.stringContaining('تم حجز وحدة'),
        tenant_commission: 2,
      });
      expect(Number(mine.body.data.sums.net_price)).toBeGreaterThan(0);
      expect(mine.body.data.sums.final_price).toBe('0.00');
      const filtered = await request(w.server())
        .get(
          api(
            `business/accountStatements/myAccountStatements?phone=${tenant.id}`,
          ),
        )
        .set(lessor())
        .expect(200);
      expect(filtered.body.data.data).toEqual([]);
      const none = await request(w.server())
        .get(api('business/accountStatements/myAccountStatements'))
        .set(otherHeaders())
        .expect(200);
      expect(none.body.data.data).toEqual([]);
      const admin = await request(w.server())
        .get(api('admin/accountStatements/all'))
        .set(w.admin.headers)
        .expect(200);
      const row = admin.body.data.data.find(
        (item: Json) => item.reservation_id === reservationId,
      );
      expect(Number(row.final_price)).toBeGreaterThan(0);
      expect(Number(row.received_amount)).toBeGreaterThan(0);
    });

    it('pays the lessor out of what WithU owes, never more, even in parallel', async () => {
      const owed = await w.prisma.paymentsToDelivered.findFirstOrThrow({
        where: { userId: w.world.ownerId },
      });
      const remaining = Number(owed.remainingAmount);
      const payout = (amount: number) =>
        request(w.server())
          .post(api('admin/addNewPaymentsDueToLessor'))
          .set(w.admin.headers)
          .field('user_id', w.world.ownerId)
          .field('payment_method_id', w.methods.Cash)
          .field('amount_paid', String(amount))
          .field('remaining_balance', String(Math.max(remaining - amount, 0)))
          .field('reference_num', 'REF-1')
          .field('date', dayFromNow(0))
          .attach('image', PNG, {
            filename: 'proof.png',
            contentType: 'image/png',
          });

      const first = await payout(10).expect(201);
      expect(first.body.data).toMatchObject({
        invoice_status: 'Partially Paid',
        amount_paid: '10.00',
        user_id: w.world.ownerId,
      });
      expect(first.body.data.image).toContain('proof');

      const half = Math.floor((remaining - 10) * 0.6 * 100) / 100;
      const answers = await Promise.all([payout(half), payout(half)]);
      expect(answers.map((res) => res.status).sort((x, y) => x - y)).toEqual([
        201, 400,
      ]);
      expect(answers.find((res) => res.status === 400)?.body.message).toBe(
        'you cannot add new payment',
      );
      const after = await w.prisma.paymentsToDelivered.findFirstOrThrow({
        where: { userId: w.world.ownerId },
      });
      expect(Number(after.paidAmount)).toBeCloseTo(10 + half, 2);
      expect(Number(after.remainingAmount)).toBeCloseTo(
        remaining - 10 - half,
        2,
      );
    });

    it('lists the lessor’s payouts, filters by status and shows one', async () => {
      const all = await request(w.server())
        .get(api('business/payments'))
        .set(lessor())
        .expect(200);
      expect(all.body.data).toHaveLength(2);
      const full = await request(w.server())
        .get(api('business/payments?status=Paid in Full'))
        .set(lessor())
        .expect(200);
      expect(full.body.data).toEqual([]);
      const partly = await request(w.server())
        .get(api('business/payments?status=Partially Paid&per_page=1'))
        .set(lessor())
        .expect(200);
      expect(partly.body.data.total).toBe(2);
      const id = all.body.data[0].id as string;
      const one = await request(w.server())
        .get(api(`business/payments/${id}`))
        .set(lessor())
        .expect(200);
      expect(one.body.data).toMatchObject({
        id,
        payment_method: { name: 'Cash' },
      });
      const foreign = await request(w.server())
        .get(api(`business/payments/${id}`))
        .set(otherHeaders())
        .expect(200);
      expect(foreign.body.data).toBeNull();
      const overview = await request(w.server())
        .get(api('admin/financeSection/payments/index'))
        .set(w.admin.headers)
        .expect(200);
      expect(
        overview.body.data.some((row: Json) => row.user_id === w.world.ownerId),
      ).toBe(true);
    });

    it('rejects a payout for an unknown lessor', async () => {
      const res = await request(w.server())
        .post(api('admin/addNewPaymentsDueToLessor'))
        .set(w.admin.headers)
        .send({
          user_id: '11111111-1111-4111-8111-111111111111',
          amount_paid: 1,
          remaining_balance: 0,
          reference_num: 'x',
        })
        .expect(400);
      expect(res.body.message).toBe('The selected user id is invalid.');
    });
  });
});
