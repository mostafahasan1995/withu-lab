# auth: route inventory

48 routes (`api/api.php` 1, `api/apiBusiness.php` 13, `api/apiOrdinaries.php` 19, `api/apiAdmin.php` 15). See [README](README.md) for conventions, guards and how to read this table.

No employee login route exists: the `api_employees` guard is configured in `config/auth.php` but no route uses it. Nothing in the old API registers users other than the OTP / email flows below.

## Public business profile (1)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/profile/{id?}` | public (no `localization`) | `BusinessController@getProfile` | none | 404 / 200 | key `backend.ok` | With `{id}`: user + `reviews.userOrdinary(id,username,company_name,image)` (reviews newest first), phone hidden; a deactivated account (`deleted_at` set) is unknown; the private fields are null (`email`, `identity_residence`, `identity_type`, `tax_number`, `commercial_registration_no`, `national_address_*`); unknown id → `success:true`, `data:{user:null}` with **status 404**. Without `{id}`: current user. `data` = `{user, review_count, average_rating}`. `user.response_rate` (0-100) and `user.response_time` (`within_hour` ≤ 1 h, `within_few_hours` ≤ 6 h, `within_day` ≤ 24 h, `more_than_day`): how fast the host answers guests in chat, from the host's chats of the last 90 days (see `showUnitById`); both null with fewer than 3 such chats. Public route without auth: calling it without `{id}` → `Auth::id()` null → 500. | api/api.php:56 |

## Business login (phone OTP) (2)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/login` | public + localization | `BusinessController@login` | LessorRequest [V422E] | 200 | key `backend.Verification code sent successfully` | OTP code is hard-coded `0000` (random code commented out); no SMS is sent. Phone normalised by `checkPhoneNumber` (`05…`/`5…` → `9665…`, else 400). Creates the `users` row on first login (before verification). Old code for the phone deleted first. `data` = normalised phone string. Soft-deleted user → 403. Errors: 403 key `backend.User account is deactivated`; 500 key `backend.Some problem please try again`; 400 key `backend.incorrect number`. | api/apiBusiness.php:65 |
| POST | `/api/v1/business/checkCode` | public + localization | `BusinessController@checkCode` | CodeRequest [V422E] | 202 | key `frontend.Logged in successfully` | Shares `verification_codes` table with ordinaries (keyed by phone). Creates user if missing. `data` = user + `access_token`, `token_type:"bearer"`, `expires_in` (JWT TTL in minutes). Code row deleted after success. Errors: 401 key `frontend.Please request the code again`; 401 key `auth.Unauthorized`. | api/apiBusiness.php:66 |

## Business profile and account (8)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/updateProfileBusiness` | business (`auth:api`) + localization | `BusinessController@updateProfileBusiness` | updateProfileRequest [V400] | 200 | key `backend.Update data profile successfully` | Multipart: `image`, `logo`, `seal` stored under `Business/Profile`, `Business/Logo`, `Business/Seal` (old file replaced). When called by an admin with `status_by_admin = "1"` the user is soft-deleted, then updated. `data` = user. Errors: 404 key `backend.User not found`; 400 key `backend.Some problem please try again`. | api/apiBusiness.php:81 |
| GET | `/api/v1/business/profile/{id?}` | business (`auth:api`) + localization | `BusinessController@getProfile` | none | 404 / 200 | key `backend.ok` | With `{id}`: user + `reviews.userOrdinary(id,username,company_name,image)`, phone hidden; unknown id → `success:true`, `data:{user:null}` with **status 404**. Without `{id}`: current user. `data` = `{user, review_count, average_rating}`. | api/apiBusiness.php:82 |
| POST | `/api/v1/business/sendConfirmPhone` | business (`auth:api`) + localization | `BusinessController@confirmPhoneUpdate` | ChangePhoneRequest [V400] | 200 | key `auth.send code for update phone` | `current_phone` must equal the user phone (400). Confirmation code hard-coded `1111`, stored in `phone_confirmations` (`user_type` = business model); previous one deleted. No SMS. `data` = the confirmation row. Errors: 400 key `backend.incorrect number`; 500 "Some problem please try again". | api/apiBusiness.php:83 |
| POST | `/api/v1/business/updatePhone` | business (`auth:api`) + localization | `BusinessController@updatePhone` | UpdatePhoneRequest [V400] | 200 | key `backend.Update data successfully` (DataCheck) | Looks up `phone_confirmations` by `confirmation_code` + user; unknown code → PHP Error (`->new_phone` on null) → 500. Sets the new phone, deletes the confirmation. `data` = user. Errors: 500 "Some problem please try again". | api/apiBusiness.php:84 |
| DELETE | `/api/v1/business/stopAccount` | business (`auth:api`) + localization | `BusinessController@softDeleteUser` | none | 200 | key `backend.stop account` (DataCheck) | Soft-deletes the user and its Sanctum `tokens()`. `UserObserver::deleted` also deletes the user's comments and reservations. **Likely always 500**: controller passes `null` to `ProfileBusinessService::deleteUser(string $userId)` (TypeError, not caught by `catch (\Exception)`). Errors: 500 "Some problem please try again". | api/apiBusiness.php:85 |
| DELETE | `/api/v1/business/getDeletedAccounts` | business (`auth:api`) + localization | `BusinessController@getDeletedAccounts` | none | 200 | "ok" | `per_page` default 8. Paginated list of ALL soft-deleted business users (not scoped). **Verb bug**: a list endpoint registered as DELETE. Any business user can list all deleted business accounts. Keep as is. | api/apiBusiness.php:86 |
| GET | `/api/v1/business/logout` | business (`auth:api`) + localization | `BusinessController@logout` | none | 200 | "logout" | `Auth::logout()` blacklists the JWT. `data:null`. `fileTranslate: auth` is ignored (message is the literal "logout"). | api/apiBusiness.php:87 |
| GET | `/api/v1/business/info_token` | business (`auth:api`) + localization | `TokenController@showTokenBusinessCreationDate` | none | 200 | key `backend.ok` (DataCheck) | `data` = `{create_token: <JWT iat as Y-m-d H:i:s>, phone}`. | api/apiBusiness.php:90 |

## Notifications (8)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/notification` | business (`auth:api`) + localization | `NotificationController@index` | none | 200 | "ok" | `per_page` default 8. Current user's notifications (`notifications` table, filtered by `user_id`). | api/apiBusiness.php:577 |
| GET | `/api/v1/business/notification/readAll` | business (`auth:api`) + localization | `NotificationController@readAll` | none | 200 | "ok" | Sets `read_at` on all unread notifications of the user. `data:true`. | api/apiBusiness.php:579 |
| GET | `/api/v1/business/notification/makeRead` | business (`auth:api`) + localization | `NotificationController@makeReadForFlutter` | none | 200 | "ok" | `per_page` default 8. Marks unread as read, then returns the paginated list. | api/apiBusiness.php:580 |
| GET | `/api/v1/ordinaries/notification` | ordinary (`auth:api_ord`) + localization | `NotificationController@index` | none | 200 | "ok" | `per_page` default 8. Current user's notifications (`notifications` table, filtered by `user_id`). | api/apiOrdinaries.php:161 |
| GET | `/api/v1/ordinaries/notification/readAll` | ordinary (`auth:api_ord`) + localization | `NotificationController@readAll` | none | 200 | "ok" | Sets `read_at` on all unread notifications of the user. `data:true`. | api/apiOrdinaries.php:163 |
| GET | `/api/v1/ordinaries/notification/read/{id}` | ordinary (`auth:api_ord`) + localization | `NotificationController@readOne` | none | 200 | "ok" | Marks one as read, returns it. | api/apiOrdinaries.php:165 |
| POST | `/api/v1/ordinaries/notification/delete` | ordinary (`auth:api_ord`) + localization | `NotificationController@delete` | DeleteNotificationsRequest [V400] | 200 | "ok" | Body: list of ids; deletes the user's notifications, returns the deleted rows. | api/apiOrdinaries.php:167 |
| GET | `/api/v1/ordinaries/notification/show/{id}` | ordinary (`auth:api_ord`) + localization | `NotificationController@show` | none | 200 | "ok" |  | api/apiOrdinaries.php:169 |

## Ordinary login (phone OTP, email OTP, password) (6)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/ordinaries/login` | public + localization | `UserController@login` | LoginRequest [V422E] | 200 | key `backend.Verification code sent successfully` | OTP code hard-coded `0000`; no SMS. Phone is NOT normalised here (`checkPhoneNumber` commented out). Creates the `user_ordinaries` row on first login. `data` = `{phone}`. Soft-deleted → 403. Errors: 403 key `backend.User account is deactivated`; 500 key `backend.Some problem please try again`; 400 key `backend.incorrect number`. | api/apiOrdinaries.php:19 |
| POST | `/api/v1/ordinaries/checkCode` | public + localization | `UserController@checkCode` | CodeRequest [V422E] | 202 | key `frontend.Logged in successfully` | Same flow as business `checkCode` but for `UserOrdinary`; phone not normalised. `data` = user + token fields. Errors: 401 key `frontend.Please request the code again`; 401 key `auth.Unauthorized`. | api/apiOrdinaries.php:20 |
| POST | `/api/v1/ordinaries/loginWithEmail` | public + localization | `UserController@loginWithEmail` | LoginEmailRequest [V400] | 202 | key `auth.send code ok` | Random 4-digit code, expires in 3 min, stored on the `user_ordinaries` row (`code`, `code_expires_at`, `status:"inactive"`); emailed with `SendCodeMail`. New email → creates user. Active user with that email → 409. Errors: 409 key `auth.the email is found before`; 400 key `auth.try again`; 500 key `auth.try again`. | api/apiOrdinaries.php:21 |
| POST | `/api/v1/ordinaries/checkCodeEmail` | public + localization | `UserController@checkCodeEmail` | CheckCodeEmailRequest [V400] | 200 | key `auth.correct code` | Finds the user by `code` only (not by email). `data` = `{code}`. Errors: 400 key `auth.not found code`; 400 key `auth.Verification code has expired`; 500 "Some problem please try again". | api/apiOrdinaries.php:22 |
| POST | `/api/v1/ordinaries/saveLoginPassword` | public + localization | `UserController@saveLoginPassword` | savePasswordLoginRequest [V400] | 200 | key `backend.operation completed successfully` | Sets password (hashed) and `status:"active"` for the email, returns user + token. Unknown email → 500. No check that the code was verified. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:23 |
| POST | `/api/v1/ordinaries/loginOldEmail` | public + localization | `UserController@loginOldEmail` | LoginOldEmailRequest [V400] | 202 | key `frontend.Logged in successfully` | Email + password login. `data` = user + token fields. Errors: 401 key `auth.incorrect password`. | api/apiOrdinaries.php:24 |

## Ordinary profile and account (8)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/ordinaries/updateProfileUserOrdinary` | ordinary (`auth:api_ord`) + localization | `UserController@updateProfileUser` | UpdateProfileRequest [V400] | 200 | "Update data successfully" | Without `{id}` updates the current ordinary user; admin routes pass `{id}`. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:38 |
| GET | `/api/v1/ordinaries/showProfileUserOrdinary` | ordinary (`auth:api_ord`) + localization | `UserController@showProfileUserOrdinary` | none | 200 | "Data displayed successfully" | Without `{id}` returns the current user. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:40 |
| DELETE | `/api/v1/ordinaries/stopAccount` | ordinary (`auth:api_ord`) + localization | `UserController@softDeleteUser` | none | 200 | "stop account" | `UserOrdinaryObserver::deleted` also deletes reservations, related business rows, favorites and chat participants. **Likely always 500**: controller passes `null` to `ProfileOrdinaryService::deleteUser(string)` (TypeError). Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:42 |
| POST | `/api/v1/ordinaries/sendConfirmPhone` | ordinary (`auth:api_ord`) + localization | `UserController@confirmPhoneUpdate` | ChangePhoneRequest [V400] | 200 | key `auth.send code for update phone` | Code hard-coded `1111` in `phone_confirmations`; no SMS. Errors: 400 key `backend.incorrect number`; 500 "Some problem please try again". | api/apiOrdinaries.php:44 |
| POST | `/api/v1/ordinaries/updatePhoneNumber` | ordinary (`auth:api_ord`) + localization | `UserController@updatePhone` | UpdatePhoneRequest [V400] | 200 | key `backend.Update data successfully` (DataCheck) | Unknown code → 500 (Error on null). Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:46 |
| POST | `/api/v1/ordinaries/updatePassword` | ordinary (`auth:api_ord`) + localization | `UserController@updatePassword` | UpdatePasswordRequest [V400] | 200 | key `backend.Update data successfully` (DataCheck) | Old password checked unless the user has no password yet; sets `last_update_password`. Errors: 400 key `passwords.incorrect password`; 500 "Some problem please try again". | api/apiOrdinaries.php:48 |
| GET | `/api/v1/ordinaries/logout` | ordinary (`auth:api_ord`) + localization | `UserController@logout` | none | 200 | "logout" | Blacklists the JWT. Literal "logout". | api/apiOrdinaries.php:50 |
| GET | `/api/v1/ordinaries/info_token` | ordinary (`auth:api_ord`) + localization | `TokenController@showTokenCreationDate` | none | 200 | key `backend.ok` (DataCheck) | `data` = `{create_token, last_update_password, phone}`. | api/apiOrdinaries.php:112 |

## Admin login and log in as user (2)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/admin/login` | public + localization | `AdminController@login` | LoginRequest [V400] | 200 | key `backend.operation completed successfully` | `email` + `password` via `api_admin` guard. `data` = admin + `token`, `access_token`, `token_type`, `expires_in`. On exception the 500 message is the PHP trace array. Errors: 401 key `auth.Unauthorized User`; 500 `$ex->getTrace()`. | api/apiAdmin.php:48 |
| POST | `/api/v1/admin/login-as` | public + localization | `AdminController@loginAsUser` | inline validation [V422] | 200 | key `backend.operation completed successfully` | Route is outside the auth group but the method checks `Auth::guard('api_admin')->user()` (admin bearer token required, else 401 `auth.Unauthorized User`). Validates `userId` exists in `users` (business only). Returns that business user + a fresh JWT. Errors: 401 key `auth.Unauthorized User`. | api/apiAdmin.php:49 |

## Admin user management (13)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/admin/Business/getDeletedAccounts` | admin (`auth:api_admin`) + localization | `BusinessController@getDeletedAccounts` | none | 200 | "ok" | `per_page` default 8. Paginated list of ALL soft-deleted business users (not scoped). | api/apiAdmin.php:375 |
| GET | `/api/v1/admin/Business/restore/{id}` | admin (`auth:api_admin`) + localization | `BusinessController@restoreDeletedAccounts` | none | 200 | "ok" | Restores a soft-deleted business user; unknown id → 500 (`restore()` on null). `data` = user. | api/apiAdmin.php:377 |
| GET | `/api/v1/admin/Business/all` | admin (`auth:api_admin`) + localization | `BusinessController@getAllUserBusiness` | none | 200 | "ok" | `per_page` default 8. Filter `search`. Paginated business users. Errors: 500 "Some problem please try again". | api/apiAdmin.php:379 |
| DELETE | `/api/v1/admin/Business/stopAccount/{id}` | admin (`auth:api_admin`) + localization | `BusinessController@softDeleteUser` | none | 200 | key `backend.stop account` (DataCheck) | Soft-deletes the user and its Sanctum `tokens()`. `UserObserver::deleted` also deletes the user's comments and reservations. Errors: 500 "Some problem please try again". | api/apiAdmin.php:381 |
| GET | `/api/v1/admin/Ordinaries/getDeletedAccounts` | admin (`auth:api_admin`) + localization | `UserController@getDeletedAccounts` | none | 200 | "ok" | `per_page` default 8. Paginated soft-deleted ordinary users. | api/apiAdmin.php:391 |
| GET | `/api/v1/admin/Ordinaries/restore/{id}` | admin (`auth:api_admin`) + localization | `UserController@restoreDeletedAccounts` | none | 200 | "ok" | Restores a soft-deleted ordinary user. | api/apiAdmin.php:393 |
| GET | `/api/v1/admin/Ordinaries/all` | admin (`auth:api_admin`) + localization | `UserController@getAllUserOrdinary` | none | 200 | "ok" | `per_page` default 8. Filter `search`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:395 |
| DELETE | `/api/v1/admin/Ordinaries/stopAccount/{id}` | admin (`auth:api_admin`) + localization | `UserController@softDeleteUser` | none | 200 | "stop account" | `UserOrdinaryObserver::deleted` also deletes reservations, related business rows, favorites and chat participants. Errors: 500 "Some problem please try again". | api/apiAdmin.php:397 |
| POST | `/api/v1/admin/updateProfileUserOrdinary/{id}` | admin (`auth:api_admin`) + localization | `UserController@updateProfileUser` | UpdateProfileRequest [V400] | 200 | "Update data successfully" | Without `{id}` updates the current ordinary user; admin routes pass `{id}`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:406 |
| GET | `/api/v1/admin/business/profile/{id?}` | admin (`auth:api_admin`) + localization | `BusinessController@getProfile` | none | 404 / 200 | key `backend.ok` | With `{id}`: user + `reviews.userOrdinary(id,username,company_name,image)`, phone hidden; unknown id → `success:true`, `data:{user:null}` with **status 404**. Without `{id}`: current user. `data` = `{user, review_count, average_rating}`. | api/apiAdmin.php:441 |
| POST | `/api/v1/admin/business/updateProfile/{id}` | admin (`auth:api_admin`) + localization | `BusinessController@updateProfileBusiness` | updateProfileRequest [V400] | 200 | key `backend.Update data profile successfully` | Multipart: `image`, `logo`, `seal` stored under `Business/Profile`, `Business/Logo`, `Business/Seal` (old file replaced). When called by an admin with `status_by_admin = "1"` the user is soft-deleted, then updated. `data` = user. Errors: 404 key `backend.User not found`; 400 key `backend.Some problem please try again`. | api/apiAdmin.php:443 |
| GET | `/api/v1/admin/userOrdinary/profile/{id?}` | admin (`auth:api_admin`) + localization | `UserController@showProfileUserOrdinary` | none | 200 | "Data displayed successfully" | Without `{id}` returns the current user. Errors: 500 "Some problem please try again". | api/apiAdmin.php:454 |
| POST | `/api/v1/admin/userOrdinary/updateProfile/{id}` | admin (`auth:api_admin`) + localization | `UserController@updateProfileUser` | UpdateProfileRequest [V400] | 200 | "Update data successfully" | Without `{id}` updates the current ordinary user; admin routes pass `{id}`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:456 |

## New routes in the rewrite (3)

Not in the old API: the employee login (the rewrite adds employee permissions) and the web provider sign-up (in one call, or the profile after the login).

| Method | Path | Actor + middleware | Request | Status | Success message | Notes |
|---|---|---|---|---|---|---|
| POST | `/api/v1/employees/login` | public | `employee_name`, `password` [V400] | 200 | key `operation completed successfully` | Looks up `employees.employee_name` (unique) and checks the bcrypt `password`. `data` = employee (no password) + `access_token`, `token_type`, `expires_in`. The token only opens routes that accept employees (`@BusinessOrEmployeeAuth()` + `@RequirePermission('<name>')`). Errors: 401 key `Unauthorized User`. |
| POST | `/api/v1/business/register` | public + localization | `phone`, `code`, `username`, `company_name`, `email`, `city_id`, `commercial_registration_no` (optional) [V422] | 201 | key `auth.registered` | Web "service provider" sign-up; a provider is a business account (`users`). The code is the one `business/login` sent and is checked like `business/checkCode` (wrong / expired / locked → 401 `Please request the code again`). Then saves `username` (full name), `company_name` (establishment), `email`, `city_id` (a city of `public/cities`) and `commercial_registration_no`, and answers like `checkCode`: `data` = user + `access_token`, `token_type`, `expires_in`; the code is used up. The account works at once. Errors (the code stays usable): 409 key `auth.account_exists` when the phone's account already has any of these fields (nothing is changed; the client should send the user to the login); 422 `unique` for an `email` or `commercial_registration_no` another business account has (the profile page's rule), 422 `exists` for an unknown `city_id`; 403 for a deactivated account. |
| POST | `/api/v1/business/register/profile` | business (`auth:api`) + localization | `username`, `company_name`, `email`, `city_id`, `commercial_registration_no` (optional) [V422] | 200 | key `auth.registered` | Web sign-up "code first, then profile": the account logged in with `business/login` + `business/checkCode` (the first login makes a phone-only account) and saves the same profile as `business/register`, with the same rules: 422 `required` / `email` / `uuid` per field, 422 `unique` for an `email` or `commercial_registration_no` another business account has, 422 `exists` for an unknown `city_id`. `data` = the account (no new token). Errors: 409 key `auth.profile_exists` ("This business account already has its details.") when the account already has any of these fields (nothing is changed); 401 without a business token. |

## Changes for the web account settings pages

Additive; old clients keep working.

- `POST business/sendConfirmPhone`: the business `new_phone` is normalised like `business/login` (`05…` / `5…` / `9665…` → `9665…`), so the new phone can log in; any other number is 400 `incorrect your number phone`. Ordinary accounts are unchanged.
- `POST business/updateProfileBusiness` (and the admin `business/updateProfile/{id}`): `image`, `logo` and `seal` must be images (jpeg, png, bmp, gif, svg, webp); anything else is 400 "The `<field>` must be an image." and the stored file is kept.
- `POST business/updateProfileBusiness` (and admin `business/updateProfile/{id}`): `national_address_building_num` must be exactly 4 digits and `national_address_postal_code` exactly 5 digits (400 "The … format is invalid."); an empty value clears the field.

## Changes for the web provider sign-up

Additive; old clients (the apps) keep working.

- New `POST business/register` (above). `business/login` and `business/checkCode` are unchanged.
- New `POST business/register/profile` (above, business token): the same profile saved after the login, for the web flow that checks the code first (`business/checkCode`) and asks for the profile only when the account has none. `business/register` keeps working.
- New nullable column `users.city_id` (→ `cities`), filled by the sign-up; the business user JSON now also has `city_id`.

## Changes for the web user dashboard

Additive; old clients (the mobile app included) keep working.

- `POST ordinaries/updatePassword`: `old_password` may be left out or empty when the account has no password yet (an account that signed up by phone). An account with a password still gets 400 `Incorrect password.` when it is missing, empty or wrong.
- `GET ordinaries/showProfileUserOrdinary` (and the admin `userOrdinary/profile/{id}`): new `last_update_password_at`, the ISO date of the last password change (`null` when never set), next to the old human-readable `last_update_password`.

## Changes for the QA fixes (2026-12-13, owner-approved)

- `POST ordinaries/login` and `ordinaries/checkCode` take a Saudi mobile only, like the business routes: `05…`, `5…` or `9665…` (a leading `+` is dropped), normalised to `9665…`; anything else is 400 `incorrect your number phone` (login) or 401 `Please request the code again` (checkCode). `data.phone` of `ordinaries/login` is the normalised phone. An account saved before under another form of the same number (`05…`, `5…`, `+9665…`) is found, so the web and the app share one account; new accounts are saved as `9665…`. No data migration.
- `POST business/login` and `ordinaries/login`: a new code for the same phone less than 60 seconds after the last one is refused with 429 `auth.code_resend_wait` ("Please wait a minute before asking for a new code."). A used code (a successful `checkCode`) does not count.
