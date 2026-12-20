import Decimal from 'decimal.js';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import {
  originsOf,
  ReservationCheckout,
  RETURN_URL_NOT_ALLOWED,
  returnUrlWithIds,
} from './reservation-checkout.service';

const RESERVATION = '0b6c1c9e-0000-4000-8000-0000000000a1';
const PAYMENT = '0b6c1c9e-0000-4000-8000-0000000000b2';
const TENANT = '0b6c1c9e-0000-4000-8000-0000000000c3';

const row = (over: Record<string, unknown> = {}) => ({
  id: PAYMENT,
  reservationId: RESERVATION,
  provider: 'fake',
  providerPaymentId: 'fake_1',
  status: 'pending',
  amount: new Decimal('150.5'),
  currency: 'SAR',
  checkoutUrl: 'https://pay.fake.local/checkout/fake_1',
  failureReason: null,
  paidAt: null,
  createdAt: new Date('2030-03-01T09:00:00Z'),
  ...over,
});

/** The service over mocked Prisma, gateway and config (`PAYMENT_RETURN_ORIGINS`). */
function serviceWith(origins?: string) {
  const prisma = {
    reservationPayment: {
      create: jest.fn().mockResolvedValue(row()),
      update: jest
        .fn()
        .mockImplementation(({ data }: { data: Record<string, unknown> }) =>
          Promise.resolve(row(data)),
        ),
      findFirst: jest.fn().mockResolvedValue(row()),
    },
  };
  const gateway = {
    name: 'fake',
    createCheckout: jest.fn().mockResolvedValue({
      providerPaymentId: 'fake_1',
      checkoutUrl: 'https://pay.fake.local/checkout/fake_1',
    }),
    parseWebhook: jest.fn(),
  };
  const config = { get: () => origins };
  const checkout = new ReservationCheckout(
    prisma as never,
    gateway,
    config as never,
  );
  return { checkout, prisma, gateway };
}

const refusal = (run: () => void) => {
  try {
    run();
  } catch (error) {
    return error instanceof ValidationFailedException
      ? error.issues.map((issue) => `${issue.path}: ${issue.fallback}`)
      : String(error);
  }
  return 'passed';
};

describe('returnUrlWithIds', () => {
  it('adds the reservation and payment ids to the query, keeping the rest', () => {
    const url = returnUrlWithIds(
      'https://withu.sa/ar/booking/payment?choice=deposit#top',
      RESERVATION,
      PAYMENT,
    );
    const parsed = new URL(url);
    expect(parsed.pathname).toBe('/ar/booking/payment');
    expect(parsed.searchParams.get('choice')).toBe('deposit');
    expect(parsed.searchParams.get('reservation_id')).toBe(RESERVATION);
    expect(parsed.searchParams.get('payment_id')).toBe(PAYMENT);
    expect(parsed.hash).toBe('#top');
  });

  it('replaces ids a client put there itself', () => {
    const url = returnUrlWithIds(
      'http://localhost:3000/en/booking/payment?payment_id=x&reservation_id=y',
      RESERVATION,
      PAYMENT,
    );
    expect(new URL(url).searchParams.getAll('payment_id')).toEqual([PAYMENT]);
    expect(new URL(url).searchParams.getAll('reservation_id')).toEqual([
      RESERVATION,
    ]);
  });
});

describe('originsOf', () => {
  it('reads a comma-separated list of origins and skips what is not a URL', () => {
    expect(
      originsOf(' https://withu.sa/ , http://localhost:3000,nope,'),
    ).toEqual(['https://withu.sa', 'http://localhost:3000']);
    expect(originsOf(undefined)).toEqual([]);
  });
});

describe('ReservationCheckout', () => {
  it('accepts any return URL while no origin is configured, and none at all', () => {
    const { checkout } = serviceWith(undefined);
    expect(refusal(() => checkout.checkReturnUrl('https://any.site/x'))).toBe(
      'passed',
    );
    expect(refusal(() => checkout.checkReturnUrl(undefined))).toBe('passed');
  });

  it('refuses a return URL on another origin than the configured ones', () => {
    const { checkout } = serviceWith('https://withu.sa,https://www.withu.sa');
    expect(
      refusal(() => checkout.checkReturnUrl('https://www.withu.sa/ar/x?y=1')),
    ).toBe('passed');
    expect(
      refusal(() => checkout.checkReturnUrl('https://withu.sa.evil.io/ar/x')),
    ).toEqual([`return_url: ${RETURN_URL_NOT_ALLOWED}`]);
    expect(
      refusal(() => checkout.checkReturnUrl('http://withu.sa/ar/x')),
    ).toEqual([`return_url: ${RETURN_URL_NOT_ALLOWED}`]);
  });

  it('gives the provider the return URL with the reservation and payment ids', async () => {
    const { checkout, gateway } = serviceWith(undefined);
    const payment = await checkout.start(
      RESERVATION,
      'BN000124',
      new Decimal('150.5'),
      'https://withu.sa/ar/booking/payment?choice=full',
    );
    const request = (
      gateway.createCheckout.mock.calls[0] as [
        { returnUrl?: string; amount: string; description: string },
      ]
    )[0];
    expect(request.amount).toBe('150.50');
    expect(request.description).toBe('Reservation BN000124');
    const back = new URL(request.returnUrl ?? '');
    expect(back.searchParams.get('choice')).toBe('full');
    expect(back.searchParams.get('reservation_id')).toBe(RESERVATION);
    expect(back.searchParams.get('payment_id')).toBe(PAYMENT);
    expect(payment).toMatchObject({ id: PAYMENT, status: 'pending' });
  });

  it('opens a checkout without a return URL for clients that give none', async () => {
    const { checkout, gateway } = serviceWith(undefined);
    await checkout.start(RESERVATION, null, new Decimal(10));
    const request = (gateway.createCheckout.mock.calls[0] as [object])[0];
    expect(request).not.toHaveProperty('returnUrl');
  });

  it("reads a payment of the tenant's own reservations only", async () => {
    const { checkout, prisma } = serviceWith(undefined);
    await expect(checkout.paymentOf(TENANT, PAYMENT)).resolves.toEqual({
      id: PAYMENT,
      reservation_id: RESERVATION,
      status: 'pending',
      amount: '150.50',
      currency: 'SAR',
      failure_reason: null,
      paid_at: null,
      created_at: '2030-03-01 12:00:00',
    });
    expect(prisma.reservationPayment.findFirst).toHaveBeenCalledWith({
      where: {
        id: PAYMENT,
        reservation: { is: { userOrdinaryId: TENANT, deletedAt: null } },
      },
    });
    prisma.reservationPayment.findFirst.mockResolvedValueOnce(null);
    await expect(checkout.paymentOf(TENANT, PAYMENT)).resolves.toBeNull();
    await expect(checkout.paymentOf(TENANT, 'not-a-uuid')).resolves.toBeNull();
    expect(prisma.reservationPayment.findFirst).toHaveBeenCalledTimes(2);
  });
});
