import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { EnvironmentVariables } from '../../config/env.validation';
import {
  Checkout,
  CheckoutRequest,
  InvalidWebhookSignatureError,
  MalformedWebhookError,
  PaymentEvent,
  PaymentGateway,
  PaymentOutcome,
  WebhookRequest,
} from './payment-gateway';

export const FAKE_SIGNATURE_HEADER = 'x-fake-signature';
const OUTCOMES: PaymentOutcome[] = ['paid', 'failed', 'cancelled'];

/** HMAC-SHA256 hex of a webhook body; the fake gateway and tests sign with it. */
export const signFakeWebhook = (secret: string, body: string | Buffer) =>
  createHmac('sha256', secret).update(body).digest('hex');

/**
 * Development and test provider: checkouts point to a local URL (with the return URL in
 * `return_url`, so a test can play the provider and send the payer back) and webhooks are
 * `{ provider_payment_id, status, amount?, reason? }` signed with `PAYMENT_WEBHOOK_SECRET`.
 */
@Injectable()
export class FakePaymentGateway implements PaymentGateway {
  readonly name = 'fake';

  constructor(
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  createCheckout(request: CheckoutRequest): Promise<Checkout> {
    const providerPaymentId = `fake_${randomUUID()}`;
    const query = new URLSearchParams({ ref: request.reference });
    if (request.returnUrl) query.set('return_url', request.returnUrl);
    return Promise.resolve({
      providerPaymentId,
      checkoutUrl: `https://pay.fake.local/checkout/${providerPaymentId}?${query.toString()}`,
    });
  }

  parseWebhook({ rawBody, body, headers }: WebhookRequest): PaymentEvent {
    const secret = this.config.get('PAYMENT_WEBHOOK_SECRET', { infer: true });
    const signed = rawBody ?? JSON.stringify(body);
    const given = headers[FAKE_SIGNATURE_HEADER];
    const expected = signFakeWebhook(secret, signed);
    if (typeof given !== 'string' || !sameText(given, expected)) {
      throw new InvalidWebhookSignatureError();
    }
    const data = body as Record<string, unknown> | null;
    const id = data?.provider_payment_id;
    const status = data?.status as PaymentOutcome;
    if (typeof id !== 'string' || !OUTCOMES.includes(status)) {
      throw new MalformedWebhookError();
    }
    return {
      providerPaymentId: id,
      outcome: status,
      amount: typeof data?.amount === 'string' ? data.amount : undefined,
      failureReason: typeof data?.reason === 'string' ? data.reason : undefined,
      payload: data as Record<string, unknown>,
    };
  }
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
