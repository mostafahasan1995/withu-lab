// Sends a signed payment webhook to the local app, like the fake gateway's provider would.
// Usage: npm run webhook -- <provider_payment_id> [paid|failed|cancelled] [amount]
// The id is in the checkout_url of the payment (https://pay.fake.local/checkout/<id>?ref=...).
import { createHmac } from 'node:crypto';

const [providerPaymentId, status = 'paid', amount] = process.argv.slice(2);
if (!providerPaymentId) {
  console.error(
    'Usage: npm run webhook -- <provider_payment_id> [status] [amount]',
  );
  process.exit(1);
}
const secret = process.env.PAYMENT_WEBHOOK_SECRET;
if (!secret) {
  console.error(
    'PAYMENT_WEBHOOK_SECRET is not set (run through npm run webhook).',
  );
  process.exit(1);
}

const body = JSON.stringify({
  provider_payment_id: providerPaymentId,
  status,
  ...(amount ? { amount } : {}),
});
const url = `${process.env.APP_URL ?? 'http://localhost:3000'}/api/v1/payments/webhook`;
const response = await fetch(url, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-fake-signature': createHmac('sha256', secret).update(body).digest('hex'),
  },
  body,
});
console.log(response.status, await response.text());
