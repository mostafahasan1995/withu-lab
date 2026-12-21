# Demo data for the business dashboard (test servers only)

`npm run demo:seed` fills one business account of a **test** server with realistic Arabic demo
data, through the public API only (no database access). Testers can then open every finished
business screen and find 5 to 10 rows in it.

It only adds rows. It never edits or deletes anything it did not make, and it can be run again:
each row is looked up first (by its name, number, code, phone or IBAN) and skipped when it is
already there. A rerun prints `0 created` for everything that exists.

## Never on production

- `DEMO_TARGET=test` must be set, or the script stops before any call.
- It logs in with the fixed OTP code, which the API refuses in production
  (`OTP_FIXED_CODE` is rejected when `NODE_ENV=production`).

## Environment

| Variable | Needed | What |
|---|---|---|
| `WITHU_API_BASE` | yes | API origin, e.g. `https://api.withu.sa` (the script adds `/api/v1`) |
| `WITHU_BUSINESS_PHONE` | yes | the business account's phone (`05…` or `9665…`) |
| `WITHU_OTP` | yes | the fixed OTP code of the test server |
| `DEMO_TARGET` | yes | must be `test` |
| `WITHU_ADMIN_EMAIL`, `WITHU_ADMIN_PASSWORD` | for a first run | admin login, used only to accept the units the script made and, when the server has none, to add cities and employee types |
| `DEMO_TEST_USER_PHONE` | no | phone of the tenant who sends the booking requests (default: the first free phone of `TEST_USER.phones` in `data.mjs`) |
| `DEMO_MANIFEST` | no | where to write the manifest (default `./demo-manifest.json`) |
| `DEMO_RATE` | no | requests per minute (default 50; the API allows 60 per account) |
| `DEMO_ONLY` | no | comma list of steps to run, e.g. `customers,bookings` |

Credentials and tokens are never printed and never written to the manifest.

```sh
WITHU_API_BASE=https://api.withu.sa WITHU_BUSINESS_PHONE=05xxxxxxxx WITHU_OTP=xxxx \
WITHU_ADMIN_EMAIL=... WITHU_ADMIN_PASSWORD=... DEMO_TARGET=test \
DEMO_MANIFEST=/tmp/withu-demo-manifest.json npm run demo:seed
```

## What it makes (steps, in order)

| Step | Screens | Rows |
|---|---|---|
| `lookups` | – | 4 cities and 3 employee types, only when the server has none (admin) |
| `banks` | الحسابات البنكية | 3 bank accounts (2 linked to the chart of accounts, so bookings can take transfers) |
| `terms` | شروط العقارات | the account's terms (insurance, cancellation policy) when it has none |
| `contracts` | العقود | 5 contracts (one inactive) |
| `properties` | العقارات والوحدات, الأسعار | 3 properties, 6 units (4 by request, 2 instant) through the add wizard; the admin accepts those 6 units only |
| `customers` | العملاء | 8 customers (individuals and companies); a phone that already belongs to another account is skipped |
| `pricing` | الكوبونات, العروض, الصفقات | 6 coupons, 6 offers, 3 last-minute deals |
| `bookings` | الحجوزات | 9 reception bookings: past, current, upcoming, hourly, paid / part paid / unpaid, 2 cancelled |
| `requests` | الحجوزات (بالانتظار) | a test tenant account sends 6 booking requests, left waiting for the business |
| `reviews` | تقييم العقارات | 8 unit reviews by the test tenant and by 3 of the customers' own accounts |
| `inventory` | المستودعات (+ product settings) | 5 units of measure, 5 categories, 5 brands, 3 warehouses, 10 products |
| `purchases` | الموردون, المشتريات | 6 suppliers, 6 purchase invoices (paid, part paid, unpaid), 2 returned invoices |
| `stocking` | – | 1 stock count of the first warehouse |
| `hr` | الموارد البشرية | pay rules, 7 employees, 12 attendance rows, 6 bonuses, 5 deductions, 5 advances, 3 insurance plans, 2 end-of-service rows |
| `journals` | القيود اليدوية | 6 balanced manual entries |
| `custody` | العهدة | 6 custody rows (cash and items, HR employees and one outside person) |
| `einvoices` | الفواتير الالكترونية | 6 sales invoices (tax and simplified), only while the account is not onboarded with ZATCA |

Dates are relative to the day of the run (past, current and upcoming bookings; invoices of the
last weeks). The rows live in `data.mjs`; phones use the `05999xxxxx` test range and emails
`example.com`.

## Not seeded, on purpose

- Bookings waiting for an online payment (`payment_pending`): they open a checkout at the payment
  gateway.
- Accepting or refusing the booking requests: that is what the testers test.
- Experience reviews: that page has no backend yet.
- Account settings (security, site info, stamp and logo, notifications): they edit the account itself.
- ZATCA onboarding and submission.

The manifest (`DEMO_MANIFEST`) lists the id of every row made, the test tenant's phone and the
parts left out with their reason.
