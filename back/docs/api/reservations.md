# reservations: route inventory

77 routes (`api/api.php` 3, `api/apiBusiness.php` 53, `api/apiOrdinaries.php` 12, `api/apiAdmin.php` 9). See [README](README.md) for conventions, guards and how to read this table.

## Terms and conditions (3)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/terms/{businessId}` | public (no `localization`) | `TermsConditionsUserController@show` | none | 200 | "ok" | Business: own terms; public route: terms of `{businessId}`. No try/catch. | api/api.php:68 |
| POST | `/api/v1/business/terms` | business (`auth:api`) + localization | `TermsConditionsUserController@store` | TermsConditionsUserRequest [V400] | 201 | "Data created successfully" | Upserts the business user's terms and conditions. Errors: 500 "Some problem please try again". | api/apiBusiness.php:444 |
| GET | `/api/v1/business/terms` | business (`auth:api`) + localization | `TermsConditionsUserController@show` | none | 200 | "ok" | Business: own terms; public route: terms of `{businessId}`. No try/catch. | api/apiBusiness.php:446 |

## Price calculation and availability (public) (2)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/reservation/getOverlappingDaysWithHours` | public (no `localization`) | `ReservationController@getOverlappingDaysWithHours` | BookingDatesRequest [V400] | 200 | "Data displayed successfully" | `BookingDatesRequest` (`unit_ids`, start/end dates): reserved / blocked days and hours of the units in the range. Public, no `localization`. Errors: 500 "Some problem please try again". | api/api.php:75 |
| POST | `/api/v1/reservation/CalculateTheReservationPrice` | public (no `localization`) | `ReservationController@CalculateTheReservationPrice` | ReservationPriceRequest [V400] | 200 | "operation completed successfully" | `PriceCalculator`: day or hour pricing (`status` = `day` / `hour`), services, coupon (`code_coupon`), lessor discount (`rent_discount_type` / `rent_discount_value`), VAT / commission via `FinancialCalculator`. **Stores the result as a `reservation_prices` snapshot** and returns its id as `reservation_price_id` (snapshot not bound to a user and never expires). Uses PHP floats. Public, no `localization`: anyone can create price snapshots. Errors: 500 "Some problem please try again". | api/api.php:76 |

## Reservations (business) (12)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/reservation/payment-methods` | business (`auth:api`) + localization | `ReservationController@getPaymentMethods` | GetRequest [V400] | 200 | "Payment methods retrieved successfully." | `data` = `{paymentMethods, banks}` (banks = user's ERP bank accounts: `id`, `account_name`; new: `bank_name`). Errors: 500 "Some problem please try again". | api/apiBusiness.php:267 |
| POST | `/api/v1/business/reservation/add` | business (`auth:api`) + localization | `ReservationController@addReservation` | AddReservation [V400] | 201 | "Data created successfully" | **No try/catch**: any exception → Laravel 500. `ReservationManager::processReservation` in one transaction: prepares data from the price snapshot, inserts `reservations` + `reserved_units` (no row lock / overlap guard), source `with_u` → lessor account statements (`StoreAccountStatementsJob` commented out, done inline), `GeneralEvent` "حجز جديد" to the lessor + `notifications` row, offer usage counters, marks matching `units_chats` rows `reserved`, adds the tenant to the lessor's customer list (`business_tenants`), creates the reservation invoice (`ReservationInvoiceManager`), optional note, and for source `reception` a receipt bond per payment method. `data` = reservation. | api/apiBusiness.php:269 |
| GET | `/api/v1/business/reservation` | business (`auth:api`) + localization | `ReservationController@indexReservations` | none | 200 | "Data displayed successfully" | `per_page` default 8. Filters `id`, `status`, `from_date`, `to_date`. Scoped by the caller (business owner / ordinary tenant). New (not in the old API): `search` = part of the booking number (a leading `#` is ignored) or of the guest's name (account name, company, or the name the lessor saved in the customer list), case-insensitive; `sort=oldest` lists the oldest first (default newest first). Errors: 500 "Some problem please try again". | api/apiBusiness.php:271 |
| GET | `/api/v1/business/reservation/getPropertiesAndUnitsForBusiness` | business (`auth:api`) + localization | `ReservationController@getPropertiesAndUnitsForBusiness` | none | 200 | "Data displayed successfully" | Properties with units of the business user (for the booking form). New: each unit also has `rent_type` (`day` / `hour`), `price`, `num_person_guest` and `services` (`id`, `name`, `price`, `required`). Errors: 500 "Some problem please try again". | api/apiBusiness.php:273 |
| GET | `/api/v1/business/reservation/WithFilters` | business (`auth:api`) + localization | `ReservationController@indexReservationsWithFilters` | none | 200 | "Data displayed successfully" | `per_page` default 8. Same filters; marked unused in the ordinaries route file. Errors: 500 "Some problem please try again". | api/apiBusiness.php:275 |
| GET | `/api/v1/business/reservation/{id}` | business (`auth:api`) + localization | `ReservationController@showReservationById` | none | 200 | "Data displayed successfully" | Not found → 404 `"not found data"`. New: `payment_lines` (`name`, `amount`, `bank_id`: the desk payments of the invoice, else the paid online payments; `bank_name` and `account_name` of `bank_id` when it is one of the lessor's bank accounts, deleted ones included, else null) and `customer` (the lessor's `business_tenants` row of the guest, or null). Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:277 |
| DELETE | `/api/v1/business/reservation/{id}` | business (`auth:api`) + localization | `ReservationController@deleteReservation` | none | 200 | "Data deleted successfully" | Not found → 404. New: only a **cancelled** reservation can be deleted (soft delete); any other status → 400 "Only a cancelled reservation can be deleted. Cancel it first." (the tenant route is unchanged). Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:279 |
| PUT | `/api/v1/business/reservation/update/{id}` | business | `BusinessReservationsController.update` (new) | UpdateReservationDto | 200 | "Update data successfully" | New route. Body `from` / `to` (format of the quote: `Y-m-d` days, `Y-m-d H:i:s` hours; `to` = check-out) and/or `note` (empty removes it). Not cancelled and not ended. New dates only for reception bookings (WithU bookings were paid online at their price → 400): priced again by the price engine with the booking's own units, extra services, discount, VAT, insurance and coupon; free units checked under a lock (own nights excluded); the price must stay ≥ the received amount; received stays, remaining follows; the booking's invoice gets the new totals and its journal entry is posted again (lines replaced, not doubled). Offer/deal usage counters are not changed. `data` = the reservation as `GET {id}`. Another lessor's id → 404. | — |
| POST | `/api/v1/business/reservation/CalculateTheReservationPrice` | business (`auth:api`) + localization | `ReservationController@CalculateTheReservationPrice` | ReservationPriceRequest [V400] | 200 | "operation completed successfully" | `PriceCalculator`: day or hour pricing (`status` = `day` / `hour`), services, coupon (`code_coupon`), lessor discount (`rent_discount_type` / `rent_discount_value`), VAT / commission via `FinancialCalculator`. **Stores the result as a `reservation_prices` snapshot** and returns its id as `reservation_price_id` (snapshot not bound to a user and never expires). Uses PHP floats. Errors: 500 "Some problem please try again". | api/apiBusiness.php:281 |
| POST | `/api/v1/business/reservation/getOverlappingDaysWithHours` | business (`auth:api`) + localization | `ReservationController@getOverlappingDaysWithHours` | BookingDatesRequest [V400] | 200 | "Data displayed successfully" | `BookingDatesRequest` (`unit_ids`, start/end dates): reserved / blocked days and hours of the units in the range. Errors: 500 "Some problem please try again". | api/apiBusiness.php:283 |
| POST | `/api/v1/business/reservation/checkUnitsAvailabilityByTimeFrame` | business (`auth:api`) + localization | `ReservationController@checkUnitsAvailabilityByTimeFrame` | BookingDatesRequest [V400] | 200 | "Data displayed successfully" | Availability of units for a time frame and `rent_type`. Errors: 500 "Some problem please try again". | api/apiBusiness.php:285 |
| POST | `/api/v1/business/reservation/cancellation/{reservation_id?}/{cancellation_request?}` | business (`auth:api`) + localization | `ReservationController@cancellation` | CancellationRequest [V400] | 200 | "The cancellation request has been submitted successfully." (request) / "The reservation has been successfully canceled" (direct) | `per_page` default 8. Path params are merged into the body by `CancellationRequest::prepareForValidation` (`id` = `{reservation_id}`, `cancellation_request` = bool of `{cancellation_request}`) plus `payment_methods[]`. `cancellation_request=true` → creates a cancellation request; false → cancels now (`CancelReservation`: frees reserved units, refunds / invoices, `GeneralEvent` + notification). Message is literal: "The cancellation request has been submitted successfully." or "The reservation has been successfully canceled". `data` = the caller's reservations list (paginated, `per_page` default 8). Errors: 500 "Some problem please try again". | api/apiBusiness.php:287 |
| GET | `/api/v1/business/reservation/accept/{id}` | business (`auth:api`) + localization | `ReservationController@accept` | AcceptRequest [V400] | 200 | "Reservation accepted successfully." | **GET that changes state**: sets status `payment_pending`, `GeneralEvent` "حجز مقبول" to the tenant + notification. `AcceptRequest`: reservation must belong to the business user and `from` not passed. `data:true`. Errors: 500 "Some problem please try again". | api/apiBusiness.php:289 |

## Contracts (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/contract` | business (`auth:api`) + localization | `ContractController@indexContracts` | none | 200 | "Data displayed successfully" | Contracts of the business user. Errors: 500 "Some problem please try again". | api/apiBusiness.php:300 |
| GET | `/api/v1/business/contract/{id}` | business (`auth:api`) + localization | `ContractController@showContract` | none | 200 | "Data displayed successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:302 |
| POST | `/api/v1/business/contract/add` | business (`auth:api`) + localization | `ContractController@AddContract` | AddContractRequest [V422] | 201 | "Data created successfully" | `user_id` = current user. Errors: 500 "Some problem please try again". | api/apiBusiness.php:304 |
| POST | `/api/v1/business/contract/update/{id}` | business (`auth:api`) + localization | `ContractController@UpdateContract` | UpdateContractRequest [V400] | 200 | "Update data successfully" | POST used for update. Signature `UpdateContract(string $id, UpdateContractRequest)`. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:306 |
| DELETE | `/api/v1/business/contract/{id}` | business (`auth:api`) + localization | `ContractController@deleteContract` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:308 |

## Customer list (7)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/CustomerList/add` | business (`auth:api`) + localization | `CustomerController@addCustomer` | AddCustomerRequest [V400] | 201 | "Data created successfully" | Adds a tenant to the lessor's `business_tenants`. Same phone already in the list → **422** `{success:false, message: validation.phone exists in customer of business}`. Errors: 422 key `validation.phone exists in customer of business`; 500 "Some problem please try again". | api/apiBusiness.php:339 |
| GET | `/api/v1/business/CustomerList/show/{id}` | business (`auth:api`) + localization | `CustomerController@showReservations` | none | 200 | "Data displayed successfully" | Reservations of one customer. Errors: 500 "Some problem please try again". | api/apiBusiness.php:341 |
| GET | `/api/v1/business/CustomerList/FiltersAndSearch` | business (`auth:api`) + localization | `CustomerController@indexCustomerWithFiltersAndSearch` | none | 200 | "ok" | `per_page` default 8. Filter `type`. | api/apiBusiness.php:343 |
| GET | `/api/v1/business/CustomerList/search` | business (`auth:api`) + localization | `CustomerController@Search` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Search by `phone`, `type`, `tax_number`, `type_account` among all tenants. New: with `type=1`, `q` = part of the name, company or phone of the lessor's own customers. | api/apiBusiness.php:345 |
| GET | `/api/v1/business/CustomerList/all` | business (`auth:api`) + localization | `CustomerController@displayAllCustomers` | none | 200 | "ok" | All customers of the lessor. | api/apiBusiness.php:346 |
| PUT | `/api/v1/business/CustomerList/updateCustomerInfo/{user_ordinary_id}` | business (`auth:api`) + localization | `CustomerController@updateCustomerInfo` | updateCustomerInfoRequest [V400] | 200 | "Update data successfully" | Errors: 500 "Some problem please try again". | api/apiBusiness.php:347 |
| DELETE | `/api/v1/business/CustomerList/{user_ordinary_id}` | business (`auth:api`) + localization | `CustomerController@deleteCustomer` | deleteCustomerRequest [V400] | 200 | "Data deleted successfully" | Errors: 500 "Some problem please try again". | api/apiBusiness.php:348 |

## Coupons (9)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/PriceInterfaceSection/addCoupon` | business (`auth:api`) + localization | `CouponController@store` | StoreCouponRequest [V400] | 201 | "Data created successfully" | Coupon of the business user. Coupons are auto-deactivated every 6 h when expired or used up (scheduler). Errors: 500 "Some problem please try again". | api/apiBusiness.php:372 |
| GET | `/api/v1/business/PriceInterfaceSection/showCouponsForBusiness/{perPage?}` | business (`auth:api`) + localization | `CouponController@showCouponsForBusiness` | none | 200 | "Data displayed successfully" | `per_page` default 8. Path `{perPage?}` is ignored; the query `per_page` is used. Errors: 500 "Some problem please try again". | api/apiBusiness.php:374 |
| POST | `/api/v1/business/PriceInterfaceSection/updateCoupon/{id}` | business (`auth:api`) + localization | `CouponController@updateCoupon` | UpdateCouponRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:376 |
| POST | `/api/v1/business/PriceInterfaceSection/deleteCoupons` | business (`auth:api`) + localization | `CouponController@deleteCoupons` | none | 200 | "Data deleted successfully" | Body: array of ids (no FormRequest). POST used for delete. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:378 |
| GET | `/api/v1/business/PriceInterfaceSection/indexCouponWithFiltersAndSearch` | business (`auth:api`) + localization | `CouponController@indexCouponWithFiltersAndSearch` | none | 200 | "ok" | `per_page` default 8. Filters `id, name, code, num_usage, remaining_usage, status, type_coupon, value_coupon, from, to, user_id, search`. `sort=oldest` lists the oldest first (default newest). | api/apiBusiness.php:380 |
| GET | `/api/v1/business/PriceInterfaceSection/activeCoupons` | business (`auth:api`) + localization | `CouponController@getActiveCoupons` | none | 200 | "ok" | Active coupons of the user. | api/apiBusiness.php:382 |
| DELETE | `/api/v1/business/PriceInterfaceSection/coupon/{id}` | business (`auth:api`) + localization | `CouponController@deleteOneCoupon` | none | 200 | "Data deleted successfully" | Errors: 500 "Some problem please try again". | api/apiBusiness.php:384 |
| POST | `/api/v1/business/coupon/checkAvailable` | business (`auth:api`) + localization | `CouponController@checkAvailableCoupon` | checkAvailableCouponsRequest [V400] | 200 | "Available coupon"; "Not Available coupon" | Always 200 `success:true`; message "Available coupon" or "Not Available coupon". | api/apiBusiness.php:433 |
| POST | `/api/v1/ordinaries/coupon/checkAvailable` | public (no `localization`) | `CouponController@checkAvailableCoupon` | checkAvailableCouponsRequest [V400] | 200 | "Available coupon"; "Not Available coupon" | Always 200 `success:true`; message "Available coupon" or "Not Available coupon". Registered **without any auth or `localization` middleware** (public). | api/apiOrdinaries.php:150 |

## Offers (7)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/PriceInterfaceSection/indexOffers/{perPage?}` | business (`auth:api`) + localization | `OfferController@indexOffers` | none | 200 | "Data displayed successfully" | Path `{perPage?}` IS used as page size (string, null = no pagination). Errors: 500 "Some problem please try again". | api/apiBusiness.php:393 |
| POST | `/api/v1/business/PriceInterfaceSection/addOffer` | business (`auth:api`) + localization | `OfferController@addOffer` | StoreOfferRequest [V422] | 201 | "Data created successfully" | Service may return `{success:false, message}` → 400. Offers are auto-deactivated every 6 h (scheduler). Errors: 400 `$result['message']`; 500 "Some problem please try again". | api/apiBusiness.php:395 |
| POST | `/api/v1/business/PriceInterfaceSection/updateOffer/{id}` | business (`auth:api`) + localization | `OfferController@updateOffer` | UpdateOfferRequest [V422] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:397 |
| POST | `/api/v1/business/PriceInterfaceSection/deleteOffers` | business (`auth:api`) + localization | `OfferController@deleteOffers` | none | 200 | "Data deleted successfully" | Body: array of ids. POST used for delete. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:399 |
| GET | `/api/v1/business/PriceInterfaceSection/getUnitsForBusiness` | business (`auth:api`) + localization | `OfferController@getUnitsForBusiness` | none | 200 | "Data displayed successfully" | Business: current user's units; admin route passes `{id}` of a business user. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:401 |
| GET | `/api/v1/business/PriceInterfaceSection/indexOfferWithFiltersAndSearch` | business (`auth:api`) + localization | `OfferController@indexOfferWithFiltersAndSearch` | none | 200 | "ok" | `per_page` default 8. Filters `name, num_usage, remaining_usage, status, type_offer, value_offer, from, to, unit_id, id, search`. `search` also matches the offer number (`unique_id`). `sort=oldest` lists the oldest first (default newest). `updateOffer` checks the period against the unit's other active offers when `from`, `to`, `unit_id` change or the offer is switched back on (`status: active`). | api/apiBusiness.php:402 |
| GET | `/api/v1/admin/PriceInterfaceSection/getUnitsForBusiness/{id?}` | admin (`auth:api_admin`) + localization | `OfferController@getUnitsForBusiness` | none | 200 | "Data displayed successfully" | Business: current user's units; admin route passes `{id}` of a business user. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:420 |

## Deals (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/deal` | business (`auth:api`) + localization | `DealController@indexAllDeals` | none | 200 | "Data displayed successfully" | `per_page` default 8. Marked unused in the route file. Errors: 500 "Some problem please try again". | api/apiBusiness.php:414 |
| POST | `/api/v1/business/deal/add` | business (`auth:api`) + localization | `DealController@addDealForUnit` | addDealRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiBusiness.php:416 |
| POST | `/api/v1/business/deal/update/{id?}` | business (`auth:api`) + localization | `DealController@updateDealInfo` | UpdateDealInfoRequest [V400] | 200 | "Update data successfully" | POST used for update; `{id?}` optional in the path. Errors: 500 "Some problem please try again". | api/apiBusiness.php:418 |
| DELETE | `/api/v1/business/deal/{id?}` | business (`auth:api`) + localization | `DealController@deleteDeal` | DeleteDealRequest [V400] | 200 | "Delete data successfully" | Literal "Delete data successfully". `data:null`. Errors: 500 "Some problem please try again". | api/apiBusiness.php:420 |
| GET | `/api/v1/business/deal/units` | business (`auth:api`) + localization | `DealController@getUnits` | none | 200 | "Data displayed successfully" | `per_page` default 8. Units a deal can be added to, each with `unique_id` and its running deal `latest_deal` (not deleted, `expire_at` not passed). `search`: part of the unit title, the unit number or the running deal's number (a leading `#` is ignored); `status=active`: units whose running deal is on, `status=inactive`: the others; `sort=oldest` (default newest). Errors: 500 "Some problem please try again". | api/apiBusiness.php:422 |

## Account statements (2)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/accountStatements/myAccountStatements` | business (`auth:api`) + localization | `AccountStatementsController@AccountStatementsAsBusiness` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Filters `phone`, `unique_reservation`, `from`, `to`. Lessor account statements (rows created when a `with_u` reservation is added). The admin route calls the same method, so it is scoped to the admin's id (likely empty). Errors: 500 "Some problem please try again". | api/apiBusiness.php:463 |
| GET | `/api/v1/admin/accountStatements/all` | admin (`auth:api_admin`) + localization | `AccountStatementsController@AccountStatementsAsBusiness` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Filters `phone`, `unique_reservation`, `from`, `to`. Lessor account statements (rows created when a `with_u` reservation is added). The admin route calls the same method, so it is scoped to the admin's id (likely empty). Same method as the business route; see note. Errors: 500 "Some problem please try again". | api/apiAdmin.php:559 |

## Payout methods (way to receive money) (4)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/wayToReceive` | business (`auth:api`) + localization | `WayReceiveAmountController@addMyWayToReceiveMoney` | WayToReceiveMoneyRequest [V400] | 201 | "Data created successfully" | Lessor payout method (bank / IBAN etc.). Service may return `{success:false, message}` → 400. Errors: 400 `$result['message']`; 500 "Some problem please try again". | api/apiBusiness.php:474 |
| DELETE | `/api/v1/business/wayToReceive/{id}` | business (`auth:api`) + localization | `WayReceiveAmountController@delete` | none | 200 | "Data deleted successfully" | Not found → 404. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:475 |
| GET | `/api/v1/business/wayToReceive/show` | business (`auth:api`) + localization | `WayReceiveAmountController@show` | none | 200 | key `backend.ok` | Payout methods of the user. | api/apiBusiness.php:476 |
| PUT | `/api/v1/business/wayToReceive/{wayReceiveId}` | business (`auth:api`) + localization | `WayReceiveAmountController@update` | WayToReceiveMoneyRequest [V400] | 201 | "Update data successfully" | Returns **201** "Update data successfully". Errors: 500 "Some problem please try again". | api/apiBusiness.php:477 |

## Payment methods (2)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/paymentMethod` | business (`auth:api`) + localization | `PaymentMethodController@index` | none | 200 | "Data displayed successfully" | All payment methods (`payment_methods`). Errors: 500 "Some problem please try again". | api/apiBusiness.php:606 |
| GET | `/api/v1/admin/paymentMethod` | admin (`auth:api_admin`) + localization | `PaymentMethodController@index` | none | 200 | "Data displayed successfully" | All payment methods (`payment_methods`). Errors: 500 "Some problem please try again". | api/apiAdmin.php:578 |

## Payments due to lessor (4)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/payments` | business (`auth:api`) + localization | `PaymentsDueToLessorController@getPaymentsDueToLessor` | none | 200 | "Data displayed successfully" | `per_page` default 0 (0 = no pagination, plain array). Filter `status`. Amounts WithU owes the lessor. Errors: 500 "Some problem please try again". | api/apiBusiness.php:614 |
| GET | `/api/v1/business/payments/{id}` | business (`auth:api`) + localization | `PaymentsDueToLessorController@getOnePaymentsDueToLessorById` | none | 200 | "Data displayed successfully" | Errors: 500 "Some problem please try again". | api/apiBusiness.php:615 |
| GET | `/api/v1/admin/financeSection/payments/index` | admin (`auth:api_admin`) + localization | `PaymentsToDeliveredController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Payments to deliver to lessors (admin overview). Errors: 500 "Some problem please try again". | api/apiAdmin.php:548 |
| POST | `/api/v1/admin/addNewPaymentsDueToLessor` | admin (`auth:api_admin`) + localization | `PaymentsDueToLessorController@store` | PaymentsDueToLessorRequest [V400] | 201 | "Data created successfully" | Admin records a payout to a lessor; service may return `{success:false, message}` → 400. Errors: 400 `$result['message']`; 500 "Some problem please try again". | api/apiAdmin.php:569 |

## Reservations (ordinary) (11)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/ordinaries/reservation/add` | ordinary (`auth:api_ord`) + localization | `ReservationController@addReservation` | AddReservation [V400] | 201 | "Data created successfully" | **No try/catch**: any exception → Laravel 500. `ReservationManager::processReservation` in one transaction: prepares data from the price snapshot, inserts `reservations` + `reserved_units` (no row lock / overlap guard), source `with_u` → lessor account statements (`StoreAccountStatementsJob` commented out, done inline), `GeneralEvent` "حجز جديد" to the lessor + `notifications` row, offer usage counters, marks matching `units_chats` rows `reserved`, adds the tenant to the lessor's customer list (`business_tenants`), creates the reservation invoice (`ReservationInvoiceManager`), optional note, and for source `reception` a receipt bond per payment method. `data` = reservation. | api/apiOrdinaries.php:124 |
| GET | `/api/v1/ordinaries/reservation` | ordinary (`auth:api_ord`) + localization | `ReservationController@indexReservations` | none | 200 | "Data displayed successfully" | `per_page` default 8. Filters `id`, `status`, `from_date`, `to_date`. Scoped by the caller (business owner / ordinary tenant). Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:125 |
| GET | `/api/v1/ordinaries/reservation/WithFilters` | ordinary (`auth:api_ord`) + localization | `ReservationController@indexReservationsWithFilters` | none | 200 | "Data displayed successfully" | `per_page` default 8. Same filters; marked unused in the ordinaries route file. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:126 |
| GET | `/api/v1/ordinaries/reservation/{id}` | ordinary (`auth:api_ord`) + localization | `ReservationController@showReservationById` | none | 200 | "Data displayed successfully" | Not found → 404 `"not found data"`. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiOrdinaries.php:127 |
| DELETE | `/api/v1/ordinaries/reservation/{id}` | ordinary (`auth:api_ord`) + localization | `ReservationController@deleteReservation` | none | 200 | "Data deleted successfully" | Not found → 404. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiOrdinaries.php:128 |
| POST | `/api/v1/ordinaries/reservation/CalculateTheReservationPrice` | ordinary (`auth:api_ord`) + localization | `ReservationController@CalculateTheReservationPrice` | ReservationPriceRequest [V400] | 200 | "operation completed successfully" | `PriceCalculator`: day or hour pricing (`status` = `day` / `hour`), services, coupon (`code_coupon`), lessor discount (`rent_discount_type` / `rent_discount_value`), VAT / commission via `FinancialCalculator`. **Stores the result as a `reservation_prices` snapshot** and returns its id as `reservation_price_id` (snapshot not bound to a user and never expires). Uses PHP floats. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:130 |
| POST | `/api/v1/ordinaries/reservation/getOverlappingDaysWithHours` | ordinary (`auth:api_ord`) + localization | `ReservationController@getOverlappingDaysWithHours` | BookingDatesRequest [V400] | 200 | "Data displayed successfully" | `BookingDatesRequest` (`unit_ids`, start/end dates): reserved / blocked days and hours of the units in the range. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:131 |
| POST | `/api/v1/ordinaries/reservation/checkUnitsAvailabilityByTimeFrame` | ordinary (`auth:api_ord`) + localization | `ReservationController@checkUnitsAvailabilityByTimeFrame` | BookingDatesRequest [V400] | 200 | "Data displayed successfully" | Availability of units for a time frame and `rent_type`. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:132 |
| POST | `/api/v1/ordinaries/reservation/cancellation/{reservation_id?}/{cancellation_request?}` | ordinary (`auth:api_ord`) + localization | `ReservationController@cancellation` | CancellationRequest [V400] | 200 | "The cancellation request has been submitted successfully." (request) / "The reservation has been successfully canceled" (direct) | `per_page` default 8. Path params are merged into the body by `CancellationRequest::prepareForValidation` (`id` = `{reservation_id}`, `cancellation_request` = bool of `{cancellation_request}`) plus `payment_methods[]`. `cancellation_request=true` → creates a cancellation request; false → cancels now (`CancelReservation`: frees reserved units, refunds / invoices, `GeneralEvent` + notification). Message is literal: "The cancellation request has been submitted successfully." or "The reservation has been successfully canceled". `data` = the caller's reservations list (paginated, `per_page` default 8). Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:134 |
| POST | `/api/v1/ordinaries/reservation/bookingGift` | ordinary (`auth:api_ord`) + localization | `ReservationController@bookingGift` | BookingGiftRequest [V400] | 200 | "Booking gifted successfully" | Gift a reservation to another user (`BookingGiftRequest`: reservation of the caller). `data:true`. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:136 |
| PUT | `/api/v1/ordinaries/reservation/complete/{reservationId?}` | ordinary (`auth:api_ord`) + localization | `ReservationController@completeReservation` | CompleteReservationRequest [V400] | 200 | "Reservation has been completed successfully." | Tenant completes the reservation: `{reservationId}` merged as `id`, `received_amount_tenant` bool; status → `accept`, amounts updated, `CompleteReservation` service. `data:true`. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:138 |

## Reservations and cancellation requests (admin) (6)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/admin/reservation/cancellationRequests` | admin (`auth:api_admin`) + localization | `ReservationController@getAllCancellationRequests` | none | 200 | "Data displayed successfully" | `per_page` default 0 (0 = no pagination, plain array). Filter `status`; with `requester`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:588 |
| PUT | `/api/v1/admin/reservation/handleCancellation` | admin (`auth:api_admin`) + localization | `ReservationController@handleCancellationRequests` | HandleCancellationRequest [V400] | 200 | "Cancellation request processed successfully." | Body `id` (cancellation request), `status` `accepted`/`rejected`; accepted → cancels the reservation. `data:true`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:590 |
| GET | `/api/v1/admin/reservation` | admin (`auth:api_admin`) + localization | `ReservationController@indexReservations` | none | 200 | "Data displayed successfully" | `per_page` default 8. Filters `id`, `status`, `from_date`, `to_date`. Scoped by the caller (business owner / ordinary tenant). New: `search` (part of the booking number, a leading `#` ignored, or of the guest's account name / company or of the name any lessor saved for that guest in their customer list) and `sort` (`oldest` = oldest first; default newest first, by creation); each row also has `customer` (`id`, `username`, `company_name` of the booking's lessor's `business_tenants` row of the guest, or null). Errors: 500 "Some problem please try again". | api/apiAdmin.php:592 |
| GET | `/api/v1/admin/reservation/{id}` | admin (`auth:api_admin`) + localization | `ReservationController@showReservationById` | none | 200 | "Data displayed successfully" | Not found → 404 `"not found data"`. New: `payment_lines` and `customer` (the booking's lessor's `business_tenants` row of the guest, or null), as on the business route. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:594 |
| POST | `/api/v1/admin/reservation/cancellation/{id}` | admin | `AdminReservationsController.cancel` (new) | none | 200 | "The reservation has been successfully canceled" | New route. Cancels the booking now with the cancellation of an accepted cancellation request: units freed, offers/coupon given back, invoices returned (credit note with no refund lines), the tenant (and the lessor when an invoice was returned) notified. `data:true`. Unknown or deleted id → 404; already cancelled → 400 "The reservation has already been canceled." | — |
| DELETE | `/api/v1/admin/reservation/{id}` | admin | `AdminReservationsController.remove` (new) | none | 200 | "Data deleted successfully" | New route. The lessor's rule: only a **cancelled** booking can be deleted (soft delete, `deleted_at`); any other status → 400 "Only a cancelled reservation can be deleted. Cancel it first."; unknown id → 404. `data:true`. | — |

## Changes for the web user dashboard

Additive; old clients (the mobile app included) keep working.

- `GET ordinaries/reservation`: new optional `search` (part of the booking number, a leading `#` ignored, of the property name or of a booked unit's title; case-insensitive) and `sort=oldest` (default newest first), like the business list. Still only the caller's own reservations.

## Changes for the web checkout and payment result pages

Additive; old clients (the mobile app included) keep working: every new field is optional.

- `POST ordinaries/reservation/add` and `PUT ordinaries/reservation/complete/{id}`: new optional `return_url`
  (an `http(s)` URL, at most 2000 characters): the page the payment provider sends the tenant back to after the
  online payment. The backend adds `reservation_id` and `payment_id` to its query (other query parameters stay)
  and gives it to the gateway (`CheckoutRequest.returnUrl`). When `PAYMENT_RETURN_ORIGINS` is set (comma-separated
  origins), a URL on any other origin is refused (`return_url`: "The return url is not allowed.") before anything
  is booked. The fake gateway puts it in its checkout URL as `return_url`, so a test can play the provider.
- `GET ordinaries/reservation/payments/{paymentId}` (ordinary): one payment of the caller's own reservations, 404
  for any other: `{ id, reservation_id, status: pending|paid|failed|cancelled, amount, currency, failure_reason,
  paid_at, created_at }`. The web result page polls it until it is no longer `pending`; the reservation itself
  (`accept` after a paid webhook) is still read from `GET ordinaries/reservation/{id}`.

## Changes for the web booking requests (accept / refuse) and the payment deadline

Additive; old clients (the mobile app included) keep working: the new fields are extra keys, the routes are the same.

- Payment deadline: a reservation that waits for its payment (`payment_pending`) must be paid within 24 hours from
  the moment it starts to wait: the lessor's acceptance (`GET business/reservation/accept/{id}`), or the creation of
  an instant booking made without its payment. It is stored in `reservations.payment_due_at`; rows from before that
  column count from their `created_at`. The rule is in one place: `src/reservations/common/payment-deadline.ts`.
- Every reservation answer (`presentReservation`: business, ordinary and admin lists and details, `add`) has two new
  keys: `payment_due_at` (ISO time) and `payment_due_in` (whole seconds left when the answer was made, 0 once
  passed); both null unless the status is `payment_pending`. Clients count down from `payment_due_in`, so their
  countdowns follow the server's clock.
- The unpaid job runs every 15 minutes (was 01:00 and 13:00, counting from `created_at`) and cancels the
  `payment_pending` reservations whose deadline passed. Each one is read again under its row lock, so a booking paid
  in the meantime is left alone.
- `GET business/reservation/accept/{id}`: the refusals are now translated (`lang: ar` / `en`, field `id`):
  arrival time passed (`validation.reservation_accept_time_passed`), not `pending` any more
  (`validation.reservation_accept_not_pending`), the units are held by another booking for these dates
  (`validation.reservation_units_taken`). The English texts are unchanged.
- Refusal: `POST business/reservation/cancellation/{id}/false` on a reservation that is still `pending` (a request
  the lessor has not accepted) is a refusal: besides the cancellation, `refused_at` is set and the optional `reason`
  of the body is kept in `refusal_reason` (trimmed; null without one). Both are new keys of every reservation answer
  (null otherwise), so both sides can tell a refusal from other cancellations.

## Changes for «قيّم إقامتك» (the guest rates a finished stay: unit and host)

Additive (db push safe: one nullable unique column); old clients (the mobile app included) keep working: the old
review routes (`ordinaries/review/add`, `ordinaries/business_review`) are unchanged and their reviews have no booking.

- Schema: `unit_reviews.reservation_id` (uuid, nullable, unique when set, `ON DELETE SET NULL`): the booking a unit
  review rates. One review per booking.
- Finished booking: `status = accept` and its check-out time (`to`) has passed, the same "over" rule as the lessor's
  booking edit. In one place: `src/reservations/common/stay-review.ts`.
- `GET ordinaries/reservation` and `GET ordinaries/reservation/{id}` (the guest's own answers only; the business and
  admin answers are unchanged): two new keys, `reviewed` (the booking has its review) and `can_review` (finished,
  not reviewed, with a host and a unit: the web shows «قيّم إقامتك»).
- `POST ordinaries/reservation/{id}/review` (ordinary, validation style 422), body:
  `cleanliness`, `accuracy`, `check_in`, `communication`, `value` (whole stars 1-5, required), `reason` (comment on
  the unit, optional), `host_rating` (whole stars 1-5, required), `host_reason` (required, trimmed). In one
  transaction (the booking row locked): a new unit review of the booking's first unit, linked to the booking, rated
  like `ordinaries/review/add` (the average of the five, e.g. 4, 2, 1, 4, 3 -> 2.8) with the unit's
  `rating_details` recomputed and its text queued for translation; and the guest's review of the booking's lessor
  (`business_reviews`, one per guest and lessor: a second finished booking with the same host replaces the rating
  and the reason). 201 "Data created successfully", `data` = `{ unit_review, business_review }`.
  Errors: 404 "not found data" (not the caller's booking, unknown or malformed id); 422 `reservations.review_not_ended`
  "You can rate your stay after it ends." (not `accept`, or the check-out is still ahead) or
  `reservations.review_unavailable` (no unit or lessor left); 409 `reservations.review_exists` "This booking has
  already been reviewed." (also when two sends race: the unique `reservation_id` keeps one). Texts in `ar` and `en`.
