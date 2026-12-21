import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../../config/env.validation';
import {
  FAKE_SIGNATURE_HEADER,
  FakePaymentGateway,
  signFakeWebhook,
} from './fake-payment-gateway';
import {
  InvalidWebhookSignatureError,
  MalformedWebhookError,
} from './payment-gateway';

const SECRET = 'unit-test-secret-123';
const config = {
  get: () => SECRET,
} as unknown as ConfigService<EnvironmentVariables, true>;

describe('FakePaymentGateway', () => {
  const gateway = new FakePaymentGateway(config);
  const event = {
    provider_payment_id: 'fake_1',
    status: 'paid',
    amount: '10.00',
  };
  const signed = (body: object) => {
    const text = JSON.stringify(body);
    return {
      rawBody: Buffer.from(text),
      body,
      headers: { [FAKE_SIGNATURE_HEADER]: signFakeWebhook(SECRET, text) },
    };
  };

  it('opens a checkout with its own provider payment id', async () => {
    const request = {
      reference: 'p1',
      amount: '10.00',
      currency: 'SAR',
      description: 'Reservation BN1',
    };
    const [a, b] = await Promise.all([
      gateway.createCheckout(request),
      gateway.createCheckout(request),
    ]);
    expect(a.providerPaymentId).not.toBe(b.providerPaymentId);
    expect(a.checkoutUrl).toContain(a.providerPaymentId);
  });

  it('carries the return URL in its checkout URL, so a test can send the payer back', async () => {
    const back = 'http://localhost:3000/ar/booking/payment?payment_id=p1';
    const plain = await gateway.createCheckout({
      reference: 'p1',
      amount: '10.00',
      currency: 'SAR',
      description: 'Reservation BN1',
    });
    const withReturn = await gateway.createCheckout({
      reference: 'p1',
      amount: '10.00',
      currency: 'SAR',
      description: 'Reservation BN1',
      returnUrl: back,
    });
    expect(
      new URL(plain.checkoutUrl).searchParams.get('return_url'),
    ).toBeNull();
    const url = new URL(withReturn.checkoutUrl);
    expect(url.origin).toBe('https://pay.fake.local');
    expect(url.searchParams.get('ref')).toBe('p1');
    expect(url.searchParams.get('return_url')).toBe(back);
  });

  it('reads a correctly signed event, from the raw body or the parsed one', () => {
    const request = signed(event);
    expect(gateway.parseWebhook(request)).toMatchObject({
      providerPaymentId: 'fake_1',
      outcome: 'paid',
      amount: '10.00',
    });
    expect(
      gateway.parseWebhook({ ...request, rawBody: undefined })
        .providerPaymentId,
    ).toBe('fake_1');
  });

  it('rejects a missing, wrong or forged signature', () => {
    const request = signed(event);
    expect(() => gateway.parseWebhook({ ...request, headers: {} })).toThrow(
      InvalidWebhookSignatureError,
    );
    expect(() =>
      gateway.parseWebhook({
        ...request,
        headers: { [FAKE_SIGNATURE_HEADER]: 'abc' },
      }),
    ).toThrow(InvalidWebhookSignatureError);
    expect(() =>
      gateway.parseWebhook({
        ...request,
        rawBody: Buffer.from(JSON.stringify({ ...event, status: 'failed' })),
      }),
    ).toThrow(InvalidWebhookSignatureError);
  });

  it('rejects a signed body that is not a payment event', () => {
    expect(() => gateway.parseWebhook(signed({ status: 'paid' }))).toThrow(
      MalformedWebhookError,
    );
    expect(() =>
      gateway.parseWebhook(
        signed({ provider_payment_id: 'x', status: 'weird' }),
      ),
    ).toThrow(MalformedWebhookError);
  });
});
