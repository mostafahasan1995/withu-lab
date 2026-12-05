import request from 'supertest';
import { JOURNAL_SOURCE } from '../../src/accounting/posting/source-types';
import { entryOf } from '../accounting/accounting-fixture';
import {
  createEInvoiceFixture,
  invoiceBody,
  type EInvoiceFixture,
} from './e-invoice-fixture';

const BASE = '/api/v1/business/ERP/electronicInvoices';
const BONDS = '/api/v1/business/ERP/Accounting/financialBond';

/** `YYYY-MM-DD`, `days` from now (UTC; a margin of days keeps it on the right side of today). */
const dayFromNow = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

/**
 * The owner's coupons on an invoice and the receipt vouchers of its payments. A file of its own:
 * the API allows 60 calls a minute per account.
 */
describe('E-invoice coupons and payment vouchers', () => {
  let f: EInvoiceFixture;
  const post = (body: object, headers = f.business.headers) =>
    request(f.server()).post(BASE).set(headers).send(body);
  const get = (path: string, headers = f.business.headers) =>
    request(f.server()).get(`${BASE}${path}`).set(headers);

  beforeAll(async () => {
    f = await createEInvoiceFixture();
  });
  afterAll(() => f.dispose());

  describe('owner coupon', () => {
    const coupon = (extra: object = {}) =>
      f.prisma.coupon.create({
        data: {
          userId: f.business.id,
          name: 'Summer',
          code: `SUM${Math.floor(Math.random() * 1e6)}`,
          numUsage: 2,
          remainingUsage: 0,
          status: 'active',
          typeCoupon: 'percent',
          valueCoupon: 10,
          from: new Date(dayFromNow(-5)),
          to: new Date(dayFromNow(5)),
          ...extra,
        },
      });

    it('checks a code: own, active, in its period, with uses left', async () => {
      const good = await coupon();
      const res = await get(`/coupon/${good.code}`).expect(200);
      expect(res.body.data).toEqual({
        id: good.id,
        code: good.code,
        type_coupon: 'percent',
        value_coupon: '10.00',
      });
      const invalid = 'The selected coupon code is invalid.';
      for (const bad of [
        await coupon({ status: 'inactive' }),
        await coupon({ to: new Date(dayFromNow(-2)) }),
        await coupon({ from: new Date(dayFromNow(2)) }),
        await coupon({ remainingUsage: 2 }),
      ]) {
        const refused = await get(`/coupon/${bad.code}`).expect(400);
        expect(refused.body.message).toBe(invalid);
      }
      const foreign = await get(`/coupon/${good.code}`, f.other.headers).expect(
        400,
      );
      expect(foreign.body.message).toBe(invalid);
      await get('/coupon/NOPE').expect(400);
    });

    it('applies the coupon before VAT, takes a use, and refuses it once used up', async () => {
      const used = await coupon({ numUsage: 1 });
      const res = await post(
        invoiceBody(f, {
          coupon_code: used.code,
          payment_method: undefined,
        }),
      ).expect(201);
      expect(res.body.data).toMatchObject({
        coupon_code: used.code,
        total_taxable: '180.00',
        total_VAT: '27.00',
        total_including_VAT: '207.00',
        total_discount: '20.00',
        remaining_balance: '207.00',
      });
      const after = await f.prisma.coupon.findUniqueOrThrow({
        where: { id: used.id },
      });
      expect(after.remainingUsage).toBe(1);
      expect(after.status).toBe('inactive');
      const again = await post(
        invoiceBody(f, { coupon_code: used.code, payment_method: undefined }),
      ).expect(400);
      expect(again.body.message).toBe('The selected coupon code is invalid.');
      const foreign = await coupon();
      await post(
        invoiceBody(f, { coupon_code: foreign.code }),
        f.other.headers,
      ).expect(400);
    });

    it('takes a fixed coupon equally off the lines, then the percent discount', async () => {
      const fixed = await coupon({ typeCoupon: 'fixed', valueCoupon: 40 });
      const res = await post(
        invoiceBody(f, {
          coupon_code: fixed.code,
          discount: 10,
          discount_type: 'percent',
          payment_method: undefined,
        }),
      ).expect(201);
      // 200 - 40 = 160, then 10% -> 144, VAT 21.60
      expect(res.body.data).toMatchObject({
        total_taxable: '144.00',
        total_VAT: '21.60',
        total_including_VAT: '165.60',
        total_discount: '56.00',
      });
    });
  });

  describe('payment receipt vouchers', () => {
    let invoiceId: string;
    const pay = (id: string, body: object, headers = f.business.headers) =>
      request(f.server()).put(`${BASE}/pay/${id}`).set(headers).send(body);

    beforeAll(async () => {
      const created = await post(
        invoiceBody(f, {
          payment_method: [{ id: f.methods.Cash, amount: 30 }],
        }),
      ).expect(201);
      invoiceId = created.body.data.id;
      const account = (await get(`/payment-details/${invoiceId}`)).body.data
        .accounts[0].id as string;
      for (const amount of [50, 150]) {
        await pay(invoiceId, {
          account_tree_id: account,
          date: '2026-03-01',
          amount,
        }).expect(200);
      }
    });

    it('never offers or takes the customers receivable (debtors) as the receiving account', async () => {
      const debtors = await f.prisma.accountTree.findFirstOrThrow({
        where: { userId: f.business.id, accountKey: 'debtors' },
      });
      const details = await get(`/payment-details/${invoiceId}`).expect(200);
      expect(
        details.body.data.accounts.map((a: { id: string }) => a.id),
      ).not.toContain(debtors.id);
      const refused = await pay(invoiceId, {
        account_tree_id: debtors.id,
        date: '2026-03-01',
        amount: 1,
      }).expect(400);
      expect(refused.body.message).toBe(
        'The selected account tree id is invalid.',
      );
    });

    it('deleting the receipt voucher gives the amount back and cancels its entry', async () => {
      const voucher = await f.prisma.financialBond.findFirstOrThrow({
        where: { electronicInvoiceId: invoiceId, amount: 150 },
      });
      await request(f.server())
        .delete(`${BONDS}/${voucher.id}`)
        .set(f.business.headers)
        .expect(200);
      const row = await f.prisma.electronicInvoice.findUniqueOrThrow({
        where: { id: invoiceId },
      });
      expect(row.status).toBe('partiallyPaid');
      expect(row.partialPayment.toFixed(2)).toBe('80.00');
      expect(row.remainingBalance.toFixed(2)).toBe('150.00');
      expect(
        await entryOf(f.prisma, JOURNAL_SOURCE.FINANCIAL_BOND, voucher.id),
      ).toEqual([]);
      // Raising another voucher of the invoice above its balance is refused.
      const other = await f.prisma.financialBond.findFirstOrThrow({
        where: { electronicInvoiceId: invoiceId, deletedAt: null },
      });
      const over = await request(f.server())
        .put(`${BONDS}/${other.id}`)
        .set(f.business.headers)
        .send({ amount: 500 })
        .expect(400);
      expect(over.body.message).toBe(
        'The amount cannot exceed the remaining balance of the invoice.',
      );
    });
  });
});
