// Fills a WithU TEST server with demo data for one business account, through the public API.
// Usage: npm run demo:seed   (see scripts/demo-data/README.md for the environment variables)
import { resolve } from 'node:path';
import { createClient, loginBusiness } from './client.mjs';
import { createContext } from './context.mjs';
import * as accounting from './steps/accounting.mjs';
import * as bookings from './steps/bookings.mjs';
import * as catalog from './steps/catalog.mjs';
import * as hr from './steps/hr.mjs';
import * as inventory from './steps/inventory.mjs';
import * as pricing from './steps/pricing.mjs';
import * as setup from './steps/setup.mjs';

const STEPS = [
  ['lookups', setup.lookups],
  ['banks', setup.bankAccounts],
  ['terms', setup.terms],
  ['contracts', setup.contracts],
  ['properties', catalog.properties],
  ['customers', bookings.customers],
  ['pricing', pricing.promotions],
  ['bookings', bookings.receptionBookings],
  ['requests', bookings.requests],
  ['reviews', bookings.reviews],
  ['inventory', inventory.catalog],
  ['purchases', inventory.purchases],
  ['stocking', inventory.stocking],
  ['hr', hr.all],
  ['journals', accounting.journals],
  ['custody', accounting.custody],
  ['einvoices', accounting.eInvoices],
];

/** Screens and parts this script leaves alone, with the reason (written to the manifest). */
const NOT_SEEDED = {
  payment_pending_bookings:
    'a booking waiting for its online payment opens a checkout at the payment gateway',
  accepted_or_refused_requests:
    "the booking requests are left waiting: accepting or refusing them is the testers' job",
  experience_reviews: 'the experience reviews page has no backend yet',
  account_settings:
    'security, site info, stamp and logo, and notifications edit the existing account itself',
  zatca:
    'ZATCA onboarding and submission call ZATCA; e-invoices are made only while the account is not onboarded',
  unit_photos: 'no real photos to upload; the units show the placeholder image',
};

function env() {
  const value = (name, fallback) => process.env[name]?.trim() || fallback;
  const settings = {
    baseUrl: value('WITHU_API_BASE'),
    businessPhone: value('WITHU_BUSINESS_PHONE'),
    otp: value('WITHU_OTP'),
    adminEmail: value('WITHU_ADMIN_EMAIL'),
    adminPassword: process.env.WITHU_ADMIN_PASSWORD,
    testUserPhone: value('DEMO_TEST_USER_PHONE'),
    manifestPath: resolve(value('DEMO_MANIFEST', 'demo-manifest.json')),
    perMinute: Number(value('DEMO_RATE', '50')),
    only: value('DEMO_ONLY', '')
      .split(',')
      .map((step) => step.trim())
      .filter(Boolean),
    target: value('DEMO_TARGET'),
  };
  const missing = ['baseUrl', 'businessPhone', 'otp'].filter(
    (key) => !settings[key],
  );
  if (missing.length) {
    throw new Error(
      'Set WITHU_API_BASE, WITHU_BUSINESS_PHONE and WITHU_OTP (see scripts/demo-data/README.md).',
    );
  }
  if (settings.target !== 'test') {
    throw new Error(
      'Refusing to run: set DEMO_TARGET=test to confirm the API is a test server (never production).',
    );
  }
  return settings;
}

async function main() {
  const settings = env();
  const log = (line) => console.log(line);
  const api = createClient({
    baseUrl: settings.baseUrl,
    perMinute: settings.perMinute,
    log,
  });
  const ctx = createContext({ api, env: settings, log });

  log(
    `Demo data for ${new URL(settings.baseUrl).host} (max ${settings.perMinute} requests/min)`,
  );
  ctx.business = await loginBusiness(api, settings.businessPhone, settings.otp);
  ctx.manifest.api = new URL(settings.baseUrl).origin;
  ctx.manifest.business_id = ctx.business.id;

  // Units, lookups and customers are read again when an earlier step was not selected.
  const needs = new Set(['lookups']);
  for (const [name, run] of STEPS) {
    if (
      settings.only.length &&
      !settings.only.includes(name) &&
      !needs.has(name)
    )
      continue;
    log(`\n== ${name}`);
    try {
      await run(ctx);
    } catch (error) {
      ctx.failed(name, 'step', error);
    }
    ctx.save();
  }

  if (!settings.only.length) {
    for (const [part, reason] of Object.entries(NOT_SEEDED))
      ctx.skipped(part, reason);
    ctx.save();
  }

  log('\n== summary (created / already there / failed)');
  for (const [screen, row] of ctx.summary) {
    log(
      `${screen.padEnd(18)} ${String(row.created).padStart(3)} / ${String(row.existing).padStart(3)} / ${row.failed}`,
    );
    for (const note of row.notes) log(`    ${note}`);
  }
  log(`\n${api.requests} requests. Manifest: ${settings.manifestPath}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
