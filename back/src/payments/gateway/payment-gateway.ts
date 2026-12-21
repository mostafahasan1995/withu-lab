/** Injection token of the payment provider adapter. */
export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

export interface CheckoutRequest {
  /** Our payment id; the provider echoes it so a payment can be traced. */
  reference: string;
  /** Decimal text with 2 fraction digits, e.g. `150.00`. */
  amount: string;
  currency: string;
  description: string;
  /**
   * Where the provider sends the payer back after the payment (the web result page), already
   * carrying `reservation_id` and `payment_id` in its query. Absent for clients that gave none.
   */
  returnUrl?: string;
}

export interface Checkout {
  providerPaymentId: string;
  checkoutUrl: string;
}

export type PaymentOutcome = 'paid' | 'failed' | 'cancelled';

/** A provider notification after its signature was verified. */
export interface PaymentEvent {
  providerPaymentId: string;
  outcome: PaymentOutcome;
  /** Decimal text, when the provider reports the charged amount. */
  amount?: string;
  failureReason?: string;
  payload: Record<string, unknown>;
}

export interface WebhookRequest {
  /** Exact bytes of the body (needed for HMAC schemes); absent when the app keeps no raw body. */
  rawBody?: Buffer;
  body: unknown;
  headers: Record<string, string | string[] | undefined>;
}

/** The webhook was not signed by the provider. */
export class InvalidWebhookSignatureError extends Error {}

/** The webhook body is not an event this adapter understands. */
export class MalformedWebhookError extends Error {}

/**
 * Thin port to a payment provider. An adapter only creates checkouts and turns a webhook into
 * a `PaymentEvent`; every booking rule lives in the application, so swapping the provider means
 * writing one class and binding it to `PAYMENT_GATEWAY`.
 */
export interface PaymentGateway {
  /** Stored with each payment, with the provider payment id, to find it again in webhooks. */
  readonly name: string;
  createCheckout(request: CheckoutRequest): Promise<Checkout>;
  /**
   * Verifies the signature and reads the event.
   * Throws `InvalidWebhookSignatureError` or `MalformedWebhookError`.
   */
  parseWebhook(request: WebhookRequest): PaymentEvent;
}
