# Database: setup, conventions and MySQL → PostgreSQL mapping

The PostgreSQL schema (Prisma 7) of the NestJS rewrite, and how every table of the old
Laravel/MySQL database maps to it. The data-migration agent works from this file.

## 1. Setup

```bash
docker compose up -d postgres                 # local Postgres 16
npm run db:setup                              # sequences SQL, then prisma db push
npx prisma generate                           # client -> src/generated/prisma
```

- `db:setup` = `prisma db execute --file prisma/sql/sequences.sql && prisma db push`.
  `db execute` and `db push` read the datasource URL from `prisma.config.ts` (`DATABASE_URL`).
  The SQL must run first: the `unique_id` column defaults call `withu_readable_id()`.
- Both steps are idempotent. On an existing database run `npx prisma db push` after a schema edit
  (run the SQL again first if you added a sequence).
- Recreate a database from scratch (example for this branch's database):
  `docker exec withu-postgres-1 sh -c "dropdb -U withu --if-exists withu_db_schema && createdb -U withu withu_db_schema"`
- No migration files (team decision). `prisma.config.ts` still names `prisma/migrations` for later.

## 2. Layout

`prisma.config.ts` points `schema` at the folder `prisma/schema/`; Prisma reads every `*.prisma`
file in it (documented in `@prisma/config`: "path to a folder that shall be recursively searched
for *.prisma files"). The generator output is relative to `schema.prisma`:
`../../src/generated/prisma`.

| File | Content | Models | Enums | Owner (brief) |
|---|---|---|---|---|
| `schema.prisma` | generator, datasource, shared enums | 0 | 6 | db-schema |
| `auth.prisma` | users, admins, tenants, OTP codes, employee permissions, notifications | 10 | 2 | auth |
| `catalog.prisma` | properties, units, lookups, features, rules, services, media, prices, long-stay discounts, blocked dates | 25 | 6 | catalog |
| `cms.prisma` | banners, pages, site pages (terms, privacy, contact) and their items, contact messages, menus, footer, cities, languages, exchange rates, banks, complaint reasons | 15 | 3 | catalog (src/cms) |
| `social.prisma` | favorites, recently viewed units, reviews, comments, complaints | 7 | 0 | catalog (src/social) |
| `pricing.prisma` | coupons, offers, deals, price snapshots | 4 | 0 | reservations |
| `reservations.prisma` | reservations, reserved units, notes, cancellations, WithU invoices, contracts, lessor terms, gateway payments | 8 | 6 | reservations |
| `finance.prisma` | account statements, payouts, payment methods, payout methods, bank accounts, customer list | 7 | 1 | reservations (src/finance) |
| `chat.prisma` | chats, participants, messages, response times, chat unit context | 5 | 0 | chat |
| `accounting.prisma` | chart of accounts, journals, cost centers, taxes, bonds, purchase invoices, pledges, fixed assets, settings | 20 | 7 | accounting |
| `einvoice.prisma` | e-invoices, lines, credit notes, ZATCA settings and documents | 5 | 7 | einvoice-zatca |
| `warehouse.prisma` | warehouses, products, units, brands, categories, suppliers, stock counts | 9 | 5 | warehouse-hr |
| `hr.prisma` | employees, HR settings, rewards, discounts, insurance, salary accounts, attendance, advances, end of service | 10 | 4 | warehouse-hr |
| `experiences.prisma` | exciting experiences and their lookups | 11 | 1 | not in the brief (see Open questions) |
| `infra.prisma` | temp media, cached lookup translations | 2 | 0 | infra |
| **Total** | | **135** | **47** | |

Split decisions (differences from the brief):
- `experiences.prisma` is new: the experiences feature (routes in `apiAdmin`/`apiBusiness`) did not fit any listed domain.
- `Employee` is in `hr.prisma` (it is the HR record); the permission catalogue and `EmployeePermission` are in `auth.prisma`.
  `main_departments`/`sub_departments` are permission groups, so they are in `auth.prisma` too.
- "Customer lists" = `business_tenants` (a lessor's customers) → `finance.prisma`.
  "Bank accounts" = `bank_accounts` (old migration folder: ElectronicInvoices) and the payout methods `way_receive_amounts`.
- `contracts`, `terms_conditions_users` and `with_u_invoices` are booking documents → `reservations.prisma`.
- `long_prices` (long-stay discounts) are "discounts" → `catalog.prisma`; `reservation_prices` are the "price snapshots" → `pricing.prisma`.
- `temp_data` caches translations of lookups → `infra.prisma`.

Back-relation fields on `User`, `UserOrdinary`, `Unit`, `AccountTree`, `Tax`, `Product` are grouped by
domain with a `// <domain>` comment, so a later agent adding a relation knows where to put its line.

## 3. Conventions

| Topic | Rule |
|---|---|
| Names | Model = PascalCase singular of the table, `@@map("<old_table>")`. Field = camelCase, `@map("<old_column>")`. **All table and column names are unchanged**; only Prisma field names are new. Field names that are not a plain camelCase of the column: `Unit.mainImage` (`main-image`), `*.totalVat` / `totalIncludingVat` / `finalWithVat` (`*_VAT`), `ChatParticipant.participantId/Type` and `Message.senderId/Type` and `ResponseDuration.participantId` (`chat_participant_table_*`), `JournalsEasy.fromAccountId/toAccountId` (`from_account`/`to_account`). |
| IDs | Every old table has a UUID key: `String @id @default(uuid()) @db.Uuid`. Copy the old ids as they are. There are no integer keys left (the only int-key tables were dropped). |
| Strings | MySQL `varchar(191)`/`text` → `text`. Length limits are enforced by DTO validation. |
| Booleans | `tinyint(1)`/`boolean` flags → `boolean` (0/1 → false/true). Integer columns that are counts stay `Int` (`less_time_reservation`, `num_slider`, `period`, ...). Two int flags stay `Int` because the API returns them as numbers: `languages_translations.status`, `items.page`. API note: Laravel returned 0/1 for boolean columns unless the model casts them (`$casts` ... `'boolean'`); build responses accordingly. |
| Money | `Decimal` with explicit precision, never Float (the old schema had no float/double). See §5. |
| Dates | `date` → `@db.Date`; `time` → `@db.Time(0)`; `datetime`/`timestamp` → `timestamp(3)` (Prisma default, UTC). |
| Time zone | The old app ran with `timezone = Asia/Damascus` and wrote naive local times. Read MySQL with the same session time zone and convert every datetime/timestamp from Asia/Damascus (UTC+03:00, no DST since 2022) to UTC. `date` and `time` columns are copied as they are. |
| Timestamps | `createdAt DateTime @default(now())`, `updatedAt DateTime @updatedAt`, both NOT NULL (were nullable). Where MySQL has NULL (rows inserted with `DB::table()->insert`, e.g. seeded accounts) use the other timestamp, else the import time. `comments` has no timestamps (as before). |
| Soft deletes | `deletedAt DateTime? @map("deleted_at")` exactly on the tables whose model uses `SoftDeletes` (§6 lists the changes). Queries must filter `deletedAt: null` themselves. |
| JSON | MySQL `json` → `jsonb` (`Json`). A value stored as a JSON string that itself contains JSON (double `json_encode`) should be decoded once during import. |
| Enums | Postgres enums for fixed sets. The identifier equals the old value except where the value is not a valid identifier; those use `@map` (§4: `BookingStatus`, `LessorPaymentStatus`). **The Prisma 7 client returns the identifier, not the `@map` value** (checked in the generated `enums.ts`), so APIs must translate those few values back to the old strings. |
| Foreign keys | Real FKs everywhere, including columns that were plain strings in MySQL (§7). `onDelete` follows the old migration: `cascadeOnDelete` → `Cascade`, `NO ACTION` → `NoAction`, `nullOnDelete`/`set null` → `SetNull`, `constrained()` without action → `NoAction`. New money tables use `Restrict`. Every FK column has an index (Postgres does not create them), unless a unique/composite index starts with it. |
| Morph (polymorphic) relations | Not Prisma relations. Kept as `*_type` (text) + `*_id` (uuid) with a composite index `(type, id)`. The type column keeps the **old PHP class name** (e.g. `App\Models\Authentication\User`): it is copied as is and some old API responses return it. §8 lists every morph pair and its values. |
| Case sensitivity | MySQL used `utf8mb4_unicode_ci` (case-insensitive comparisons and unique keys). Postgres `text` is case-sensitive: normalise emails (lowercase) before writes and lookups, or compare with `mode: 'insensitive'`. |
| Readable IDs | `unique_id` columns, filled by Postgres sequences (§9). |

## 4. Enums

Shared (`schema.prisma`):

| Enum | Values | Used by |
|---|---|---|
| ActiveStatus | active, inactive | users.status_account, user_ordinaries.status, banners, pages, coupons, offers, deals |
| DiscountType | fixed, percent | reservations.rent_discount_type, coupons.type_coupon, offers.type_offer, product_invoices.discount_type, electronic_invoices / creditor_e_invoices.discount_type |
| IdentityType | identity, residence | users, user_ordinaries, business_tenants `.identity_type` |
| CustomerType | individual, company | user_ordinaries.type, business_tenants.type |
| RentType | day, hour | reservations.rent_type, prices.type, with_u_invoices.unit_type |
| ReservationMode | auto, request | units.reservation_type, exciting_experiences.reservation_type |

Domain enums:

| Enum | Values (identifier → DB value when different) | Column |
|---|---|---|
| BusinessAccountType | business, company | users.type_account |
| NotificationType | general, personal | notifications.type |
| MenuType | ordinary, business | menus.type |
| MenuTarget | self, blank, top | menus.target |
| SitePageKey | terms, privacy, contact | site_pages.key (new) |
| UnitStatus | active, inactive, wait, refuse | units.status |
| UnitReservationStatus | busy, reserved, available, maintenance | units.reservation_status |
| UnitAdminDecision | accepted, refused | units.accept_by_admin (nullable) |
| FeatureType | feature, exceptional_feature, safety_element | all_features.type |
| WeekendDay | thursday, friday, saturday | price_last_weeks.day |
| LongPriceType | day, hour, both | long_prices.type |
| ReservationSource | with_u, reception | reservations.reservation_source |
| ReservationStatus | cancel, accept, pending, payment_pending | reservations.status |
| BookingStatus | confirmed, pending, cancelled, expired, checked_in, checked_out → `checked-out`, no_show → `no-show`, in_progress → `in-progress`, completed, rejected, on_hold → `on-hold`, tentative | reservations.booking_status (was varchar; set taken from the column comment, only `tentative` is ever written) |
| CancellationStatus | pending, accepted, rejected | cancellation_requests.status |
| WithUInvoiceStatus | paid, partiallyPaid, cancelled | with_u_invoices.status |
| PaymentStatus | pending, paid, failed, cancelled | reservation_payments.status (new) |
| LessorPaymentStatus | paid_in_full → `Paid in Full`, partially_paid → `Partially Paid` | payments_due_to_lessors.invoice_status |
| AccountNature | debit, credit | account_trees.account_nature |
| JournalType | easy, manual | journals.type |
| JournalEasyType | Transfer_Money, Add_Capital, Add_Depreciation, Owners_Drawing, Cash_Dividends, Salary_Accounting | journals_easies.type (was varchar; set = `JournalsConst::getTypes()`) |
| BondType | catch, exchange | financial_bonds.bond_type |
| AccountingInvoiceStatus | approved, partially_paid, paid | accounting_invoices.status |
| AccountingInvoiceType | returned, purchase | accounting_invoices.type |
| BillPaymentStatus | partially_paid, paid | bill_payments.status |
| EInvoiceType | simplified, tax | electronic_invoices.invoice_type |
| EInvoiceStatus | paid, unpaid, partiallyPaid, deferredPayment, cancelled | electronic_invoices.status |
| EInvoiceLineType | returned, selling | electronic_invoice_products.type |
| ZatcaEnvironment | sandbox, simulation, production | zatca_settings (new) |
| ZatcaOnboardingStatus | pending, compliance, active | zatca_settings (new) |
| ZatcaSubmissionType | reporting, clearance | zatca_documents (new) |
| ZatcaDocumentStatus | pending, reported, cleared, rejected, failed | zatca_documents (new) |
| SupplierPaymentMethod | cache, delivery | suppliers.payment_method (`cache` kept as is; it means cash) |
| ProductDiscountType | fixed, percentage | products.general_discount_type |
| ProductTaxType | excluded, included | products.tax_type |
| ProductType | product, combined | products.product_type |
| ProductPriceType | product, unit | product_unit_pivots.price_type |
| Gender | male, female | employees.gender |
| EmployeeRewardType | commission, awarding, others | employee_rewards.type |
| EmployeeDiscountType | violation_system, advance_payment, other_payments, others | employee_discounts.type |
| EndOfServiceReason | contract_ended, resignation, termination, retirement | end_of_service_benefits.reason |
| ExperiencePackagePrice | just_time, time_date, package, price | exciting_experiences.package_price |

Not made an enum: `account_trees.account_key` stays `text`. It holds values of the 88-case PHP enum
`AccountKey` for seeded accounts only (null for user accounts); the set grows with the seeded chart of
accounts and a Postgres enum would need a schema change each time. Validate it in code.

## 5. Money and amount precision

| Old type | New type | Columns |
|---|---|---|
| `decimal(p,2)` | same `Decimal(p,2)` | all other money columns keep their precision: (10,2) reservations, account_statements, payments_to_delivered, coupons, offers, products, product_unit_pivots, stockings, fixed_assets, employees, HR amounts; (15,2) journals, account_tree_journal, journals_easies, taxes; (20,2) account_trees.balance, accounting/e-invoice totals, bonds, with_u_invoices |
| `int` amount (model casts it to decimal) | `Decimal(12,2)` (covers the whole int range) | units.deposit, prices.price, price_last_weeks.price, long_prices.long_price, long_price_unit_pivots.price (a percent), services.price, deals.price, reservations.rent_discount, terms_conditions_users.insurance_value, exciting_experiences.main_price / child_price / infant_price |
| `decimal(8,2)` (Laravel default) | `Decimal(12,2)` (widened) | payments_due_to_lessors.amount_paid / remaining_balance, pledges.amount |
| `varchar` quantity | `Decimal(12,2)` | electronic_invoice_products.quantity (non-numeric → 0) |
| `int` percent | `Int` (unchanged) | reservations.lessor_commission, tenant_commission, state_tax, exciting_experiences.price_discount |
| `decimal(3,1)` rating | `Decimal(3,1)` | unit_reviews.*, business_reviews.rating |
| `decimal(15,8)` | `Decimal(15,8)` | exchange_rates.rate |

New money columns: reservation_payments.amount `Decimal(12,2)`.

## 6. Table mapping by domain

Legend: **+col** = column added (no old data unless noted), **−col** = column dropped,
**type** = type change (beyond the general rules of §3), **uq** = unique constraint MySQL did not have (§10).

### auth.prisma

| Old table | Model | Notes |
|---|---|---|
| users | User | −`remember_token` (session login unused; JWT). type: `response_duration` varchar → int (seconds). |
| admins | Admin | −`remember_token`. type: `response_duration` → int. |
| user_ordinaries | UserOrdinary | type: `code` int default 0 → text nullable (store a hash; 0 → NULL). **+`code_attempts`** int default 0. `response_duration` → int. |
| verification_codes | VerificationCode | Transient, do not migrate. **+`attempts`**, **+`expires_at`** (real OTP). `code` holds a hash. −`unique_id`. |
| phone_confirmations | PhoneConfirmation | Transient, do not migrate. type: `confirmation_code` int → text. **+`attempts`**, **+`expires_at`**. −`unique_id`. Morph `user_*`. |
| main_departments | MainDepartment | |
| sub_departments | SubDepartment | |
| permissions | Permission | unique (name, guard_name) kept. |
| model_has_permissions | EmployeePermission → **employee_permissions** | Merged/renamed: copy rows with `model_type = 'App\Models\HumanResourcesSection\Employee'` as (employee_id = model_id, permission_id). Composite PK. Only employees ever get permissions (`syncPermissions`). |
| notifications | Notification | type: `user_id` varchar → uuid. Morph `user_*`. |

### cms.prisma

| Old table | Model | Notes |
|---|---|---|
| banners | Banner | |
| pages | Page | |
| - | SitePage → **site_pages** | New (admin terms / privacy / contact pages): one row per `key` with the hero and contact details. |
| - | SitePageItem → **site_page_items** | New: ordered clauses of the terms and privacy pages (`position` 1, 2, ...). |
| - | ContactMessage → **contact_messages** | New: messages of the website's contact form (`name`, `email`, `phone` stored as `9665` + 8 digits, `message`, `read_at` set when the admin first opens it). |
| menus | Menu | **+`translate_file_path`** (the translation job writes it for this model; the column was missing, so the write failed). |
| footers | Footer | **+`translate_file_path`** (same reason). |
| groups | Group | **+`translate_file_path`** (same reason). |
| social_media | SocialMedia | |
| items | Item | **+`translate_file_path`** (same reason). |
| cities | City | Coordinates stay text (the model casts them to string). |
| languages_translations | LanguagesTranslation | |
| exchange_rates | ExchangeRate | uq (base_currency, target_currency) (`updateOrCreate` key). |
| banks | Bank | |
| reason_complaints | ReasonComplaint | |

### catalog.prisma

| Old table | Model | Notes |
|---|---|---|
| properties | Property | |
| property_locations | PropertyLocation | uq property_id (`updateOrCreate(['property_id'])`). |
| units | Unit | type: deposit int → Decimal(12,2). |
| unit_categories | UnitCategory | |
| unit_types | UnitType | |
| unit_main_infos | UnitMainInfo | |
| unit_type_unit_main_info_pivots | UnitTypeUnitMainInfoPivot | uq (unit_type_id, unit_main_info_id). −`unique_id`. |
| unit_main_info_pivots | UnitMainInfoPivot | uq (unit_id, unit_main_info_id). −`unique_id`. |
| unit_main_descriptions | UnitMainDescription | |
| unit_main_descreption_pivots | UnitMainDescreptionPivot | uq (unit_id, unit_main_description_id). −`unique_id`. |
| type_hostings | TypeHosting | |
| reservation_types | ReservationType | |
| entry_methods | EntryMethod | |
| all_features | AllFeature | |
| all_feature_unit_pivots | AllFeatureUnitPivot | uq (unit_id, all_feature_id). −`unique_id`. |
| exceptions | Exception | House rule exceptions. |
| exception_unit_pivots | ExceptionUnitPivot | uq (unit_id, exception_id). −`unique_id`. |
| images | Image | type: `imageable_id` varchar(50) → uuid. Morph `imageable_*`. |
| prices | Price | uq unit_id (`PriceRepo` keeps one row per unit). type: price int → Decimal(12,2). |
| price_last_weeks | PriceLastWeek | uq (unit_id, day) (`updateOrCreate` key). type: price → Decimal(12,2). |
| long_prices | LongPrice | uq key (seeded; code looks up `NEW_PROPERTY_PROMOTION`). type: long_price → Decimal(12,2). |
| long_price_unit_pivots | LongPriceUnitPivot | uq (long_price_id, unit_id) (`updateOrCreate` key). type: price → Decimal(12,2). −`unique_id`. |
| services | Service | type: price → Decimal(12,2). |
| unit_service_pivots | UnitServicePivot | uq (unit_id, service_id). −`unique_id`. |
| blocked_dates | BlockedDate | uq (unit_id, blocked_date) (`updateOrCreate` key). |
| unit_day_prices | UnitDayPrice | New (business calendar): price of one date of a unit, uq (unit_id, date). |

### social.prisma

| Old table | Model | Notes |
|---|---|---|
| favorites | Favorite | |
| unit_favorite | UnitFavorite | uq (favorite_id, unit_id). −`deleted_at` (model has no SoftDeletes; `detach` hard-deletes). −`unique_id`. |
| - | UnitView → **unit_views** | New (web «شوهدت مؤخراً», design A08): the stay pages a tenant opened on the web (`POST ordinaries/recent-views`), uq (user_ordinary_id, unit_id), `viewed_at` = the last opening; only the newest 20 per tenant are kept. −`unique_id`. The apps' automatic "recently viewed" favorites list is unchanged. |
| unit_reviews | UnitReview | Soft-deleted, so no unique (user, unit). |
| business_reviews | BusinessReview | uq (user_id, user_ordinary_id) (`updateOrCreate` key). |
| comments | Comment | Morph `commentable_*`. No timestamps. |
| unit_complaints | UnitComplaint | The two `unit_complaints` migrations resolve to the second one (the first is commented out). |

### pricing.prisma

| Old table | Model | Notes |
|---|---|---|
| coupons | Coupon | uq (user_id, code) replaces the global unique `code`: validation already checks per lessor; existing data satisfies it. |
| offers | Offer | |
| deals | Deal | type: price int → Decimal(12,2). |
| reservation_prices | ReservationPrice | **+`owner_id`/`owner_type`** (morph, nullable for anonymous quotes), **+`expires_at`** (the old code purged unreferenced snapshots after 30 min; import old rows with `created_at + 30 min`). −`unique_id` (transient). |

### reservations.prisma

| Old table | Model | Notes |
|---|---|---|
| reservations | Reservation | Readable ID `BN` + 6 digits. type: rent_discount int → Decimal(12,2); booking_status varchar → enum. |
| reserved_units | ReservedUnit | Index (unit_id, from, to) for overlap checks. |
| reservation_notes | ReservationNote | |
| cancellation_requests | CancellationRequest | Morph `requester_*`. |
| with_u_invoices | WithUInvoice | |
| contracts | Contract | |
| terms_conditions_users | TermsConditionsUser | uq user_id (`updateOrCreate(['user_id'])`). type: insurance_value int → Decimal(12,2). |
| — | ReservationPayment → **reservation_payments** | New: booking payment through the gateway; uq (provider, provider_payment_id) for webhook lookups. |

### finance.prisma

| Old table | Model | Notes |
|---|---|---|
| account_statements | AccountStatement | |
| payments_to_delivered | PaymentsToDelivered | |
| payments_due_to_lessors | PaymentsDueToLessor | type: amount_paid / remaining_balance decimal(8,2) → (12,2); invoice_status enum with `@map`. |
| payment_methods | PaymentMethod | |
| way_receive_amounts | WayReceiveAmount | type: `user_id` varchar(50) → uuid. Morph `user_*`. |
| bank_accounts | BankAccount | type: account_tree_bank / account_tree_network varchar → uuid FK. |
| business_tenants | BusinessTenant | The lessor's customer list (also the e-invoice customer). |

### chat.prisma

| Old table | Model | Notes |
|---|---|---|
| chats | Chat | Model `$fillable` has `created_by`, but the column never existed and the code that set it is commented out: not added. |
| chat_participants | ChatParticipant | Morph `chat_participant_table_*`. |
| messages | Message | type: `response_duration` timestamp → int seconds. The old code wrote a number of seconds into a TIMESTAMP column, so old values are unusable: import as NULL. Morph `chat_participant_table_*` (sender). |
| response_durations | ResponseDuration | type: `response_durations` varchar → int seconds. |
| units_chats | UnitsChat | |

### accounting.prisma

| Old table | Model | Notes |
|---|---|---|
| account_trees | AccountTree | type: parent_id varchar → uuid self FK. |
| account_type_trees | AccountTypeTree | −`deleted_at` (model has no SoftDeletes). |
| account_tree_type | AccountTreeType | uq (account_tree_id, account_type_tree_id). |
| journals | Journal | **+`source_id`/`source_type`** (morph to the document that created an automatic entry; null for old rows). |
| account_tree_journal | AccountTreeJournal | **+`cost_center_id`** FK SetNull: `CostCenterObserver` already nulls this column when a cost center is deleted, but no migration created it. |
| journals_easies | JournalsEasy | type: `type` varchar → enum JournalEasyType. |
| cost_centers | CostCenter | Readable ID `CC` + 3 digits, now unique (was NOT NULL without unique). |
| taxes | Tax | |
| payment_terms | PaymentTerm | |
| financial_bonds | FinancialBond | Readable ID `PYT` + 6 digits. **+`electronic_invoice_id`** FK: the model and the invoice payment code write it, no migration created it. type: account_tree_id varchar → uuid FK, destination_id varchar → uuid. Morph `destination_*`. |
| accounting_invoices | AccountingInvoice | Readable ID `BIL` + 6 digits. type: account_paid_id varchar → uuid FK. |
| product_invoices | ProductInvoice | type: account_tree_id varchar → uuid FK. |
| bill_payments | BillPayment | type: account_tree_id varchar → uuid FK. |
| creditor_notices | CreditorNotice | **+`deleted_at`** (model uses SoftDeletes; queries failed without it). `from` (supplier) and `to` (lessor) get real FKs. `parent_invoice_id` keeps referencing `accounting_invoices.unique_id` (text), as in MySQL. |
| pledges | Pledge | type: amount decimal(8,2) → (12,2). |
| data_pledges | DataPledge | |
| fixed_assets_categories | FixedAssetsCategory | Readable ID `AC` + number. type: account_tree_id → uuid FK. |
| fixed_assets | FixedAsset | `unit_id` → product_units. |
| accounting_general_settings | AccountingGeneralSetting | uq user_id (`updateOrCreate(['user_id'])`). |
| payment_account_settings | PaymentAccountSetting | uq (user_id, payment_method_id) (one seeded row per method). |

### einvoice.prisma

| Old table | Model | Notes |
|---|---|---|
| electronic_invoices | ElectronicInvoice | `from` → users, `to` → business_tenants. |
| electronic_invoice_products | ElectronicInvoiceProduct | type: quantity varchar → Decimal(12,2); `invoiceable_id` varchar → uuid; `item_id` gets an FK to products. Morph `invoiceable_*`. |
| creditor_e_invoices | CreditorEInvoice | **+`deleted_at`** (model uses SoftDeletes). |
| — | ZatcaSetting → **zatca_settings** | New: ZATCA Phase 2 onboarding per lessor (keys, CSR, compliance/production CSIDs, last ICV and invoice hash). The old code generated keys on the fly and stored nothing. |
| — | ZatcaDocument → **zatca_documents** | New: signed XML, hash chain (ICV, PIH), QR and ZATCA response of each invoice / credit note; uq (user_id, icv). |

### warehouse.prisma

| Old table | Model | Notes |
|---|---|---|
| ware_houses | WareHouse | |
| product_categories | ProductCategory | |
| product_brands | ProductBrand | |
| product_units | ProductUnit | |
| suppliers | Supplier | |
| products | Product | type: account_tree_id varchar → uuid FK. |
| product_unit_pivots | ProductUnitPivot | −`unique_id`. |
| products_combined | ProductsCombined | |
| stockings | Stocking | type: revenue_excess_quantities / cost_missing_quantities varchar → uuid FK. |

### hr.prisma

| Old table | Model | Notes |
|---|---|---|
| employee_types | EmployeeType | |
| employees | Employee | The model's `$fillable` says `residence_photo`; the column (and the code) use `residence_permit_photo`: kept the column. |
| settings_hr | SettingsHr | |
| employee_rewards | EmployeeReward | Readable ID `BNS` + number. |
| social_insurance_plans | SocialInsurancePlan | Readable ID `INS` + number. type: account_tree_deductions / account_tree_expenses varchar → uuid FK. |
| employee_discounts | EmployeeDiscount | |
| salary_settings | SalarySetting | type: the 5 account columns varchar → uuid FK. |
| employee_attendances | EmployeeAttendance | |
| advances | Advance | |
| end_of_service_benefits | EndOfServiceBenefit | `employee_id` from the later add-column migration. |

### experiences.prisma

| Old table | Model | Notes |
|---|---|---|
| experiences_categories | ExperiencesCategory | |
| category_children | CategoryChild | |
| category_child_pivots | CategoryChildPivot | uq (exciting_experience_id, category_child_id). −`unique_id`. |
| exciting_experiences | ExcitingExperience | type: main/child/infant_price int → Decimal(12,2). |
| experience_locations | ExperienceLocation | |
| experiences_features | ExperiencesFeature | |
| experiences_feature_pivots | ExperiencesFeaturePivot | uq (exciting_experience_id, experiences_feature_id). −`unique_id`. |
| experiences_exceptions | ExperiencesException | |
| experiences_exception_pivots | ExperiencesExceptionPivot | uq (exciting_experience_id, experiences_exception_id). −`unique_id`. |
| languages | Language | Guide languages of experiences (not the UI languages). |
| language_experiences_pivots | LanguageExperiencesPivot | uq (exciting_experience_id, language_id). −`unique_id`. |

### infra.prisma

| Old table | Model | Notes |
|---|---|---|
| temp_media | TempMedia | Transient, do not migrate. −`unique_id`. |
| temp_data | TempData | Cache, rebuilt by the translation job; do not migrate. −`unique_id`. |

## 7. Dropped tables

| Old table | Reason |
|---|---|
| failed_jobs, jobs, personal_access_tokens, password_reset_tokens | Laravel framework tables (queue, Sanctum, password reset); not used by the API (JWT, BullMQ). |
| unique_id_tracker | Created by `php artisan db:idx` for the MySQL triggers; replaced by Postgres sequences (§9). Use its values when moving the sequences. |
| roles, model_has_roles, role_has_permissions | Spatie roles: never assigned or checked (only direct permissions on employees). |
| model_has_permissions | Merged into `employee_permissions` (§6 auth). |
| user_locations | No model and no code use it (its `locatable_type` was even a uuid column). |
| price_guests | Written only by `PriceGuestService`, which nothing calls; the model is empty. |
| price_services | Legacy per-unit services, replaced by `services` + `unit_service_pivots`. The old code only deletes these rows; pricing and the API read the new tables, so the rows are already invisible. Not merged on purpose (merging would bring hidden services back). |
| type_discounts, discount_unit_pivots | `DiscountService`/`DiscountRepo` are injected but never called; the `discountType` relation is never loaded. Long-stay discounts and offers replaced them. |
| receipts | No controller or route; only an orphan form request. Replaced by `financial_bonds`. |
| unit_of_measure_types, unit_of_measures | No model and no code; replaced by `product_units`. |
| days, months, years, day_months, available_days, list_packages, experience_services | Experiences parts whose only writes are commented out and that nothing reads. |

Check in production that the dropped data tables are empty (`price_guests`, `price_services`,
`type_discounts`/`discount_unit_pivots`, `receipts`, `available_days`, `list_packages`,
`experience_services`, `user_locations`) and archive them (e.g. a SQL dump) before the switch.

## 8. Polymorphic (morph) columns

The type value is the old PHP class name, copied as is:

| Table | Columns | Types written by the old code |
|---|---|---|
| images | imageable_type, imageable_id | `App\Models\PropertySection\Unit\Unit`, `App\Models\ExcitingExperiencesSection\ExcitingExperience` |
| comments | commentable_type, commentable_id | `App\Models\PropertySection\Unit\Unit`, `App\Models\ExcitingExperiencesSection\ExcitingExperience` |
| notifications | user_type, user_id | `App\Models\Authentication\User`, `App\Models\Authentication\UserOrdinary` |
| phone_confirmations | user_type, user_id | User, UserOrdinary (as above) |
| way_receive_amounts | user_type, user_id | `App\Models\Authentication\User` |
| cancellation_requests | requester_type, requester_id | User, UserOrdinary |
| chat_participants | chat_participant_table_type, chat_participant_table_id | User, UserOrdinary, `App\Models\Authentication\Admin` (`get_class` of the account) |
| messages | chat_participant_table_type, chat_participant_table_id (sender) | User, UserOrdinary, Admin |
| financial_bonds | destination_type, destination_id | `App\Models\Authentication\BusinessTenant` (receipts), `App\Models\ERP\WareHouse\Supplier` (payments) |
| electronic_invoice_products | invoiceable_type, invoiceable_id | `App\Models\ERP\Accounting\ElectronicInvoices\ElectronicInvoices`, `App\Models\ERP\Accounting\ElectronicInvoices\CreditorEInvoice` |
| reservation_prices (new) | owner_type, owner_id | User, UserOrdinary (or null) |
| journals (new) | source_type, source_id | set by the accounting module |

`response_durations.chat_participant_table_id` holds an account id without a type column.
All morph ids are uuids (`@db.Uuid`); an empty string in MySQL becomes NULL (or the row is skipped
when the column is required).

## 9. Readable IDs (`unique_id`)

Old behaviour: `php artisan db:idx` created a `BEFORE INSERT` trigger on **every** table with a
`unique_id` column (the column was added to all existing tables by
`2024_08_17_183438_add_column_to_all_tables` and declared by later migrations). The trigger
increments `unique_id_tracker.last_unique_id` for the table and sets:

| Table | Format | Example |
|---|---|---|
| reservations | `BN` + 6 digits | BN000123 |
| accounting_invoices | `BIL` + 6 digits | BIL000045 |
| financial_bonds | `PYT` + 6 digits | PYT000007 |
| cost_centers | `CC` + 3 digits | CC012 |
| fixed_assets_categories | `AC` + 1 digit | AC3 |
| employee_rewards | `BNS` + 1 digit | BNS4 |
| social_insurance_plans | `INS` + 1 digit | INS2 |
| every other table with the column | plain number | 57 |

New design (`prisma/sql/sequences.sql`):
- One sequence per table: `<table>_unique_id_seq` (103 sequences).
- `withu_readable_id(prefix text, seq regclass, width int)` returns `prefix || lpad(n, greatest(width, length(n)), '0')`.
  It is the column default (`@default(dbgenerated(...))`), so Prisma inserts get the value without code.
- Fix: MySQL `LPAD` truncates longer numbers (`LPAD(10, 1, '0')` = `1`), so the 1-digit tables produced
  duplicates from the 10th row (a unique violation) and `cost_centers` would repeat after 999. The new
  function never truncates (`AC10`, `CC1000`).
- `unique_id` stays `text` (nullable and unique, as before; `cost_centers.unique_id` is NOT NULL and now unique).
- No `unique_id` on pure join tables (`*_pivots`, `unit_favorite`) and transient tables
  (`verification_codes`, `phone_confirmations`, `reservation_prices`, `temp_media`, `temp_data`): it was
  never read there. Tables that never had it: `response_durations`, `account_tree_type`, `exchange_rates`,
  `with_u_invoices`, `reservation_notes`, `cancellation_requests`, `accounting_general_settings`,
  `payment_account_settings`, `account_tree_journal`, and the new tables.

Import: copy `unique_id` values as they are (an explicit value bypasses the default), then move every
sequence past the highest imported number:

```sql
DO $$
DECLARE t text; m bigint;
BEGIN
  FOR t IN SELECT table_name FROM information_schema.columns
           WHERE table_schema = 'public' AND column_name = 'unique_id'
  LOOP
    EXECUTE format('SELECT max(substring(unique_id FROM ''[0-9]+$'')::bigint) FROM %I', t) INTO m;
    PERFORM setval(format('%I', t || '_unique_id_seq')::regclass, COALESCE(m, 0) + 1, false);
  END LOOP;
END $$;
```

If `unique_id_tracker.last_unique_id` of a table is higher than its max value (deleted rows), use the
higher number so old numbers are not reused. Rows with NULL `unique_id` in MySQL (rows created before
the triggers existed) can be left NULL or numbered after the move.

## 10. Constraints MySQL did not have (check the data first)

Unique (deduplicate before import; for pure join tables keep one row per key; for the others keep the
most recently updated row and report the rest):

- coupons (user_id, code) — replaces the global unique `code`
- exchange_rates (base_currency, target_currency)
- property_locations (property_id), prices (unit_id), price_last_weeks (unit_id, day), long_prices (key)
- long_price_unit_pivots (long_price_id, unit_id), blocked_dates (unit_id, blocked_date)
- unit_type_unit_main_info_pivots, unit_main_info_pivots (unit_id, unit_main_info_id),
  unit_main_descreption_pivots, all_feature_unit_pivots, exception_unit_pivots, unit_service_pivots,
  unit_favorite (favorite_id, unit_id), category_child_pivots, experiences_feature_pivots,
  experiences_exception_pivots, language_experiences_pivots, account_tree_type
- business_reviews (user_id, user_ordinary_id), terms_conditions_users (user_id),
  accounting_general_settings (user_id), payment_account_settings (user_id, payment_method_id)
- cost_centers (unique_id)

Foreign keys on columns that were plain strings or unconstrained uuids in MySQL (an orphan or `''`
value must become NULL, or the row must be skipped when the column is required):

- account tree references: account_trees.parent_id, financial_bonds.account_tree_id,
  accounting_invoices.account_paid_id, product_invoices.account_tree_id, bill_payments.account_tree_id,
  fixed_assets_categories.account_tree_id, products.account_tree_id, bank_accounts.account_tree_bank /
  account_tree_network, stockings.revenue_excess_quantities / cost_missing_quantities,
  salary_settings (5 columns), social_insurance_plans.account_tree_deductions / account_tree_expenses
- creditor_notices.from → suppliers, creditor_notices.to → users
- electronic_invoice_products.item_id → products

Insert order: follow the FKs (lookups and accounts first, `account_trees` parents before children,
`accounting_invoices` before the returned invoices that point to them), or load each table with FK
checks deferred.

## 11. New columns and tables (no old data)

- Columns: verification_codes.attempts / expires_at, phone_confirmations.attempts / expires_at,
  user_ordinaries.code_attempts, reservation_prices.owner_id / owner_type / expires_at,
  journals.source_id / source_type, users.city_id (web provider sign-up).
- Columns the old code already used but no migration created (check whether production has them; if so,
  copy them): financial_bonds.electronic_invoice_id, account_tree_journal.cost_center_id,
  creditor_notices.deleted_at, creditor_e_invoices.deleted_at, menus / footers / groups / items
  `.translate_file_path`.
- Tables: employee_permissions (data from model_has_permissions), reservation_payments,
  zatca_settings, zatca_documents, hr_settings_files (files of the web HR settings page),
  unit_day_prices (per-date prices of the business calendar).

## 12. Open questions

1. **Columns missing from the migrations but used by the code** (§11): run `SHOW COLUMNS` on production
   for financial_bonds, account_tree_journal, creditor_notices, creditor_e_invoices, menus, footers,
   groups, items. If they are missing there, the related old features failed at runtime.
2. **Experiences owner**: `experiences.prisma` has no owner in the brief's module table (probably catalog).
   Large parts of the old feature are commented out; confirm the scope before porting it.
3. **OTP table shared by both logins**: `verification_codes` is keyed by phone only, for business and tenant
   logins alike (old behaviour). If one phone can belong to both a lessor and a tenant, the auth module
   may want a `user_type` column and a unique (phone, user_type).
4. **Anonymous price snapshots**: the public `CalculateTheReservationPrice` route creates snapshots without
   an owner. The reservations module decides whether booking may claim them or must re-quote.
5. **Snapshot cleanup**: `units_chats.reservation_price_id` cascades on delete (old intent). Cleanup of
   expired snapshots must skip snapshots referenced by chats (as the old code did), or the FK should become
   SetNull.
6. **Coupon codes**: unique per lessor instead of globally (matches the old validation). Confirm with the
   product owner.
7. **Case-insensitive uniques**: MySQL treated `A@x.com` and `a@x.com` as equal (email, phone, coupon code,
   employee_name). Decide whether to lowercase on write (recommended) or add `citext`.
8. **Morph type values**: kept as PHP class names for a 1:1 data copy and the old responses. A later cleanup
   could map them to short names (`user`, `user_ordinary`) once no API returns them.
9. **New designs to confirm by their owners**: reservation_payments (reservations), zatca_settings /
   zatca_documents (einvoice-zatca), journals.source_* (accounting), OTP attempts/expiry (auth).
   They are minimal; owners may extend them in their own files.
10. **Time zone**: confirm that production MySQL rows were written in Asia/Damascus local time
    (`SELECT @@global.time_zone, @@session.time_zone` and compare a known `created_at`).
11. **Dropped data tables**: confirm they are empty or archived (§7), especially `price_services` and
    `receipts`.
