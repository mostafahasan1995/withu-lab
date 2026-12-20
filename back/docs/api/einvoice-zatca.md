# einvoice-zatca: route inventory

12 routes (`api/ERP/electronicInvoices.php` 12). See [README](README.md) for conventions, guards and how to read this table.

There are **no ZATCA settings routes** in the old API. `App\Services\ZatcaSettingService` (compliance CSID, compliance check, production CSID, reporting) and `app/Zatca`, `app/Services/ZATCA` are only called from the commented-out `ElectronicInvoiceService::prepareDataToCreateInvoice` (sandbox env, hard-coded OTP `123345`, test CSR values). Two routes of this file are shadowed by `GET electronicInvoices/{id}` (registered first): `GET electronicInvoices/payment-methods` and `GET electronicInvoices/payment-details` without an id never reach their methods (they hit `show`).

## Electronic invoices (7)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/ERP/electronicInvoices` | business (`auth:api`) + localization | `ElectronicInvoicesController@store` | ElectronicInvoiceRequest [V400] | 201 | "Data created successfully" | Totals from `CalculatePriceInvoice::calculatePriceItems` (VAT etc.); status `paid` / `partially_paid` / `unpaid` from `payment_method[].amount` vs total; payment-method names added. Saves `electronic_invoices` + `electronic_invoice_products`; each item dispatches `ProductCountUpdated(SELLING)` → stock decremented (`UpdateProductCountListener`, skipped if it would go negative). **ZATCA signing / reporting (`prepareDataToCreateInvoice`) and `ElectronicInvoiceCreated` are commented out**: nothing is sent to ZATCA. `data` = invoice. Errors: 500 "Some problem please try again". | api/ERP/electronicInvoices.php:19 |
| GET | `/api/v1/business/ERP/electronicInvoices` | business (`auth:api`) + localization | `ElectronicInvoicesController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Invoices of the current user. Errors: 500 "Some problem please try again". | api/ERP/electronicInvoices.php:20 |
| GET | `/api/v1/business/ERP/electronicInvoices/{id}` | business (`auth:api`) + localization | `ElectronicInvoicesController@show` | none | 200 | "ok" | Filtered by `from = current user`, with `products`. Errors: 500 "Some problem please try again". | api/ERP/electronicInvoices.php:21 |
| GET | `/api/v1/business/ERP/electronicInvoices/payment-details/{electronicInvoiceId?}` | business (`auth:api`) + localization | `ElectronicInvoicesController@getPaymentDetails` | ElectronicInvoiceRequest [V400] | 200 | "Payment details retrieved successfully." | **SHADOWED** by `GET /api/v1/business/ERP/electronicInvoices/{id}` (api/ERP/electronicInvoices.php:21, registered first) when called without the optional parameter: such requests never reach this method. Uses `ElectronicInvoiceRequest` on a GET. `data` = `[0: <payment details>, accounts: <account-tree rows under current assets>]` (mixed list/object, as written). Errors: 500 "Some problem please try again". | api/ERP/electronicInvoices.php:24 |
| PUT | `/api/v1/business/ERP/electronicInvoices/pay/{electronicInvoiceId?}` | business (`auth:api`) + localization | `ElectronicInvoicesController@pay` | ElectronicInvoiceRequest [V400] | 200 | "Payment has been successfully processed." | Records the payment (`ElectronicInvoiceRepo::pay`), adds `amount_word`, fires `ElectronicInvoicePaid` → `InvoicePaymentProcessor::process()` which is **empty** (no receipt voucher / journal is created). `data:true`. Errors: 500 "Some problem please try again". | api/ERP/electronicInvoices.php:27 |
| GET | `/api/v1/business/ERP/electronicInvoices/payment-methods` | business (`auth:api`) + localization | `ElectronicInvoicesController@getPaymentMethods` | GetRequest [V400] | 200 | "Payment methods retrieved successfully." | **SHADOWED** by `GET /api/v1/business/ERP/electronicInvoices/{id}` (api/ERP/electronicInvoices.php:21, registered first): such requests never reach this method. `data` = `{paymentMethods, banks:[{id, account_name}]}` (banks = current user's ERP bank accounts). Errors: 500 "Some problem please try again". | api/ERP/electronicInvoices.php:30 |
| GET | `/api/v1/business/ERP/electronicInvoices/product/{productId}` | business (`auth:api`) + localization | `ProductController@getInvoiceOfProduct` | none | 200 | "ok" | Invoices that contain the product. Errors: 500 "Some problem please try again". | api/ERP/electronicInvoices.php:34 |

## ERP bank accounts (4)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/bankAccounts` | business (`auth:api`) + localization | `BankAccountsController@index` | none | 200 | "Data displayed successfully" | `per_page` default 8. Current user's ERP bank accounts (`bank_accounts`). `search` is read but ignored by the service. Errors: 500 "Some problem please try again". | api/ERP/electronicInvoices.php:38 |
| POST | `/api/v1/business/ERP/bankAccounts` | business (`auth:api`) + localization | `BankAccountsController@store` | BankAccountsRequest [V400] | 201 | "Data created successfully" | `user_id` = current user. Errors: 500 "Some problem please try again". | api/ERP/electronicInvoices.php:39 |
| PUT | `/api/v1/business/ERP/bankAccounts/{id}` | business (`auth:api`) + localization | `BankAccountsController@update` | BankAccountsRequest [V400] | 201 | "Data created successfully" | Returns 201 with "Data created successfully" (copy-paste in old code). Errors: 500 "Some problem please try again". | api/ERP/electronicInvoices.php:40 |
| DELETE | `/api/v1/business/ERP/bankAccounts/{id}` | business (`auth:api`) + localization | `BankAccountsController@delete` | none | 200 | key `backend.ok` |  | api/ERP/electronicInvoices.php:41 |

## Creditor e-invoices (credit notes) (1)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/ERP/creditorInvoices` | business (`auth:api`) + localization | `CreditorEInvoiceController@store` | CreditorEInvoiceRequest [V400] | 201 | "Data created successfully" | Credit note against `electronic_invoice_id`. `checkProductCount` result is ignored (its mismatch messages are never returned). Items saved with type `returned` but still dispatch `ProductCountUpdated(SELLING)` → stock is decremented again (bug). Errors: 400 `$result['message']`; 500 "Some problem please try again". | api/ERP/electronicInvoices.php:46 |

## ZATCA Phase 2 onboarding (3, NEW in the rewrite)

The old API had no ZATCA routes. These three are new; they are the minimum a business needs to
onboard. All are business-guarded (`auth:api` business token), default validation style `[V400]`,
under `/api/v1/business/ERP/zatca`. Responses never contain keys, certificates or secrets.

| Method | Path | Request | Status | Success message | Notes |
|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/zatca/settings` | none | 200 | "ok" | `data`: `onboarding_status` (`not_started`, `pending`, `compliance`, `active`), `environment`, `egs_serial_number`, `common_name`, `organization_unit_name`, `invoice_types`, `has_compliance_csid`, `has_production_csid`, `certificate_expires_at`, `last_icv`. |
| POST | `/api/v1/business/ERP/zatca/compliance-csid` | `otp` (required, 6 digits, from the Fatoora portal, never stored); optional `common_name`, `organization_unit_name`, `egs_serial_number`, `business_category`, `invoice_types` (`1000`, `0100`, `1100`, default `1100`) | 200 | "Compliance CSID issued successfully." | Needs the business `tax_number` (15 digits, starts and ends with 3). Creates a secp256k1 key pair and a CSR, sends them with the OTP, stores the compliance certificate and secret encrypted. 400 `zatca.already_onboarded` when already `active`; ZATCA refusal: 400 with ZATCA's message; gateway down: 503. |
| POST | `/api/v1/business/ERP/zatca/production-csid` | none | 200 | "Production CSID issued successfully." | Runs the compliance checks (one signed sample of every document kind of `invoice_types`), then requests the production CSID. 400 "Request the compliance CSID first." before step 1; 400 with the failed check messages when a sample is refused. After this the business is `active`: new invoices and credit notes are signed and queued. |

### Behaviour of the e-invoice routes in the rewrite

- `POST electronicInvoices` and `POST creditorInvoices` run in one transaction: rows, stock, the journal entry
  (`JournalPostingService.postEInvoice` / `postReturnedEInvoice`) and the ZATCA document. When the business is
  `active` the document (UBL 2.1, hash, XAdES signature, QR, UUID, ICV, previous hash) is created under a lock on
  the business chain row and its submission is queued after commit (`tax` invoices: clearance, `simplified`:
  reporting). Otherwise a `zatca_documents` row with status `not_onboarded` is stored and nothing is sent.
  The response bodies are unchanged.
- `GET electronicInvoices/{id}` answers `payment-methods` and `payment-details` without an id with `data: null`
  (the old route shadowing is kept).
- Deviations from the old code (all tightenings): a credit note must point at an invoice of the same business
  (otherwise 400 "The selected electronic invoice id is invalid."), and the stock decrement only touches the
  business' own products.

## Additions of the new API (business dashboard e-invoices and bank accounts pages)

All additive; old clients keep working.

- `POST electronicInvoices`: optional `date` and `supply_date` (default today), `has_vat` (`false`: every line at 0%, lines need no `tax_id`; otherwise `items.*.tax_id` stays required), `client_email`, `insurance` (number >= 0, kept in `electronic_invoices.insurance_amount`, not part of the VAT totals), `coupon_code` (text, `electronic_invoices.coupon_code`). The sent `client_name` / `client_phone` / `client_tax_number` win over the saved customer's. `payment_method` may be left out (an unpaid invoice). The invoice now gets `partial_payment` (sent `partial_payment`, else the payment lines' amounts), `remaining_balance` (total - paid, never below 0) and `total_discount`, so `pay/{id}` works on new invoices.
- `GET electronicInvoices?search=`: part of the customer name, phone, tax number or readable number; `#<number>` is that readable number exactly.
- `GET bankAccounts?search=`: part of the bank name, account name, account number, IBAN or readable number; `#<number>` is that readable number exactly. `GET bankAccounts/{id}`: one of the owner's accounts (`data: null` for an unknown, deleted or foreign id).
- `POST` / `PUT bankAccounts`: `iban_number` is checked for its format only (2 letters, 2 digits, 11-30 letters or digits; spaces dropped and letters upper-cased before the check and the save). `account_tree_bank` / `account_tree_network` must be one of the owner's chart accounts or a shared one, never another business' (400 "The selected ... is invalid.").
