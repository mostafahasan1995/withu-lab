# Old API inventory (Laravel → NestJS)

This folder lists every route of the old Laravel API (`withu-backend`). Later agents implement from it, and the integrator uses it as the completeness checklist.

- One file per owner: [auth](auth.md), [infra](infra.md), [catalog](catalog.md), [accounting](accounting.md), [warehouse-hr](warehouse-hr.md), [reservations](reservations.md), [chat](chat.md), [einvoice-zatca](einvoice-zatca.md).
- Every API route appears in exactly one owner file. Debug routes from `routes/web.php` are listed only here (see [Routes not to port](#routes-not-to-port)).
- File:line references point into the old repo (`C:\Users\dell\Desktop\with-u\withu-backend`).

## 1. Totals and how they were counted

| Owner | `api.php` | `apiBusiness.php` | `apiOrdinaries.php` | `apiAdmin.php` | `Common/*` | `ERP/*` | Total |
|---|---|---|---|---|---|---|---|
| auth | 1 | 13 | 19 | 15 | 0 | 0 | **48** |
| infra | 0 | 2 | 0 | 0 | 19 | 0 | **21** |
| catalog | 15 | 48 | 16 | 96 | 0 | 0 | **175** |
| accounting | 0 | 2 | 0 | 0 | 0 | 73 | **75** |
| warehouse-hr | 0 | 34 | 0 | 4 | 0 | 36 | **74** |
| reservations | 3 | 53 | 12 | 9 | 0 | 0 | **77** |
| chat | 0 | 0 | 0 | 0 | 23 | 0 | **23** |
| einvoice-zatca | 0 | 0 | 0 | 0 | 0 | 12 | **12** |
| **Total** | **19** | **152** | **47** | **124** | **42** | **121** | **505** |

Per source file: `api.php` 19, `apiBusiness.php` 152, `apiOrdinaries.php` 47, `apiAdmin.php` 124, `Common/Location.php` 7, `Common/languages_translation.php` 5, `Common/exchange_rate_service.php` 7, `Common/RealTime/chat.php` 23, `ERP/accounting.php` 73, `ERP/wareHouse.php` 36, `ERP/electronicInvoices.php` 12. Plus `web.php` 7 (not ported, not in the 505).

How the numbers were produced:

1. A script parsed each route file the way `RouteServiceProvider` loads it (same prefixes, same order), resolving nested `prefix` / `middleware` / `controller` / `group` calls and ignoring comments. It printed one line per route: file:line, method, full URI, middleware, action.
2. **Definition statements**: 488 verb calls (`Route::get/post/put/delete`) + 3 resource calls = **491** in the API files (the "about 490"); `web.php` adds 7 verb calls.
3. **Expanded routes**: `Route::resource('exceptions')` = 7 routes (`index, create, store, show, edit, update, destroy`), each `Route::apiResource` (`journals`, `JournalsEasy`) = 5 routes. `PUT|PATCH` of `update` counts as one route, as in `php artisan route:list`. So 488 + 7 + 5 + 5 = **505**.
4. Cross-check: a plain `grep` of non-comment `Route::<verb>(` per file gives the same numbers, except `apiBusiness.php` where the grep finds 153 because one `Route::get('export3', …)` is inside a `/* … */` block comment (lines 628–661) and is not registered.
5. No two routes share the same method + URI, so no later definition overrides an earlier one. Automatic `HEAD` routes for `GET` and the `/broadcasting/auth` route (see §6.4) are not counted.

## 2. URL prefixes, actors and guards

`app/Providers/RouteServiceProvider.php:34-93` loads the files. All API files get the `api` middleware group; the version is `env('APP_VERSION', 'v1')`.

| Route file | URL prefix | Guard inside the file | Actor |
|---|---|---|---|
| `routes/api/api.php` | `/api/v1/` | none (public) | anyone |
| `routes/api/apiBusiness.php` | `/api/v1/business` | `auth:api` (except `login`, `checkCode`) | business user = lessor / owner (`App\Models\Authentication\User`, table `users`) |
| `routes/api/apiOrdinaries.php` | `/api/v1/ordinaries` | `auth:api_ord` (except the 6 login routes and `coupon/checkAvailable`) | ordinary user = tenant / guest (`UserOrdinary`, table `user_ordinaries`) |
| `routes/api/apiAdmin.php` | `/api/v1/admin` | `auth:api_admin` (except `login`, `login-as`) | admin (`Admin`) |
| `routes/api/Common/*.php` | `/api/v1` + `public/…` (no guard) or `admin/…` (`auth:api_admin`) | per group | public / admin |
| `routes/api/Common/RealTime/chat.php` | `/api/v1` + `business/` (`auth:api`), `ordinaries/` (`auth:api_ord`), `admin/` (`auth:api_admin`) | per group | all three |
| `routes/api/ERP/*.php` | `/api/v1/business` + `ERP/…` | `auth:api` | business user |
| `routes/web.php` | `/` | `web` group | debug only |

Guards (`config/auth.php:40-104`): all API guards use the `jwt` driver (tymon/jwt-auth): `api` → provider `business` (`User`), `api_ord` → `ordinaries` (`UserOrdinary`), `api_admin` → `admins` (`Admin`), `api_employees` → `employees` (`HumanResourcesSection\Employee`). **No route uses `api_employees`**: there is no employee login in the old API, although `JournalService::getUserId` already accepts it. Default guard `web` is a session guard on admins.

JWT settings (`config/jwt.php`): HS256, `ttl` 5256000 minutes (about 10 years), `refresh_ttl` 20160, blacklist enabled (logout invalidates the token), `lock_subject` true (the `prv` claim binds a token to its model, so a business token is rejected on `auth:api_ord` / `auth:api_admin`). Login responses return the user object plus `access_token`, `token_type: "bearer"`, `expires_in` (TTL in minutes).

### Middleware

- Global (`app/Http/Kernel.php:19-27`): `TrustProxies`, `HandleCors`, `PreventRequestsDuringMaintenance`, `ValidatePostSize`, `TrimStrings`, **`ConvertEmptyStringsToNull`** (empty strings in the body become `null` before validation).
- `api` group (`Kernel.php:44-48`): `throttle:api` and `SubstituteBindings`. The `api` limiter (`RouteServiceProvider.php:101-103`) allows 60 requests / minute keyed by `$request->user()?->id ?: ip`. It runs before the JWT guard, so in practice the key is the IP. Over the limit: 429 `{"message":"Too Many Attempts."}` with `Retry-After` and `X-RateLimit-*` headers.
- `localization` (`app/Http/Middleware/LanguageSwitcher.php:18-23`): sets the locale from the **`lang` request header**; without the header it uses `config('app.locale')` = `env('DEFAULT_LANGUAGE', 'ar')`; fallback locale `en` (`config/app.php:85,98`). Routes without `localization` (marked "(no `localization`)" in the tables, e.g. most of `api.php`, the `public/*` Common routes and `ordinaries/coupon/checkAvailable`) always use the default locale.
- `auth:<guard>` is Laravel's `Authenticate` (`app/Http/Middleware/Authenticate.php`). See §3.4 for the 401 shape.
- Defined but **not attached to any route**: `apiKey` / `admin_apiKey` (header `apikey`, 401 `auth.Unauthenticated API`; `apiAdmin.php:45` has a ToDo to add it), `auth.guard` (`AssignGuard`), Spatie `role` / `permission` / `role_or_permission`.
- **Active-account checks**: there is no middleware for it. Users are soft-deleted to deactivate them; a soft-deleted user's JWT no longer resolves (401), and the login endpoints return 403 `backend.User account is deactivated` (`BusinessController.php:45-47`, `UserController.php:60-63`). No `status` column is checked on requests.
- App timezone is `Asia/Damascus` (`config/app.php:72`, UTC+3 like Riyadh).

## 3. Response conventions

### 3.1 Helpers that build `{success, message, data}`

| Helper | Where | Message | Default status | Shape |
|---|---|---|---|---|
| `$this->successResponse($message, $data = [], $status = 200)` | `app/Http/Controllers/Controller.php:39-47` | returned **as written** (translation is commented out at :43; the `fileTranslate` argument is ignored) | 200 | `{success:true, message, data}`; `data` defaults to `[]` |
| `$this->errorResponse($message = 'Some problem please try again', $status = 500)` | `Controller.php:57-64` | as written | **500** | `{success:false, message}` (no `data`) |
| global `successResponse($message, $data = null, $status = 200)` | `app/Helpers/GlobalHelper.php:9-17` | as passed; callers usually pass `__('backend.key')`, i.e. already translated | 200 | `{success:true, message, data}`; `data` defaults to `null` |
| global `errorResponse($message, $status = 400)` | `GlobalHelper.php:20-27` | as passed | **400** | `{success:false, message}` |
| global `DataCheck($key, $data, $status = 200)` | `GlobalHelper.php:45-59` | `__('backend.'.$key)` | 200 | if `$data` is empty: `{success:false, message: __('backend.notFound')}` **with status 200** |

`GlobalHelper.php` is loaded through `composer.json` `autoload-dev.files` (:60-62). `app/Helpers/helper.php` defines other variants but is never loaded (dead code).

How to read the "Success message" column in the owner files:
- `"text"`: literal string, returned exactly like that whatever the locale (very common: `"ok"`, `"Data displayed successfully"`, `"Data created successfully"`, `"Update data successfully"`, `"Data deleted successfully"`).
- ``key `backend.ok` ``: translation key, translated with `resources/lang/{ar,en}/<file>.php` (e.g. `backend.ok` = "successfully" / "تم نجاح العملية"; `backend.notFound` = "The page you are looking for can't be found" / "البيانات غير موجودة").
- ``key `The operation was successful.` ``: passed through `__()` but no such key exists, so the English text is returned.
- `(DataCheck)`: the `DataCheck` rule above applies.

Status codes: every helper defaults to **200, also for POST**. 201 / 202 only where the code passes it (shown per route). Some routes return odd codes on success (e.g. 201 on update, 404 with `success:true` in `getProfile`); they are flagged per route.

`data` is usually an Eloquent model / collection / paginator serialised by Laravel: attribute names as in the DB (snake_case), timestamps as ISO-8601 UTC with microseconds (`2024-05-01T09:30:00.000000Z`, no `serializeDate` override exists), `$hidden` attributes removed.

### 3.2 Paginated lists

Most list endpoints read `per_page` from the query (`request()->per_page ?? N`) and call Eloquent `paginate($perPage)` (e.g. `app/Repositories/Core/CoreRepository.php:20-58`). The paginator is put as is into `data`, so the body is Laravel's `LengthAwarePaginator::toArray()` inside the envelope. Page number comes from the `page` query parameter.

- Default `per_page` is **8** for most business / ordinary / admin lists, but **0 for most ERP lists** (and some others). `per_page = 0` means **no pagination**: `data` is a plain JSON array. The default of each route is shown in its Notes column.
- Page URLs contain only `?page=N`: other query parameters are not appended (no `withQueryString()` anywhere).
- `links[].label` for previous / next is translated: en `&laquo; Previous` / `Next &raquo;`, ar `&laquo; السابق` / `التالي &raquo;` (`resources/lang/*/pagination.php`). With many pages Laravel inserts `{url:null, label:"...", active:false}` items.

Example: `GET /api/v1/business/notification?page=1` (default `per_page` 8, 20 rows; item fields shortened):

```json
{
  "success": true,
  "message": "ok",
  "data": {
    "current_page": 1,
    "data": [{ "id": "9d2e…", "user_id": "…", "data": "{…}", "read_at": null, "created_at": "2024-05-01T09:30:00.000000Z" }],
    "first_page_url": "https://host/api/v1/business/notification?page=1",
    "from": 1,
    "last_page": 3,
    "last_page_url": "https://host/api/v1/business/notification?page=3",
    "links": [
      { "url": null, "label": "&laquo; Previous", "active": false },
      { "url": "https://host/api/v1/business/notification?page=1", "label": "1", "active": true },
      { "url": "https://host/api/v1/business/notification?page=2", "label": "2", "active": false },
      { "url": "https://host/api/v1/business/notification?page=3", "label": "3", "active": false },
      { "url": "https://host/api/v1/business/notification?page=2", "label": "Next &raquo;", "active": false }
    ],
    "next_page_url": "https://host/api/v1/business/notification?page=2",
    "path": "https://host/api/v1/business/notification",
    "per_page": 8,
    "prev_page_url": null,
    "to": 8,
    "total": 20
  }
}
```

Exceptions (flagged per route): the chat list builds its own shape without `links` / `path` (`ChatRepository::indexChatWithParticipants`); `GET …/COA/journals` wraps the paginator in a resource collection, so only the item list is returned; `ExcitingExperienceRepo.php:64` calls `paginate()` without a size (model default 15); `CostCenterController` paginates only when `per_page > 0`.

### 3.3 Validation errors (three styles)

Each request class in the tables carries a tag:

| Tag | Used by | Status | Body |
|---|---|---|---|
| `[V400]` | 211 routes: requests extending `App\Http\Requests\BaseRequest` (`BaseRequest.php:50-64`) | **400** | `{"success": false, "message": "<first error of each field, joined with \" \\n \">"}` e.g. `"The phone field is required. \n The code field is required."` |
| `[V422]` | 21 routes: requests extending `FormRequest` directly, and inline `$request->validate()` | 422 | Laravel default `{"message": "The name field is required. (and 1 more error)", "errors": {"name": ["The name field is required."]}}` |
| `[V422E]` | 4 routes: `LessorRequest`, `CodeRequest`, `Authentication\LoginRequest` (business / ordinary login + checkCode) | 422 | `{"errors": {"phone": ["…"]}}` (no `success`, no `message`) |

Rule messages are translated with `resources/lang/{ar,en}/validation.php`. `BaseRequest::withValidator` (:66-109) also checks, for PUT / DELETE requests that set a model class, that route `{id}` exists (`validation.not_found`) and, for DELETE, has no children (`validation.has_children`). Some requests merge route parameters into the validated data in `prepareForValidation` (noted per route).

### 3.4 Other error shapes

| Case | Status | Body |
|---|---|---|
| Missing / invalid / expired JWT on `auth:*` routes (request with `Accept: application/json`) | 401 | `{"message": "Unauthenticated."}` (Laravel `AuthenticationException`). Without the JSON `Accept` header Laravel tries `route('login')`, which does not exist → 500. |
| Controller-level auth errors | 401 | `{success:false, message}` e.g. `frontend.Please request the code again`, `auth.Unauthorized User` |
| Forbidden | 403 | only from controllers: `{success:false, message: backend.User account is deactivated}`. No policies / gates are used. |
| Not found from controllers | 404 | `{success:false, message:"not found data"}` (literal, very common) |
| `findOrFail` / unknown route | 404 | `{"message": "No query results for model [App\\Models\\…] <id>"}` / `{"message": "The route api/v1/x could not be found."}` |
| Wrong HTTP method | 405 | `{"message": "The GET method is not supported for route api/v1/x. Supported methods: POST."}` |
| Validation | 400 / 422 | see §3.3 |
| Caught exceptions | 500 | `{success:false, message:"Some problem please try again"}` (`$this->errorResponse()` default) |
| Uncaught exceptions | 500 | `{"message": "Server Error"}` (with `exception`, `file`, `line`, `trace` when `APP_DEBUG=true`) |

`app/Exceptions/Handler.php:51-58` only special-cases `View [auth.login] not found.` → 401 `{"message":"Unauthorized."}`.

## 4. Ownership decisions

Borderline routes and where they went:

1. **Public business profile** `GET /api/v1/profile/{id?}` → auth (profile), with the other profile routes.
2. **Notifications** (business and ordinary) → auth, as hinted.
3. **Admin user management**, including admin edits of business / ordinary profiles (`admin/business/*`, `admin/userOrdinary/*`, `admin/updateProfileUserOrdinary/{id}`) → auth.
4. **Temp media** (`saveTempMedia`, `deleteTempMedia`) → infra (generic upload).
5. **Cities, languages, exchange rates** (`routes/api/Common/*` except chat) → infra: they are generic CRUD services used by several modules.
6. **Exciting experiences** (business CRUD, admin dictionaries `ExcitingExperiencesSection/*`, `getCategoryWithChild`) → catalog: listing-type content with categories / features like units; not named in any hint.
7. **Unit prices** (`PriceInterfaceSection/showUnitPrice|updateUnitPrice|displayAllUnitsWithPrice|indexUnitPrices`, `unit/updateLongPriceUnit`, `unit/allLongPrices`) → catalog ("prices"). **Price calculation, coupons, offers (incl. admin `getUnitsForBusiness`), deals** → reservations.
8. **Blocked dates** → catalog (hint), although the controller lives in `ReservationSection`.
9. **Banks lookup** (`business/bank`, `admin/bank`, table `banks`) → catalog (CMS "banks").
10. **ERP bank accounts** (`business/ERP/bankAccounts`, table `bank_accounts`) → einvoice-zatca: it is in `ERP/electronicInvoices.php`, its service is in the `ElectronicInvoices` namespace, and it feeds the e-invoice payment methods. The reservations hint "bank accounts" is read as the lessor payout methods (`wayToReceive`), which went to reservations.
11. **`business/taxes`** (`PaymentMethodController@taxes`) → accounting (tax lookup for ERP invoices). **`business/paymentMethod`, `admin/paymentMethod`, `business/reservation/payment-methods`** → reservations.
12. **Ad-hoc Excel closures**: `business/export` → accounting; `business/exportProduct`, `business/importProduct` and the legacy `business/productCategory/*` (same controller as `ERP/Inventory/productCategory`) → warehouse-hr.
13. **HR employee types for admin** (`admin/humanResourcesSection/employeeType/*`) → warehouse-hr with the other HR routes.
14. **Customer list, account statements, payments due to lessor, payments to deliver, terms and conditions** (public + business) → reservations.
15. **Chat** for all three actors → chat. The `/broadcasting/auth` route (not in the route files) also belongs to chat (§6.4).
16. **ZATCA settings**: no route exists (see [einvoice-zatca](einvoice-zatca.md)); the service is internal.

## 5. Routes not to port, and known route bugs

### 5.1 Do not port (`routes/web.php`, `web` middleware, 7 routes)

| Method | Path | What it does | Source |
|---|---|---|---|
| GET | `/` | `welcome` view | `web.php:24` |
| GET | `/export` | downloads `AccountingInvoiceExport` without auth | `web.php:28` |
| GET | `/export-suppliers` | downloads `SuppliersExport` without auth | `web.php:32` |
| GET | `/export3` | template export for a hard-coded user id `9d2e313c-…` | `web.php:36` |
| GET | `/product/get` | `ProductController@getStatistics` (method does not exist) | `web.php:43` |
| GET | `/test-connection` | lists DigitalOcean Spaces buckets with the real credentials | `web.php:49` |
| GET | `/test_vat` | prints a VAT test calculation | `web.php:74` |

Also likely leftovers in `apiBusiness.php` (kept in the owner files and the 505, flagged there; port only if a client uses them): `GET /business/export` (`apiBusiness.php:71`, same export as `web.php` `/export`), `GET /business/exportProduct` (:662, hard-coded `ProductCategoriesExport(10)`), `POST /business/importProduct` (:667, non-envelope response).

### 5.2 Routes whose controller method does not exist (always 500)

These 14 routes have never worked (`BadMethodCallException`), so no client can depend on them. Suggested default: list them as "not implemented" in the new API unless an owner knows the intended behaviour.

| Method | Path | Action | Source |
|---|---|---|---|
| POST | `/api/v1/business/excitingExperience/addCommentToExcitingExperience` | `ExcitingExperienceController@addCommentToExcitingExperience` | `apiBusiness.php:234` |
| GET | `/api/v1/admin/PropertySection/exceptions/create` | `ExceptionController@create` | `apiAdmin.php:73` (resource) |
| GET | `/api/v1/admin/PropertySection/exceptions/{exception}/edit` | `ExceptionController@edit` | `apiAdmin.php:73` (resource) |
| POST | `/api/v1/business/chats` | `ChatController@createChat` | `chat.php:10` |
| GET | `/api/v1/admin/chats` | `ChatController@index` | `chat.php:37` |
| POST | `/api/v1/admin/chats` | `ChatController@createChat` | `chat.php:38` |
| DELETE | `/api/v1/business/ERP/Accounting/COA/account-tree/archive/purge` | `AccountTreeController@purgeSoftDeletedAccounts` | `accounting.php:79` |
| POST | `/api/v1/business/ERP/Accounting/COA/account-tree/archive/restore` | `AccountTreeController@restoreSoftDeletedAccount` | `accounting.php:81` |
| GET | `/api/v1/business/ERP/Accounting/COA/JournalsEasy/{JournalsEasy}` | `JournalsEasyController@show` | `accounting.php:91` (apiResource) |
| DELETE | `/api/v1/business/ERP/Accounting/COA/JournalsEasy/{JournalsEasy}` | `JournalsEasyController@destroy` | `accounting.php:91` (apiResource) |
| DELETE | `/api/v1/business/ERP/Accounting/accountingInvoice/returned/{id}` | `ReturnedInvoicesController@delete` | `accounting.php:145` |
| GET | `/api/v1/business/ERP/Inventory/productBrand/{id}` | `ProductBrandController@show` | `wareHouse.php:53` |
| GET | `/api/v1/business/ERP/Inventory/productUnit/{id}` | `ProductUnitController@show` | `wareHouse.php:71` |
| GET | `/api/v1/business/ERP/Inventory/supplier/{id}` | `SupplierController@show` | `wareHouse.php:89` |

Methods that exist but are empty (200 with an empty body): `DELETE …/COA/journals/{journal}` (`JournalController@destroy`), `GET …/accountingInvoice/returned/{id}` (`ReturnedInvoicesController@show`).

### 5.3 Shadowed routes (registered after a matching `{id}` route)

Laravel matches routes in registration order, so these requests are handled by the earlier route:

| Route | Handled by | Source |
|---|---|---|
| `GET /api/v1/business/excitingExperience/configData` | `GET …/excitingExperience/{id}` (`showExcitingExperience`) | `apiBusiness.php:242` vs :236 |
| `GET /api/v1/business/ERP/Inventory/product/details` | `GET …/product/{id}` (`show`) | `wareHouse.php:111` vs :105 |
| `GET /api/v1/business/ERP/electronicInvoices/payment-methods` | `GET …/electronicInvoices/{id}` (`show`) | `electronicInvoices.php:30` vs :21 |
| `GET /api/v1/business/ERP/electronicInvoices/payment-details` (no id) | `GET …/electronicInvoices/{id}` | `electronicInvoices.php:24` vs :21 |

### 5.4 Other route-definition bugs (keep as they are; flagged per route)

- Wrong verbs: `DELETE /business/getDeletedAccounts` is a list. State changes on GET: `business/reservation/accept/{id}`, `admin/Business/restore/{id}`, `admin/Ordinaries/restore/{id}`, `*/notification/readAll`, `business/notification/makeRead`, `ordinaries/notification/read/{id}`, `business|ordinaries/logout`. POST used for delete: `business/deleteBlockedDate/{id}`, `business/deleteTempMedia`, `PriceInterfaceSection/deleteCoupons`, `PriceInterfaceSection/deleteOffers`, `ordinaries/notification/delete`. POST used for update on many `update/{id}` routes (admin dictionaries, contracts, coupons, offers, deals, unit prices). GET with a body-validating request: `ERP/electronicInvoices/payment-details/{id?}`.
- Missing middleware: `POST /ordinaries/coupon/checkAvailable` has no auth and no `localization`; most `api.php` routes and all `public/*` Common routes have no `localization`. `POST /admin/login-as` is outside the admin group but checks the admin token itself.
- `GET /api/v1/business/translatedConfig` is defined in `api.php` (public) although it looks like a business route.
- Unused path parameters: `{status}` in `admin/PropertySection/Category/{id}/{status}`, `humanResourcesSection/employee/delete/{id}/{status}`, `employeeType/delete/{id}/{status}`; `{perPage?}` in `showCouponsForBusiness/{perPage?}` (the query `per_page` is used). `indexOffers/{perPage?}` does use its path parameter.
- Behaviour bugs worth knowing (details in the owner files): both self-service `stopAccount` routes pass `null` to a `string` parameter (TypeError → 500); `public/languages_translations/active` without `per_page` → 500; `ChatService::getChatIfo` ignores the chat id; `updateReadStatus` marks messages of all chats as read; journals are not scoped to the user; ZATCA submission and e-invoice payment journal are stubs.

## 6. Cross-cutting behaviour

### 6.1 Scheduled tasks (`app/Console/Kernel.php:12-18`)

| When | What |
|---|---|
| daily 01:00 | `ExchangeRate::updateExchangeRates('SAR')` (`app/Models/Common/ExchangeRate.php:39`): GET `https://api.fastforex.io/fetch-all?from=SAR&api_key=demo`, upsert `exchange_rates` (`base_currency`, `target_currency`, `rate`, `rate_updated_at`, `auto_update=true`). |
| every 6 hours | `offers` with `status='active'` and (`to < now` or `remaining_usage >= num_usage`) → `status='inactive'` (`TableRowScheduler` + `RowCondition::offer` + `RowOperation::offer`, through `RowOperationJob`). |
| every 6 hours | `coupons`, same rule → `status='inactive'`. |
| twice daily (01:00, 13:00) | `reservations` with `status='payment_pending'` created more than 24 h ago → `CancelReservation::cancelReservations(['reservation_id' => id])` (frees units, notifications). |

`routes/console.php` only declares broadcast channels (see §6.4). Artisan commands in `app/Console/Commands` are developer tools (`app:trans` re-runs translation for all units, properties, locations, reviews and banners; others generate code or fix unique ids).

### 6.2 Queued jobs

The default queue connection is **`sync`** (`config/queue.php:16`): unless `QUEUE_CONNECTION` is set, jobs run inside the HTTP request.

| Job | Dispatched by | Does |
|---|---|---|
| `RowOperationJob` | scheduler | applies `RowOperation::<offer|coupon|reservation>` to each id |
| `Common\MainTranslationProcess` | translation observers, `app:trans` | fans out to the two jobs below (§6.6) |
| `Common\SubTranslationProcess` | MainTranslationProcess | translates a whole lookup table into `temp_data` |
| `Common\SubTranslationContentProcess` | MainTranslationProcess | translates one content row into a JSON file |
| `AccountingInvoiceImportJob` | `AccountingInvoiceImport` (purchase-invoice Excel import) | creates `accounting_invoices` rows; uses `Auth::id()` (null on a real worker) |
| `StoreAccountStatementsJob` | nobody (dispatch commented out in `ReservationRepo.php:69`; the work is done inline) | lessor account statements for a reservation |

### 6.3 Events and listeners (`app/Providers/EventServiceProvider.php`)

| Event | Listener(s) | Effect |
|---|---|---|
| `ERP\Accounting\ProductCountUpdated` (dispatched by `ProductInvoiceRepo` and `ElectronicInvoiceRepo::saveDataItems`) | `UpdateProductCountListener` | context `update_product_count`: PURCHASE → `products.count += n`; SELLING / RETURNED → `-= n` (skipped if it would go negative) |
| same | `UpdateInvoiceFiledListener` | context `update_invoice_field`: writes `total_discount`, `total_taxable`, `total_VAT`, `total_balance`, `remaining_balance` on the purchase invoice |
| `ElectronicInvoiceCreated` | `InvoiceEventListener` → `InvoiceCreationProcessor` | never fired (dispatch commented out) |
| `ElectronicInvoicePaid` (e-invoice `pay`) | `InvoiceEventListener` → `InvoicePaymentProcessor::process()` | **empty method**: no receipt voucher / journal is created |
| `Registered` | `SendEmailVerificationNotification` | Laravel default, never fired |

Listeners are synchronous. **No automatic journal entries exist** in the old code; journals are created only by `POST …/COA/journals`.

### 6.4 Broadcasting (realtime)

- Driver from `BROADCAST_DRIVER` (default `null`; a `pusher` connection is configured in `config/broadcasting.php`).
- `Broadcast::routes()` (`app/Providers/BroadcastServiceProvider.php:15`) registers `GET|POST /broadcasting/auth` with the `web` middleware and the default `web` guard, so JWT users are not resolved there; private-channel auth for app clients most likely fails (403) in the old system.
- Channel rules (`routes/channels.php`): `App.Models.User.{id}` (int compare, unusable with UUIDs), `user.{id}` (user id must equal `{id}`), `conversation.{chat_id}` → **true for any authenticated user**. `routes/console.php` redeclares `conversation.{conversationId}` with a participant check and `private_user.{id}`, but that file is only loaded for Artisan, not for HTTP.
- Events (all on private channels, so the Pusher channel names start with `private-`). Without `broadcastAs` the event name is the class name.

| Event class | Channel | Event name | Payload | Fired by |
|---|---|---|---|---|
| `App\Events\Common\RealTime\MessageSent` (now) | `private-conversation.{chat_id}` | `App\Events\Common\RealTime\MessageSent` | `{message: <Message model>, conversation_id}` | `chats/send`, ordinary `POST chats` (first message) |
| `App\Events\Common\RealTime\MessageRead` (now) | `private-conversation.{chat_id}` | class name | `{conversation_id, ids, read_at, read_messages_count}` | `chats/{chat_id}/read`, `updateReadStatus`, `GET chats/{id}` |
| `App\Events\Common\RealTime\TypingStatusUpdated` (now) | `private-conversation.{chat_id}` | class name | `{user_id, is_typing, conversation_id}` | `chats/typing` |
| `App\Events\Common\RealTime\UserConnectionStatusUpdated` (queued) | `private-conversation.{id}` | class name | `{user_id, is_connected}` | never fired |
| `App\Events\GeneralEvent` (now) | `private-user.{userId}` | `generalEvent` | public props `{message, userId}`; `message` is `{title, body, user_id, user_type}` or the stored notification `{data:{title, body, user_id, user_type}, target_id, type}` | new reservation (to lessor), reservation accepted (to tenant), unit accepted / refused by admin (to owner), cancellations (`CancelReservation`, `WithUCancellationInvoiceHandler`) |

In-app notifications: `NotificationRepo::buildMessage` (`app/Repositories/NotificationRepo.php:19-45`) stores a `notifications` row (`data` = JSON above, `user_id`, `user_type`); `type` is `Unit`, `Reservation` or `Property` (`app/Constance/TypeNotification.php`). Titles / bodies are hard-coded Arabic (e.g. "حجز جديد"). There is no push (FCM) provider. The email OTP uses `Mail` + `SendCodeMail`. There is no SMS provider (OTP codes are hard-coded `0000` / `1111`).

### 6.5 Observers (`app/Providers/AppServiceProvider.php:55-57`, `app/Providers/ObserverServiceProvider.php`)

| Model | Observer | On | Effect |
|---|---|---|---|
| `Property` | `App\Observers\PropertyObserver` | deleted | deletes the units' deals, favorites, reviews, reservations, complaints, then the units |
| `User` (business) | `UserObserver` | deleted | deletes the user's comments and reservations |
| `UserOrdinary` | `UserOrdinaryObserver` | deleted | deletes reservations, related business rows, favorites, chat participants |
| `AccountingInvoice` | `ERP\Accounting\InvoiceObserver` | deleted | deletes bill payments, detaches products |
| `CostCenter` | `ERP\Accounting\CostCenterObserver` | deleted | sets `account_tree_journal.cost_center_id` to null |
| `UnitsChats` | `Unit\UnitsChatsObservers` | created | copies `from` / `to` from the linked price snapshot |
| `City`, `UnitType`, `UnitCategory`, `AllFeature`, `UnitMainInfo`, `Page` | translation observers | created / updated / deleted | `MainTranslationProcess(model, 'constants')` |
| `Unit`, `Property`, `PropertyLocation`, `UnitReview`, `Banner` | translation observers | created / updated | `MainTranslationProcess(model, 'content')` |
| `Footer`, `Group`, `Item`, `Menu` | translation observers | created / updated / deleted | `MainTranslationProcess(model, 'content')` |

`FinancialBondObserver` (creates a journal for a bond) exists but is **not registered**.

### 6.6 Auto-translation flow

1. A translation observer dispatches `MainTranslationProcess($model, $type)` (`app/Jobs/Common/MainTranslationProcess.php`).
2. It loads the active target languages (`languages_translations.status = 1`, managed by the infra language routes) and the model's static `$langAdaptable` attribute list (e.g. `Unit::$langAdaptable` = `description`, `house_rules`, …), and splits the languages into chunks of 5.
3. Type `constants` (lookup tables): `SubTranslationProcess` translates **all rows** of the table and stores, per language, one `temp_data` row with key `<PluralClassName>.<lang>` (e.g. `UnitCategories.en`) holding the translated rows (old row replaced).
4. Type `content` (single rows): `SubTranslationContentProcess` translates the row's attributes (base64 values are decoded first) and writes them into a JSON file on the default disk (`translate_file_path`, e.g. `trans_<uniqid>.json`) under the key `<id>_<lang>`; the path is saved on the model.
5. Translator: `stichoza/google-translate-php` (unofficial Google Translate endpoint), see `app/Traits/TranslateSystemTrait.php`.
6. Reading: models expose `translated_data` (`readJsonObjectCached`: cache key `<id>_<locale>`, 100 s); `GET /translatedConfig` reads `temp_data` with a DB fallback.
7. Bug: both sub-jobs loop over **all** languages instead of their chunk, so every chunk job translates everything again.

Because the queue is `sync` by default, the translation (HTTP calls to Google) runs inside the request that saved the model.

### 6.7 Storage

Uploaded images and videos go to the `do_spaces` disk (DigitalOcean Spaces, S3 compatible) through `app/Traits/ImagesTrait.php`: JPEG / PNG are converted to WebP (quality 75) as `<name>_compressed_<YmdHis>.webp`; the stored value is the relative path, not a full URL. Translation JSON files use the default disk (`FILESYSTEM_DISK`, default `local`).

## 7. Table columns in the owner files

| Column | Meaning |
|---|---|
| Method | HTTP method (`PUT\|PATCH` for resource updates) |
| Path | full path |
| Actor + middleware | `business` / `ordinary` / `admin` / `public`, the guard, and `localization` if present |
| Controller@method | old action (`Closure` for inline routes) |
| Request | FormRequest class with its validation style tag (§3.3), `inline validation`, or `none` |
| Status | success status(es); `500` for broken routes |
| Success message | as in §3.1 |
| Notes | default `per_page`, side effects, events, oddities, then the error responses found in the controller (`status message`) |
| Source | route file:line |
