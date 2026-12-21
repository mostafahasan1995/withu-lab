# catalog: route inventory

175 routes (`api/api.php` 15, `api/apiBusiness.php` 48, `api/apiOrdinaries.php` 16, `api/apiAdmin.php` 96). See [README](README.md) for conventions, guards and how to read this table.

## Unit search and public unit views (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/displayActiveUnits` | public + localization | `UnitController@displayActiveUnits` | DisplayActiveUnitsRequest [V400] | 200 | "Data displayed successfully" | `per_page` default 8. Main public search. Filters: `type, num_person_guest, reservation_type, lng_max, lat_max, lat_min, lng_min, min_price, max_price, category_id, startDate, endDate, unit_type_id, feature_ids, get_count, main_info_id, main_info_count, get_offer, get_deal`, and (web host profile) `owner_id` (the units of that business user; not a UUID: none) and `search` (part of the unit `title`, case ignored; blank: no filter). Only active units an admin accepted (`accept_by_admin = accepted`), of active owners; date range excludes reserved / blocked units. Errors: 500 "Some problem please try again". | api/api.php:28 |
| GET | `/api/v1/showUnitById/{id}` | public + localization | `UnitController@showUnitById` | ShowUnitRequest [V400] | 200 | "Data displayed successfully" | `ShowUnitRequest` validates the path id; a unit an admin has not accepted is "The unit is not found." (400). `property.user` (the owner) has its private fields as null: `phone`, `email`, `identity_residence`, `identity_type`, `tax_number`, `commercial_registration_no`, `national_address_*`; the reviewers (`property.user.reviews[].user_ordinary`, `user_reviews[].userOrdinary`) have `full_address`, `date_of_birth` and `national_address_*` as null. `property.user.response_rate` / `response_time`: the host's chat answers over the last 90 days. A conversation is a chat of the host with a guest in which the guest wrote in the window; it starts at the guest's first message of the window and the host's next message is the reply. `response_rate` = percent (0-100, rounded) replied within 24 h; `response_time` = bucket of the median reply delay (`within_hour` ≤ 1 h, `within_few_hours` ≤ 6 h, `within_day` ≤ 24 h, `more_than_day`; null when none was replied). An unanswered chat younger than 24 h is not counted yet; both null with fewer than 3 counted chats. `entry_method` = `{id, name}` (name translated when the translation job has it) or null; `current_offer` = the offer the price engine applies today (active, in its period, uses left: `{id, name, type_offer, value_offer, from, to, ...}`) or null; `current_deal` = the running deal (`{id, price, expire_at, ...}`) or null. Errors: 500 "Some problem please try again". | api/api.php:29 |
| GET | `/api/v1/getUnitCustom/{id}` | public + localization | `UnitController@getUnitCustom` | none | 200 | "Data displayed successfully" | Unit with a custom relation set. Only accepted units (else `description` is null). Errors: 500 "Some problem please try again". | api/api.php:30 |
| GET | `/api/v1/getOneUnitWithRelationsTrans/{id}` | public + localization | `UnitController@getOneUnitWithRelationsTrans` | none | 200 | "Data displayed successfully" | Unit with relations and `translated_data` (auto-translation JSON for the request locale). Only accepted units (else 500, like an unknown id). Errors: 500 "Some problem please try again". | api/api.php:31 |
| GET | `/api/v1/public/common/getUnitsDistributionWithFilters` | public (no `localization`) | `UnitController@getUnitsDistributionWithFilters` | none | 200 | "Data displayed successfully" | Counts / map distribution of units for the search filters. Errors: 500 "Some problem please try again". | api/api.php:52 |

## Lookups and config (4)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/Category` | public (no `localization`) | `UnitCategoryController@indexCategories` | none | 200 | "Data displayed successfully" | Ordered by `sort_number`. Public, no `localization`. Errors: 500 "Some problem please try again". | api/api.php:37 |
| GET | `/api/v1/configData` | public + localization | `UnitCategoryController@configData` | none | 200 | "ok" | `data` = `{categories, types, features, cities}` (raw, not translated). Errors: 500 "Some problem please try again". | api/api.php:45 |
| GET | `/api/v1/translatedConfig` | public + localization | `UnitCategoryController@fetchTranslatedConfig` | none | 200 | "ok" | Same lookups read from `temp_data` keys `UnitCategories.<locale>`, `UnitTypes.<locale>`, … (written by the auto-translation job), falling back to DB rows. Errors: 500 "Some problem please try again". | api/api.php:46 |
| GET | `/api/v1/business/translatedConfig` | public + localization | `UnitCategoryController@fetchTranslatedConfig` | none | 200 | "ok" | Same lookups read from `temp_data` keys `UnitCategories.<locale>`, `UnitTypes.<locale>`, … (written by the auto-translation job), falling back to DB rows. Defined in `api.php` (public), not in the business file. Errors: 500 "Some problem please try again". | api/api.php:47 |

## Reviews (7)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/unitReviews` | public + localization | `UnitReviewController@unitReviews` | none | 200 | "Data displayed successfully" | `per_page` default 8. Filter `unit_id`. Public. Errors: 500 "Some problem please try again". | api/api.php:41 |
| GET | `/api/v1/business/review/unitWithFiltersAndSearch` | business (`auth:api`) + localization | `UnitReviewController@indexUnitReviewWithFiltersAndSearch` | none | 200 | "Data displayed successfully" | `per_page` default 8. Filters `rating, reason, asc, search, from, to, unit_id` (owner's units). Errors: 500 "Some problem please try again". | api/apiBusiness.php:189 |
| GET | `/api/v1/business/my_reviews` | business (`auth:api`) + localization | `BusinessReviewController@getReviewsForBusiness` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Reviews about the current business user. Errors: 500 "Some problem please try again". | api/apiBusiness.php:194 |
| POST | `/api/v1/ordinaries/review/add` | ordinary (`auth:api_ord`) + localization | `UnitReviewController@addUnitReview` | AddUnitReviewRequest [V422] | 201 | "Data created successfully" | `UnitReviewObserver` dispatches the auto-translation job. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:65 |
| DELETE | `/api/v1/ordinaries/review/{id}` | ordinary (`auth:api_ord`) + localization | `UnitReviewController@deleteUnitReview` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiOrdinaries.php:67 |
| GET | `/api/v1/ordinaries/review` | ordinary (`auth:api_ord`) + localization | `UnitReviewController@UnitReviewsForUserOrdinary` | none | 200 | "Data displayed successfully" | `per_page` default 8. Reviews written by the current ordinary user. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:68 |
| POST | `/api/v1/ordinaries/business_review` | ordinary (`auth:api_ord`) + localization | `BusinessReviewController@store` | BusinessReviewRequest [V400] | 201 | "Data created successfully" | Ordinary user reviews a business user. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:75 |

## Properties (15)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/property/{id?}` | public (no `localization`) | `PropertyController@displayAllProperties` | none | 200 | "ok" | `per_page` default 8. Filters `search`, `status`, `created_at`. Business route: own properties. Public route `property/{id?}`: properties of business `{id}` (without id `userId` is null), with only the units an admin accepted. Public, no `localization`. Errors: 500 "Some problem please try again". | api/api.php:61 |
| POST | `/api/v1/business/property/add` | business (`auth:api`) + localization | `PropertyController@addPropertyBusiness` | addUnitRequest [V400] | 201 | "Data created successfully" | Add-property wizard: **no try/catch**, uses `$request->all()` after `addUnitRequest` validation. In one transaction: property (or existing), unit, images (WebP on `do_spaces`, `images()` relation), main info, price (`day`/`hour` type), features, etc. `UnitObserver` / `PropertyObserver` / `PropertyLocationObserver` dispatch the auto-translation job. | api/apiBusiness.php:104 |
| GET | `/api/v1/business/property` | business (`auth:api`) + localization | `PropertyController@displayAllProperties` | none | 200 | "ok" | `per_page` default 8. Filters `search`, `status`, `created_at`. Business route: own properties. Public route `property/{id?}`: properties of business `{id}` (without id `userId` is null). Errors: 500 "Some problem please try again". | api/apiBusiness.php:106 |
| DELETE | `/api/v1/business/property/{id}` | business (`auth:api`) + localization | `PropertyController@destroy` | none | 200 | "Data deleted successfully" | `PropertyObserver::deleted` (AppServiceProvider) cascades: deals, favorites, reviews, reservations, complaints and units of the property. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:108 |
| PUT | `/api/v1/business/property/update/{id}` | business (`auth:api`) + localization | `PropertyController@update` | none | 200 | "Update data successfully" | No FormRequest (raw request). Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:110 |
| PUT | `/api/v1/business/property/updatePropertyUnit` | business (`auth:api`) + localization | `PropertyController@updatePropertyAndUnit` | updatePropertyAndUnitRequest [V400] | 200 | "Data created successfully" | Message literally "Data created successfully". Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:112 |
| GET | `/api/v1/business/property/show/{id}` | business (`auth:api`) + localization | `PropertyController@show` | none | 200 | "Data displayed successfully" | Errors: 404 "not found data". | api/apiBusiness.php:114 |
| GET | `/api/v1/business/property/getAllPropertyDataUnits` | business (`auth:api`) + localization | `PropertyController@getAllPropertyDataUnits` | none | 200 | "ok" | Admin route passes `{id}` of a business user. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:116 |
| GET | `/api/v1/business/property/{property_id}/{unit_id}` | business (`auth:api`) + localization | `PropertyController@getPropertyWithUnitToComplete` | PropertyWithUnitToCompleteRequest [V400] | 200 | "ok" | Path `{property_id}/{unit_id}` validated by the request; returns the draft to continue the wizard. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:118 |
| GET | `/api/v1/business/property/propertyWithAnCompletedUnits` | business (`auth:api`) + localization | `PropertyController@propertyWithAnCompletedUnits` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Properties having incomplete units. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:120 |
| GET | `/api/v1/admin/property` | admin (`auth:api_admin`) + localization | `PropertyController@indexForAdmin` | none | 200 | "ok" | `per_page` default 8. Filters `name`, `status`, `created_at`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:209 |
| GET | `/api/v1/admin/property/getAllPropertyDataUnits/{id?}` | admin (`auth:api_admin`) + localization | `PropertyController@getAllPropertyDataUnits` | none | 200 | "ok" | Admin route passes `{id}` of a business user. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:211 |
| DELETE | `/api/v1/admin/property/{id}` | admin (`auth:api_admin`) + localization | `PropertyController@destroy` | none | 200 | "Data deleted successfully" | `PropertyObserver::deleted` (AppServiceProvider) cascades: deals, favorites, reviews, reservations, complaints and units of the property. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:213 |
| PUT | `/api/v1/admin/property/update/{id}` | admin (`auth:api_admin`) + localization | `PropertyController@update` | none | 200 | "Update data successfully" | No FormRequest (raw request). Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:215 |
| PUT | `/api/v1/admin/property/updatePropertyUnit` | admin (`auth:api_admin`) + localization | `PropertyController@updatePropertyAndUnit` | updatePropertyAndUnitRequest [V400] | 200 | "Data created successfully" | Message literally "Data created successfully". Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:217 |

## CMS: banners (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/Banner/active` | public (no `localization`) | `BannerController@active` | none | 200 | "Data displayed successfully" | Active banners, public. No `localization` middleware. Errors: 500 "Some problem please try again". | api/api.php:82 |
| GET | `/api/v1/admin/Banner/index` | admin (`auth:api_admin`) + localization | `BannerController@index` | none | 200 | "Data displayed successfully" | `per_page` default 8. Errors: 500 "Some problem please try again". | api/apiAdmin.php:358 |
| POST | `/api/v1/admin/Banner/add` | admin (`auth:api_admin`) + localization | `BannerController@add` | AddRequest [V400] | 201 | "Data created successfully" | Image upload. `BannerObserver` dispatches the auto-translation job. Errors: 500 "Some problem please try again". | api/apiAdmin.php:360 |
| PUT | `/api/v1/admin/Banner/update/{idBanner}` | admin (`auth:api_admin`) + localization | `BannerController@update` | UpdateRequest [V400] | 200 | "Update data successfully" | Signature `update(string $idBanner, UpdateRequest)`. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:362 |
| DELETE | `/api/v1/admin/Banner/delete/{idBanner}` | admin (`auth:api_admin`) + localization | `BannerController@delete` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:364 |

### Additions of the new API: banners (admin «البنرات» page and the website's two home sliders)

All additive; the old routes and the `Banner/active` row shape are unchanged.

- Column `banners.sort` (int, default 0): the display order the admin sets by drag and drop. `admin/Banner/index` and `Banner/active` list by `sort`, then `created_at`, then `id`. A new banner goes last; a deleted one closes the gap. `sort` is not part of the `Banner/active` rows.
- `num_slider` (1 or 2) is the slider of the website's home page: 1 = the big one, 2 = the small one.
- `image`: jpeg, png, jpg, gif or webp of up to 10 MB (was 2 MB).
- `title`: the website paints the words between stars orange and hides the stars (`قد يكون *أقرب مما تتخيل.*`) and breaks the line where the title has a line break (one at most is shown). The API stores and answers the title as typed, line breaks as `\n` (a CRLF sent by a multipart form is stored as `\n`; same for `description`); old clients show the stars as text.

| Method | Path | Actor | Request | Status | Success message | Notes |
|---|---|---|---|---|---|---|
| GET | `/api/v1/admin/Banner/index` | admin | `page`, `per_page`, `search` | 200 | "Data displayed successfully" | `search` matches part of the title as the website shows it: stars ignored, a line break or a run of spaces is one space, case-insensitive (so «يكون أقرب» finds `قد يكون *أقرب مما تتخيل.*`). A search of only stars or spaces lists every banner. Rows have `sort`. |
| POST | `/api/v1/admin/Banner/updateRanking` | admin | `ids`: banner ids in the new order (1 to 500, no repeats) [V400 "The ids field is required." / "The selected ids is invalid."] | 200 | "Update data successfully" | The ids get `sort` 1, 2, ... in that order; banners missing from `ids` follow, keeping their order. `data` = every banner in the new order. |

## CMS: pages (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/settings/page/show/{id}` | public + localization | `PageController@show` | ShowRequest [V400] | 200 | "Data displayed successfully" | `ShowRequest` validates the id. Errors: 500 "Some problem please try again". | api/api.php:103 |
| POST | `/api/v1/admin/settings/page` | admin (`auth:api_admin`) + localization | `PageController@store` | addPageRequest [V400] | 200 | "ok" | Status 200 "ok". `PageObserver` dispatches the auto-translation job. Errors: 500 "Some problem please try again". | api/apiAdmin.php:515 |
| PUT | `/api/v1/admin/settings/page/{id}` | admin (`auth:api_admin`) + localization | `PageController@update` | updatePageRequest [V400] | 200 | "ok" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:517 |
| GET | `/api/v1/admin/settings/page` | admin (`auth:api_admin`) + localization | `PageController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). All pages. Errors: 500 "Some problem please try again". | api/apiAdmin.php:519 |
| DELETE | `/api/v1/admin/settings/page/destroy/{id}` | admin (`auth:api_admin`) + localization | `PageController@destroy` | DeleteRequest [V400] | 200 | "ok" | `data:true`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:521 |

### Additions of the new API: site pages (admin terms, privacy and contact pages)

New routes, all additive; the five `settings/page` routes above are unchanged. `{key}` is `terms`, `privacy` or `contact` (anything else: 404 "not found data"). Tables `site_pages` (one row per key: `hero_title`, `hero_description`, `hero_badge`, `hero_color_from` / `hero_color_to` `#RRGGBB`, default `#281D3C` / `#644896`, and the contact details `email`, `phone`, `working_hours`) and `site_page_items` (`title`, `description`, `position` 1, 2, ...). Every route answers the whole page: the row in snake_case, `last_updated_at` (the latest `updated_at` of the page and its items: the website's «آخر تحديث»; deleting a clause touches the page row, so it counts too) plus `items` in position order. A page never saved answers `id: null`, empty texts, the default colours, `last_updated_at: null` and `items: []`.

| Method | Path | Actor | Request | Status | Success message | Notes |
|---|---|---|---|---|---|---|
| GET | `/api/v1/settings/site-page/{key}` | public | none | 200 | "Data displayed successfully" | For the website. |
| GET | `/api/v1/admin/settings/site-page/{key}` | admin | none | 200 | "Data displayed successfully" | Same data. |
| PUT | `/api/v1/admin/settings/site-page/{key}` | admin | `hero_title` (max 255), `hero_description` (max 1000), `hero_badge` (max 255), `hero_color_from`, `hero_color_to` (`#RRGGBB`), `email`, `phone` (digits, optional leading `+`, spaces, dashes, brackets), `working_hours` (max 255) [V400] | 200 | "Update data successfully" | Only the fields sent change; `null` or `""` clears a text. The first save creates the row. |
| POST | `/api/v1/admin/settings/site-page/{key}/items` | admin | `title` (required, max 255), `description` (max 5000) [V400] | 200 | "Data created successfully" | Added at the end. |
| PUT | `/api/v1/admin/settings/site-page/{key}/items/reorder` | admin | `ids`: every item id of the page once, in the new order [V400 "The selected ids is invalid."] | 200 | "Update data successfully" | Positions become 1, 2, ... |
| PUT | `/api/v1/admin/settings/site-page/{key}/items/{id}` | admin | `title`, `description` (only the fields sent change) [V400] | 200 | "Update data successfully" | 404 for an id of another page or an unknown id. |
| DELETE | `/api/v1/admin/settings/site-page/{key}/items/{id}` | admin | none | 200 | "Data deleted successfully" | The items after it move up one position. 404 as above. |

### Additions of the new API: contact messages (the website's contact form)

New routes, all additive. Table `contact_messages`: `name`, `email`, `phone` (stored as `9665` + 8 digits), `message`, `read_at` (null until the admin first opens the message), `created_at`. Every row is answered in snake_case plus `is_read`.

| Method | Path | Actor | Request | Status | Success message | Notes |
|---|---|---|---|---|---|---|
| POST | `/api/v1/contact-us/messages` | public (no login) | `name` (required, max 255), `email` (optional, an e-mail, max 255), `phone` (optional, a Saudi mobile `05XXXXXXXX`, `5XXXXXXXX` or `9665XXXXXXXX`; spaces, dashes, brackets and a leading `+` are ignored), `message` (required, max 5000) [V422 `{ success, message, errors }`, translated by `lang`] | 201 | "Data created successfully" | `data` = the stored message. No captcha; the app's rate limit applies like on every route (60 requests a minute per visitor IP, then 429 "Too Many Attempts."). |
| GET | `/api/v1/admin/contact-us/messages` | admin | `page`, `per_page` (default 10, max 100), `search` (part of the name, e-mail or phone; a phone typed with `0` or `+966` matches), `status` (`read` / `unread`; any other value lists nothing) | 200 | "Data displayed successfully" | Laravel-style page, newest first. |
| GET | `/api/v1/admin/contact-us/messages/{id}` | admin | none | 200 | "Data displayed successfully" | The message; the first open sets `read_at` (later opens keep it). 404 "not found data" for an unknown id. |
| DELETE | `/api/v1/admin/contact-us/messages/{id}` | admin | none | 200 | "Data deleted successfully" | `data: true`. 404 as above. |

## CMS: footer (3)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/settings/footer/index` | public + localization | `FooterController@index` | none | 200 | "Data displayed successfully" | Footer groups and items. Errors: 500 "Some problem please try again". | api/api.php:112 |
| GET | `/api/v1/admin/settings/footer/index` | admin (`auth:api_admin`) + localization | `FooterController@index` | none | 200 | "Data displayed successfully" | Footer groups and items. Errors: 500 "Some problem please try again". | api/apiAdmin.php:530 |
| POST | `/api/v1/admin/settings/footer/crud` | admin (`auth:api_admin`) + localization | `FooterController@crud` | FooterRequest [V400] | 200 | "ok" | One endpoint that creates / updates / deletes footer groups and items from the body. `data:true`. Footer observers dispatch the auto-translation job. Errors: 500 "Some problem please try again". | api/apiAdmin.php:532 |

## CMS: menus (6)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/settings/menu/index/{type}` | public + localization | `MenuController@index` | IndexRequest [V400] | 200 | "Data displayed successfully" | Menus of `{type}` (validated by `IndexRequest`). Errors: 500 "Some problem please try again". | api/api.php:121 |
| GET | `/api/v1/admin/settings/menu/index/{type}` | admin (`auth:api_admin`) + localization | `MenuController@index` | IndexRequest [V400] | 200 | "Data displayed successfully" | Menus of `{type}` (validated by `IndexRequest`). Errors: 500 "Some problem please try again". | api/apiAdmin.php:497 |
| POST | `/api/v1/admin/settings/menu/add` | admin (`auth:api_admin`) + localization | `MenuController@add` | AddRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:499 |
| POST | `/api/v1/admin/settings/menu/update/{id}` | admin (`auth:api_admin`) + localization | `MenuController@update` | UpdateRequest [V400] | 200 | "Update data successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:501 |
| POST | `/api/v1/admin/settings/menu/updateRanking` | admin (`auth:api_admin`) + localization | `MenuController@updateRanking` | UpdateRankingRequest [V400] | 200 | "Data displayed successfully" | Message literally "Data displayed successfully", `data:true`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:503 |
| DELETE | `/api/v1/admin/settings/menu/delete/{id}` | admin (`auth:api_admin`) + localization | `MenuController@delete` | DeleteRequest [V400] | 200 | "Data deleted successfully" | `data:true`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:505 |

## Units (wizard and management) (33)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| DELETE | `/api/v1/business/unit/{id}` | business (`auth:api`) + localization | `UnitController@deleteUnit` | none | 200 | "Data deleted successfully" | Not found → 404 "not found data". Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:131 |
| GET | `/api/v1/business/unit` | business (`auth:api`) + localization | `UnitController@displayAllUnits` | none | 200 | "Data displayed successfully" | `per_page` default 8. Filters `num_person_guest, reservation_type, lng/lat box, min_price, max_price, asc`. Units of the current owner. Errors: 500 "Some problem please try again". | api/apiBusiness.php:133 |
| GET | `/api/v1/business/unit/show/{id}` | business (`auth:api`) + localization | `UnitController@showUnitById` | ShowUnitRequest [V400] | 200 | "Data displayed successfully" | `ShowUnitRequest` validates the path id. Errors: 500 "Some problem please try again". | api/apiBusiness.php:135 |
| PUT | `/api/v1/business/unit/update/{id}` | business (`auth:api`) + localization | `UnitController@update` | UpdateUnitRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:137 |
| PUT | `/api/v1/business/unit/updateCategory/{id}` | business (`auth:api`) + localization | `UnitController@updateUnitCategory` | UpdateCategoryUnitRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:139 |
| PUT | `/api/v1/business/unit/updateTypewithMainInfo/{id}` | business (`auth:api`) + localization | `UnitController@updateUnitTypewithMainInfo` | UpdateUnitTypeMainInfoRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:141 |
| PUT | `/api/v1/business/unit/updateFeatures/{id}` | business (`auth:api`) + localization | `UnitController@updateUnitFeatures` | UpdateUnitFeaturesRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:143 |
| PUT | `/api/v1/business/unit/updateExceptions/{id}` | business (`auth:api`) + localization | `UnitController@updateUnitExceptions` | UpdateUnitExceptionsRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:145 |
| PUT | `/api/v1/business/unit/updateServices/{id}` | business (`auth:api`) + localization | `UnitController@updateUnitServices` | none | 200 | "Update data successfully" | No FormRequest (raw request). Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:147 |
| PUT | `/api/v1/business/unit/updateMainItems/{id}` | business (`auth:api`) + localization | `UnitController@updateUnitMainItems` | UpdateUnitMainDescriptionRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:149 |
| PUT | `/api/v1/business/unit/updateImages/{id}` | business (`auth:api`) + localization | `UnitController@updateUnitImages` | none | 200 | "Update data successfully" | No FormRequest; multipart images stored on `do_spaces` (WebP), old ones deleted per request. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:151 |
| PUT | `/api/v1/business/unit/updateStatus/{id}` | business (`auth:api`) + localization | `UnitController@updateUnitStatus` | UpdateUnitStatusRequest [V400] | 200 | "Update data successfully" | `data` = bool result. `active` only for a unit an admin accepted (`accept_by_admin = accepted`); `inactive` / `refuse` as before. Errors: 422 key `catalog.unit_not_accepted` ("The unit can be activated only after the administration approves it."); 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:153 |
| PUT | `/api/v1/business/unit/updateReservationStatus/{id}` | business (`auth:api`) + localization | `UnitController@updateUnitReservationStatus` | UpdateUnitReservationStatusRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:155 |
| GET | `/api/v1/business/unit/Names` | business (`auth:api`) + localization | `UnitController@unitsNames` | none | 200 | "Data displayed successfully" | `per_page` default 8. Marked unused in the route file. Errors: 500 "Some problem please try again". | api/apiBusiness.php:157 |
| GET | `/api/v1/business/unit/configUnitsForOwner` | business (`auth:api`) + localization | `UnitController@configUnitsForOwner` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Lookups for the owner's unit forms. Errors: 500 "Some problem please try again". | api/apiBusiness.php:159 |
| POST | `/api/v1/business/unit/addMedia/{unit_id}` | business (`auth:api`) + localization | `UnitController@storeVideoUnit` | saveUnitVideoRequest [V400] | 200 | "ok" | Multipart video stored on `do_spaces` (`storeVideo`). Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:161 |
| GET | `/api/v1/business/unit/showUnitByIdWithExtraDetails/{unit_id}` | business (`auth:api`) + localization | `UnitController@showUnitByIdWithExtraDetails` | none | 200 | "Data displayed successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:163 |
| PUT | `/api/v1/business/unit/updateTimingData/{unit_id}` | business (`auth:api`) + localization | `UnitController@updateTimingData` | UpdateTimingData [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:165 |
| PUT | `/api/v1/business/unit/updateLongPriceUnit/{unit_id}` | business (`auth:api`) + localization | `UnitController@updateLongPriceUnit` | updateLongPriceUnitRequest [V400] | 200 | "ok" | Long-stay prices (weekly / monthly) per unit. `data` = validated input. Errors: 500 "Some problem please try again". | api/apiBusiness.php:167 |
| GET | `/api/v1/business/unit/allLongPrices` | business (`auth:api`) + localization | `UnitController@allLongPrices` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Long-stay price types lookup. Errors: 500 "Some problem please try again". | api/apiBusiness.php:169 |
| PUT | `/api/v1/admin/unit/acceptUnit/{id}` | admin (`auth:api_admin`) + localization | `UnitController@acceptUnit` | acceptUnitRequest [V400] | 200 | "Update data successfully" | Admin: body `status` `accepted`/`refused` + `message`; sets `accept_by_admin`, `message_of_admin`, unit `status` `active`/`refuse`; `GeneralEvent` "وحدة مقبولة" / "وحدة مرفوضة" to the owner + `notifications` row. Errors: 500 "Some problem please try again". | api/apiAdmin.php:233 |
| GET | `/api/v1/admin/unit/notAccepted` | admin (`auth:api_admin`) + localization | `UnitController@AllUnitsNotAccepted` | none | 200 | "ok" | `per_page` default 8. Units waiting for admin approval. Errors: 500 "Some problem please try again". | api/apiAdmin.php:235 |
| DELETE | `/api/v1/admin/unit/{id}` | admin (`auth:api_admin`) + localization | `UnitController@deleteUnit` | none | 200 | "Data deleted successfully" | Not found → 404 "not found data". Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:244 |
| GET | `/api/v1/admin/unit/show/{id}` | admin (`auth:api_admin`) + localization | `UnitController@showUnitById` | ShowUnitRequest [V400] | 200 | "Data displayed successfully" | `ShowUnitRequest` validates the path id. Errors: 500 "Some problem please try again". | api/apiAdmin.php:246 |
| PUT | `/api/v1/admin/unit/update/{id}` | admin (`auth:api_admin`) + localization | `UnitController@update` | UpdateUnitRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:248 |
| PUT | `/api/v1/admin/unit/updateTypewithMainInfo/{id}` | admin (`auth:api_admin`) + localization | `UnitController@updateUnitTypewithMainInfo` | UpdateUnitTypeMainInfoRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:250 |
| PUT | `/api/v1/admin/unit/updateCategory/{id}` | admin (`auth:api_admin`) + localization | `UnitController@updateUnitCategory` | UpdateCategoryUnitRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:252 |
| PUT | `/api/v1/admin/unit/updateFeatures/{id}` | admin (`auth:api_admin`) + localization | `UnitController@updateUnitFeatures` | UpdateUnitFeaturesRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:254 |
| PUT | `/api/v1/admin/unit/updateExceptions/{id}` | admin (`auth:api_admin`) + localization | `UnitController@updateUnitExceptions` | UpdateUnitExceptionsRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:256 |
| PUT | `/api/v1/admin/unit/updateServices/{id}` | admin (`auth:api_admin`) + localization | `UnitController@updateUnitServices` | none | 200 | "Update data successfully" | No FormRequest (raw request). Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:258 |
| PUT | `/api/v1/admin/unit/updateMainItems/{id}` | admin (`auth:api_admin`) + localization | `UnitController@updateUnitMainItems` | UpdateUnitMainDescriptionRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:260 |
| PUT | `/api/v1/admin/unit/updateImages/{id}` | admin (`auth:api_admin`) + localization | `UnitController@updateUnitImages` | none | 200 | "Update data successfully" | No FormRequest; multipart images stored on `do_spaces` (WebP), old ones deleted per request. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:262 |
| PUT | `/api/v1/admin/unit/updateStatus/{id}` | admin (`auth:api_admin`) + localization | `UnitController@updateUnitStatus` | UpdateUnitStatusRequest [V400] | 200 | "Update data successfully" | `data` = bool result. The admin can set any status (no acceptance check). Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:264 |

## Features (lookup for the add-property wizard) (2)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/allFeatures` | business (`auth:api`) + localization | `UnitFeatureController@allFeatures` | none | 200 | "Data displayed successfully" | Features for the add-property wizard. Errors: 500 "Some problem please try again". | api/apiBusiness.php:179 |
| GET | `/api/v1/admin/allFeatures` | admin (`auth:api_admin`) + localization | `UnitFeatureController@allFeatures` | none | 200 | "Data displayed successfully" | Features for the add-property wizard. Errors: 500 "Some problem please try again". | api/apiAdmin.php:274 |

## Complaints and complaint reasons (9)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/complaint/FiltersAndSearch` | business (`auth:api`) + localization | `UnitComplaintController@indexUnitComplaintWithFiltersAndSearch` | none | 200 | "Data displayed successfully" | `per_page` default 8. Filters `unit_id, complaint, asc, search`. Errors: 500 "Some problem please try again". | api/apiBusiness.php:204 |
| POST | `/api/v1/ordinaries/complaint/add` | ordinary (`auth:api_ord`) + localization | `UnitComplaintController@addUnitComplaint` | AddUnitComplaintRequest [V400] | 201 | "Data created successfully" | One complaint per unit and user: duplicate → 400 `backend.add new complaint`. Errors: 400 key `backend.add new complaint`; 500 "Some problem please try again". | api/apiOrdinaries.php:108 |
| GET | `/api/v1/ordinaries/ReasonComplaint` | ordinary (`auth:api_ord`) + localization | `ReasonComplaintController@index` | none | 200 | "Data displayed successfully" | Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:144 |
| DELETE | `/api/v1/admin/PropertySection/complaint/{id}` | admin (`auth:api_admin`) + localization | `UnitComplaintController@deleteUnitComplaint` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:179 |
| GET | `/api/v1/admin/ReasonComplaint` | admin (`auth:api_admin`) + localization | `ReasonComplaintController@index` | none | 200 | "Data displayed successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:191 |
| POST | `/api/v1/admin/ReasonComplaint/add` | admin (`auth:api_admin`) + localization | `ReasonComplaintController@store` | none | 201 | "Data created successfully" | No FormRequest (raw request). Errors: 500 "Some problem please try again". | api/apiAdmin.php:193 |
| DELETE | `/api/v1/admin/ReasonComplaint/{id}` | admin (`auth:api_admin`) + localization | `ReasonComplaintController@delete` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:195 |
| POST | `/api/v1/admin/ReasonComplaint/update/{id}` | admin (`auth:api_admin`) + localization | `ReasonComplaintController@update` | none | 200 | "Update data successfully" | POST used for update; no FormRequest. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:197 |
| GET | `/api/v1/admin/ReasonComplaint/allComplaint` | admin (`auth:api_admin`) + localization | `ReasonComplaintController@displayAllComplaint` | none | 200 | "Data displayed successfully" | `per_page` default 8. Errors: 500 "Some problem please try again". | api/apiAdmin.php:199 |

## Exciting experiences (24)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/excitingExperience/add` | business (`auth:api`) + localization | `ExcitingExperienceController@storeExcitingExperience` | none | 201 | "Data created successfully" | No FormRequest (raw request), no validation. Errors: 500 "Some problem please try again". | api/apiBusiness.php:230 |
| DELETE | `/api/v1/business/excitingExperience/{id}` | business (`auth:api`) + localization | `ExcitingExperienceController@destroy` | none | 200 | "ok" | Message "ok". Errors: 404 "not found data". | api/apiBusiness.php:232 |
| POST | `/api/v1/business/excitingExperience/addCommentToExcitingExperience` | business (`auth:api`) + localization | `ExcitingExperienceController@addCommentToExcitingExperience` | - | 500 | (controller method does not exist) | **BROKEN: controller method does not exist (BadMethodCallException → 500).** Method exists only on `CommentController` (the ordinaries route uses that one). | api/apiBusiness.php:234 |
| GET | `/api/v1/business/excitingExperience/{id}` | business (`auth:api`) + localization | `ExcitingExperienceController@showExcitingExperience` | none | 200 | "Data displayed successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:236 |
| GET | `/api/v1/business/excitingExperience` | business (`auth:api`) + localization | `ExcitingExperienceController@indexExcitingExperience` | none | 200 | "Data displayed successfully" |  | api/apiBusiness.php:238 |
| PUT | `/api/v1/business/excitingExperience/updateStatus/{id}` | business (`auth:api`) + localization | `ExcitingExperienceController@updateExcitingExperienceStatus` | UpdateExcitingExperienceStatusRequest [V400] | 200 | "ok" | Errors: 404 "not found data". | api/apiBusiness.php:240 |
| GET | `/api/v1/business/excitingExperience/configData` | business (`auth:api`) + localization | `ExcitingExperienceController@configDataExcitingExperience` | none | 200 | "ok" | **SHADOWED** by `GET /api/v1/business/excitingExperience/{id}` (api/apiBusiness.php:236, registered first): such requests never reach this method. Lookups for the experience form. Effectively unreachable in the old API. | api/apiBusiness.php:242 |
| GET | `/api/v1/business/getCategoryWithChild` | business (`auth:api`) + localization | `ExperiencesCategoryController@getCategoryWithChild` | none | 200 | "Data displayed successfully" | Categories with children. Errors: 500 "Some problem please try again". | api/apiBusiness.php:252 |
| GET | `/api/v1/admin/ExcitingExperiencesSection/Category/index` | admin (`auth:api_admin`) + localization | `ExperiencesCategoryController@indexCategories` | none | 200 | "Data displayed successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:292 |
| POST | `/api/v1/admin/ExcitingExperiencesSection/Category/add` | admin (`auth:api_admin`) + localization | `ExperiencesCategoryController@addCategory` | AddCategoryRequest [V422] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:294 |
| POST | `/api/v1/admin/ExcitingExperiencesSection/Category/update/{id}` | admin (`auth:api_admin`) + localization | `ExperiencesCategoryController@updateCategory` | UpdateCategoryRequest [V422] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:296 |
| DELETE | `/api/v1/admin/ExcitingExperiencesSection/Category/delete/{id}` | admin (`auth:api_admin`) + localization | `ExperiencesCategoryController@deleteCategory` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:298 |
| GET | `/api/v1/admin/ExcitingExperiencesSection/Feature/index` | admin (`auth:api_admin`) + localization | `ExperiencesFeatureController@indexFeatures` | none | 200 | "Data displayed successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:308 |
| POST | `/api/v1/admin/ExcitingExperiencesSection/Feature/add` | admin (`auth:api_admin`) + localization | `ExperiencesFeatureController@addFeature` | AddFeatureRequest [V422] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:310 |
| POST | `/api/v1/admin/ExcitingExperiencesSection/Feature/update/{id}` | admin (`auth:api_admin`) + localization | `ExperiencesFeatureController@updateFeature` | UpdateFeatureRequest [V422] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:312 |
| DELETE | `/api/v1/admin/ExcitingExperiencesSection/Feature/delete/{id}` | admin (`auth:api_admin`) + localization | `ExperiencesFeatureController@deleteFeature` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:314 |
| GET | `/api/v1/admin/ExcitingExperiencesSection/Language/index` | admin (`auth:api_admin`) + localization | `ExperiencesLanguageController@indexLanguages` | none | 200 | "Data displayed successfully" | `per_page` default 8. Errors: 500 "Some problem please try again". | api/apiAdmin.php:324 |
| POST | `/api/v1/admin/ExcitingExperiencesSection/Language/add` | admin (`auth:api_admin`) + localization | `ExperiencesLanguageController@addLanguage` | AddLanguageRequest [V422] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:326 |
| POST | `/api/v1/admin/ExcitingExperiencesSection/Language/update/{id}` | admin (`auth:api_admin`) + localization | `ExperiencesLanguageController@updateLanguage` | UpdateLanguageRequest [V422] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:328 |
| DELETE | `/api/v1/admin/ExcitingExperiencesSection/Language/delete/{id}` | admin (`auth:api_admin`) + localization | `ExperiencesLanguageController@deleteLanguage` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:330 |
| GET | `/api/v1/admin/ExcitingExperiencesSection/Exception/index` | admin (`auth:api_admin`) + localization | `ExperiencesExceptionController@indexExceptions` | none | 200 | "Data displayed successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:340 |
| POST | `/api/v1/admin/ExcitingExperiencesSection/Exception/add` | admin (`auth:api_admin`) + localization | `ExperiencesExceptionController@addException` | AddExceptionRequest [V422] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:342 |
| POST | `/api/v1/admin/ExcitingExperiencesSection/Exception/update/{id}` | admin (`auth:api_admin`) + localization | `ExperiencesExceptionController@updateException` | UpdateExceptionRequest [V422] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:344 |
| DELETE | `/api/v1/admin/ExcitingExperiencesSection/Exception/delete/{id}` | admin (`auth:api_admin`) + localization | `ExperiencesExceptionController@deleteException` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:346 |

## Blocked dates (3)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/addBlockedDate/{id}` | business (`auth:api`) + localization | `BlockedDateController@store` | BlockedDateRequest [V400] | 201 | "Data created successfully" | Blocked period for unit `{id}`. On exception: 400 with the exception message (global `errorResponse`). Errors: 500 `$e->getMessage()`. | api/apiBusiness.php:318 |
| GET | `/api/v1/business/indexBlockedDate/{id}` | business (`auth:api`) + localization | `BlockedDateController@index` | none | 200 | "Data displayed successfully" | Blocked dates of unit `{id}`. Errors: 500 "Some problem please try again". | api/apiBusiness.php:320 |
| POST | `/api/v1/business/deleteBlockedDate/{id}` | business (`auth:api`) + localization | `BlockedDateController@destroy` | none | 200 | "Data deleted successfully" | POST used for delete; `{id}` is the unit id, body selects the blocked dates; no FormRequest. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:322 |

## Unit prices (6)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/PriceInterfaceSection/showUnitPrice/{id}` | business (`auth:api`) + localization | `UnitPriceController@showUnitPrice` | none | 200 | "Data displayed successfully" | Day / hour prices of the unit. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:359 |
| POST | `/api/v1/business/PriceInterfaceSection/updateUnitPrice/{id}` | business (`auth:api`) + localization | `UnitPriceController@updateUnitPrice` | UpdateUnitPriceRequest [V400] | 200 | "Update data successfully" | POST used for update. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:361 |
| GET | `/api/v1/business/PriceInterfaceSection/displayAllUnitsWithPrice` | business (`auth:api`) + localization | `UnitPriceController@displayAllUnitsWithPrice` | none | 200 | "Data displayed successfully" | `per_page` default 8. Units with their long-stay prices. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:363 |
| GET | `/api/v1/admin/PriceInterfaceSection/showUnitPrice/{id}` | admin (`auth:api_admin`) + localization | `UnitPriceController@showUnitPrice` | none | 200 | "Data displayed successfully" | Day / hour prices of the unit. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:428 |
| POST | `/api/v1/admin/PriceInterfaceSection/updateUnitPrice/{id}` | admin (`auth:api_admin`) + localization | `UnitPriceController@updateUnitPrice` | UpdateUnitPriceRequest [V400] | 200 | "Update data successfully" | POST used for update. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:429 |
| GET | `/api/v1/admin/PriceInterfaceSection/indexUnitPrices` | admin (`auth:api_admin`) + localization | `UnitPriceController@indexUnitPrices` | none | 200 | "Data displayed successfully" | `per_page` default 8. Filter `name`. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:430 |

## Banks (lookup) (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/bank` | business (`auth:api`) + localization | `BankController@index` | none | 200 | "Data displayed successfully" | `per_page` default 8. Bank names lookup (`banks`), filter `search`. Errors: 500 "Some problem please try again". | api/apiBusiness.php:624 |
| POST | `/api/v1/admin/bank` | admin (`auth:api_admin`) + localization | `BankController@add` | addUpdateBankRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:603 |
| PUT | `/api/v1/admin/bank/{id}` | admin (`auth:api_admin`) + localization | `BankController@update` | addUpdateBankRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:604 |
| DELETE | `/api/v1/admin/bank/delete/{id}` | admin (`auth:api_admin`) + localization | `BankController@delete` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:605 |
| GET | `/api/v1/admin/bank` | admin (`auth:api_admin`) + localization | `BankController@index` | none | 200 | "Data displayed successfully" | `per_page` default 8. Bank names lookup (`banks`), filter `search`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:606 |

## Favorites (7)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/ordinaries/favorite/index` | ordinary (`auth:api_ord`) + localization | `FavoriteController@index` | none | 200 | "Data displayed successfully" | Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:86 |
| POST | `/api/v1/ordinaries/favorite/add` | ordinary (`auth:api_ord`) + localization | `FavoriteController@add` | AddFavoriteRequest [V400] | 201 | "ok" | Returns **201** "ok". Favorites are lists (folders) of units with notes. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiOrdinaries.php:88 |
| GET | `/api/v1/ordinaries/favorite/show/{id}` | ordinary (`auth:api_ord`) + localization | `FavoriteController@show` | ShowFavoriteRequest [V400] | 200 | "Data displayed successfully" | Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:90 |
| POST | `/api/v1/ordinaries/favorite/updateFavorite` | ordinary (`auth:api_ord`) + localization | `FavoriteController@updateFavorite` | UpdateFavoriteRequest [V422] | 200 | "Update data successfully" | Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:92 |
| DELETE | `/api/v1/ordinaries/favorite/deleteFavorite/{idFavorite}` | ordinary (`auth:api_ord`) + localization | `FavoriteController@deleteFavorite` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiOrdinaries.php:94 |
| DELETE | `/api/v1/ordinaries/favorite/deleteUnit/{idUnit}` | ordinary (`auth:api_ord`) + localization | `FavoriteController@deleteUnit` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiOrdinaries.php:96 |
| POST | `/api/v1/ordinaries/favorite/addNote` | ordinary (`auth:api_ord`) + localization | `FavoriteController@addNoteToFavoriteUnit` | addNoteToFavoriteUnitRequest [V400] | 200 | "Data created successfully" | Status 200 with "Data created successfully". Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:98 |

### Additions of the new API: favourite lists, notes and recently viewed units (web, design A08)

New routes, all additive; the seven `ordinaries/favorite/*` routes above keep working as they did (the apps). Both use the same tables: a list is a `favorites` row with `status` false (`name` = `group_name`), its units are `unit_favorite` rows with their `note`. Differences of the new routes: a unit may be in **several** lists (the old `add` still takes it out of the tenant's other lists), a list name is unique per tenant (case ignored) and has at most 50 characters, a note at most 200 (empty = none). The automatic "recently viewed" list of the apps (`status` true) is never listed or changed here.

Every route needs a tenant token (401 otherwise) and only reads or changes the tenant's own lists: another tenant's list (or an unknown or malformed id) answers 404 "not found data". Field errors are 422 `{ success, message, errors }`, translated by `lang`. A list is answered as `{ id, name, units_count, cover_image, created_at, updated_at }` (+ `has_unit` when asked): `units_count` and `cover_image` (stored path of the newest shown unit's `main-image`, else its first photo, else null) count only the units the public search lists (active, accepted, complete, not deleted, on a complete property); a unit that is switched off later stays in the list but is not shown or counted. Units are answered as the stay cards of `displayActiveUnits` (same fields, `favorite_status` of the tenant).

| Method | Path | Actor | Request | Status | Success message | Notes |
|---|---|---|---|---|---|---|
| GET | `/api/v1/ordinaries/favorite-lists` | ordinary | `unit_id` (optional query) | 200 | "Data displayed successfully" | The tenant's lists, oldest first. With `unit_id`, each list has `has_unit` (whether it holds that unit): the heart's «إضافة الى». |
| POST | `/api/v1/ordinaries/favorite-lists` | ordinary | `name` (required, trimmed, max 50, unique per tenant: 422 «لديك قائمة بهذا الاسم. اختر اسمًا آخر.»), `unit_id` (optional: a listed unit, else 422 `exists`) [V422] | 201 | "Data created successfully" | The new list; with `unit_id` the unit is put in it at once (the first heart of a tenant without lists). |
| GET | `/api/v1/ordinaries/favorite-lists/{id}` | ordinary | none | 200 | "Data displayed successfully" | The list plus `units`: its shown units, newest added first, each a stay card plus `note` (null = none) and `added_at`. |
| PUT | `/api/v1/ordinaries/favorite-lists/{id}` | ordinary | `name` (same rules; the list's own name again is fine) [V422] | 200 | "Update data successfully" | The renamed list. |
| DELETE | `/api/v1/ordinaries/favorite-lists/{id}` | ordinary | none | 200 | "Data deleted successfully" | `data: true`. The list and its rows go; the units are untouched. |
| POST | `/api/v1/ordinaries/favorite-lists/{id}/units` | ordinary | `unit_id` (required, a listed unit, else 422 `exists`) [V422] | 201 | "Data created successfully" | Puts the unit in the list (already there: no change). Answers the list. |
| PUT | `/api/v1/ordinaries/favorite-lists/{id}/units/{unitId}` | ordinary | `note` (optional, max 200; empty or missing clears it) [V422] | 200 | "Update data successfully" | `{ list_id, unit_id, note }`. 404 when the unit is not in the list. |
| DELETE | `/api/v1/ordinaries/favorite-lists/{id}/units/{unitId}` | ordinary | none | 200 | "Data deleted successfully" | Takes the unit out of this list only. Answers the list. 404 when it was not in it. |
| GET | `/api/v1/ordinaries/favorite-units` | ordinary | none | 200 | "Data displayed successfully" | `{ unit_ids }`: every unit in the tenant's lists (the filled hearts of the stay cards). |
| POST | `/api/v1/ordinaries/recent-views` | ordinary | `unit_id` (required, a unit that is not deleted, else 422 `exists`) [V422] | 201 | "Data created successfully" | The web's stay page was shown: the unit becomes the tenant's newest view (table `unit_views`, one row per unit, the newest 20 per tenant are kept; guests store nothing). `{ unit_id, viewed_at }`. Called by the page once it is on the screen: `GET showUnitById/{id}` also runs for the web's link prefetches, so it does not store this view (its old view count and the apps' 10-day "recently viewed" list are unchanged). |
| GET | `/api/v1/ordinaries/recent-views` | ordinary | none | 200 | "Data displayed successfully" | «شوهدت مؤخراً»: the units the tenant opened, newest first, as stay cards plus `viewed_at`; hidden units are left out. |

## Comments (3)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/ordinaries/storeComment` | ordinary (`auth:api_ord`) + localization | `CommentController@store` | CommentRequest [V422] | 201 | "Data created successfully" | Ordinary user comment. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:117 |
| GET | `/api/v1/ordinaries/getAllComments` | ordinary (`auth:api_ord`) + localization | `CommentController@index` | none | 200 | "Data displayed successfully" | Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:118 |
| POST | `/api/v1/ordinaries/addCommentToExcitingExperience` | ordinary (`auth:api_ord`) + localization | `CommentController@addCommentToExcitingExperience` | AddComment [V400] | 201 | "Data created successfully" | `data` = bool. Errors: 500 "Some problem please try again". | api/apiOrdinaries.php:119 |

## Admin: unit exceptions (rules) (7)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/admin/PropertySection/exceptions` | admin (`auth:api_admin`) + localization | `ExceptionController@index` | ExceptionRequest [V400] | 200 | "Data displayed successfully" | `ExceptionRequest` carries `per_page`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:73 (resource) |
| GET | `/api/v1/admin/PropertySection/exceptions/create` | admin (`auth:api_admin`) + localization | `ExceptionController@create` | - | 500 | (controller method does not exist) | **BROKEN: controller method does not exist (BadMethodCallException → 500).** Generated by `Route::resource` (web-style form route); method missing. | api/apiAdmin.php:73 (resource) |
| POST | `/api/v1/admin/PropertySection/exceptions` | admin (`auth:api_admin`) + localization | `ExceptionController@store` | ExceptionRequest [V400] | 200 | "Data displayed successfully" | Message literally "Data displayed successfully", `data:true`, status 200. Errors: 500 "Some problem please try again". | api/apiAdmin.php:73 (resource) |
| GET | `/api/v1/admin/PropertySection/exceptions/{exception}` | admin (`auth:api_admin`) + localization | `ExceptionController@show` | ExceptionRequest [V400] | 200 | "Data displayed successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:73 (resource) |
| GET | `/api/v1/admin/PropertySection/exceptions/{exception}/edit` | admin (`auth:api_admin`) + localization | `ExceptionController@edit` | - | 500 | (controller method does not exist) | **BROKEN: controller method does not exist (BadMethodCallException → 500).** Generated by `Route::resource` (web-style form route); method missing. | api/apiAdmin.php:73 (resource) |
| PUT\|PATCH | `/api/v1/admin/PropertySection/exceptions/{exception}` | admin (`auth:api_admin`) + localization | `ExceptionController@update` | ExceptionRequest [V400] | 200 | "Data displayed successfully" | Message "Data displayed successfully", `data:true`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:73 (resource) |
| DELETE | `/api/v1/admin/PropertySection/exceptions/{exception}` | admin (`auth:api_admin`) + localization | `ExceptionController@destroy` | ExceptionRequest [V400] | 200 | "Data displayed successfully" | Message "Data displayed successfully", `data:true`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:73 (resource) |

## Admin: unit categories (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/admin/PropertySection/Category` | admin (`auth:api_admin`) + localization | `UnitCategoryController@indexCategories` | none | 200 | "Data displayed successfully" | Ordered by `sort_number`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:82 |
| POST | `/api/v1/admin/PropertySection/Category/add` | admin (`auth:api_admin`) + localization | `UnitCategoryController@addCategory` | AddRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:84 |
| POST | `/api/v1/admin/PropertySection/Category/update/{id}` | admin (`auth:api_admin`) + localization | `UnitCategoryController@updateCategory` | UpdateRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:86 |
| DELETE | `/api/v1/admin/PropertySection/Category/{id}/{status}` | admin (`auth:api_admin`) + localization | `UnitCategoryController@deleteCategory` | DeleteRequest [V400] | 200 | "Data deleted successfully" | Path `{status}` is not used by the controller. Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:88 |
| POST | `/api/v1/admin/PropertySection/Category/updateSort` | admin (`auth:api_admin`) + localization | `UnitCategoryController@updateSort` | SortRequest [V400] | 200 | "Update data successfully" | Body `ids[]`, `sort_number[]`. Uses the global helper: message "Update data successfully", `data:null`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:89 |

## Admin: unit types and their main info (9)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/admin/PropertySection/Type` | admin (`auth:api_admin`) + localization | `UnitTypeController@indexTypes` | none | 200 | "Data displayed successfully" | `per_page` default 8. Errors: 500 "Some problem please try again". | api/apiAdmin.php:100 |
| POST | `/api/v1/admin/PropertySection/Type/add` | admin (`auth:api_admin`) + localization | `UnitTypeController@addType` | AddRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:102 |
| POST | `/api/v1/admin/PropertySection/Type/update/{id}` | admin (`auth:api_admin`) + localization | `UnitTypeController@updateType` | UpdateRequest [V400] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:104 |
| DELETE | `/api/v1/admin/PropertySection/Type/{id}` | admin (`auth:api_admin`) + localization | `UnitTypeController@deleteType` | DeleteRequest [V400] | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:106 |
| GET | `/api/v1/admin/PropertySection/Type/getTypeUnitwithMainInfo/{id}` | admin (`auth:api_admin`) + localization | `UnitTypeController@getTypeUnitWithMainInfo` | none | 200 | "Data displayed successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:107 |
| POST | `/api/v1/admin/PropertySection/Type/updateSort` | admin (`auth:api_admin`) + localization | `UnitTypeController@updateSort` | SortRequest [V400] | 200 | "Update data successfully" | Body `ids[]`, `sort_number[]`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:108 |
| GET | `/api/v1/admin/PropertySection/MainInfoForType/index/{id}` | admin (`auth:api_admin`) + localization | `MainInfoForTypeController@indexMainInfoForType` | none | 200 | "Data displayed successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:114 |
| POST | `/api/v1/admin/PropertySection/MainInfoForType/add` | admin (`auth:api_admin`) + localization | `MainInfoForTypeController@addMainInfoForType` | AddRequest [V422] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:116 |
| DELETE | `/api/v1/admin/PropertySection/MainInfoForType/{mainInfoId}/{typeId}` | admin (`auth:api_admin`) + localization | `MainInfoForTypeController@deleteMainInfoForType` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:118 |

## Admin: main descriptions, main info, features (12)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/admin/PropertySection/MainDescription/index` | admin (`auth:api_admin`) + localization | `UnitMainDescriptionController@indexMainDescriptions` | none | 200 | "Data displayed successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:129 |
| POST | `/api/v1/admin/PropertySection/MainDescription/add` | admin (`auth:api_admin`) + localization | `UnitMainDescriptionController@addMainDescription` | AddRequest [V422] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:131 |
| POST | `/api/v1/admin/PropertySection/MainDescription/update/{id}` | admin (`auth:api_admin`) + localization | `UnitMainDescriptionController@updateMainDescription` | UpdateRequest [V422] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:133 |
| DELETE | `/api/v1/admin/PropertySection/MainDescription/delete/{id}` | admin (`auth:api_admin`) + localization | `UnitMainDescriptionController@deleteMainDescription` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:135 |
| GET | `/api/v1/admin/PropertySection/MainInfo/index` | admin (`auth:api_admin`) + localization | `UnitMainInfoController@indexMainInfos` | none | 200 | "Data displayed successfully" | `per_page` default 8. Errors: 500 "Some problem please try again". | api/apiAdmin.php:146 |
| POST | `/api/v1/admin/PropertySection/MainInfo/add` | admin (`auth:api_admin`) + localization | `UnitMainInfoController@addMainInfo` | AddRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:148 |
| POST | `/api/v1/admin/PropertySection/MainInfo/update/{id}` | admin (`auth:api_admin`) + localization | `UnitMainInfoController@updateMainInfo` | UpdateRequest [V422] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:150 |
| DELETE | `/api/v1/admin/PropertySection/MainInfo/delete/{id}` | admin (`auth:api_admin`) + localization | `UnitMainInfoController@deleteMainInfo` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:152 |
| GET | `/api/v1/admin/PropertySection/Feature/index` | admin (`auth:api_admin`) + localization | `UnitFeatureController@indexFeatures` | none | 200 | "Data displayed successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:163 |
| POST | `/api/v1/admin/PropertySection/Feature/add` | admin (`auth:api_admin`) + localization | `UnitFeatureController@addFeature` | AddRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:165 |
| POST | `/api/v1/admin/PropertySection/Feature/update/{id}` | admin (`auth:api_admin`) + localization | `UnitFeatureController@updateFeature` | UpdateRequest [V422] | 200 | "Update data successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:167 |
| DELETE | `/api/v1/admin/PropertySection/Feature/delete/{id}` | admin (`auth:api_admin`) + localization | `UnitFeatureController@deleteFeature` | none | 200 | "Data deleted successfully" | Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiAdmin.php:169 |

## Changes for the web user dashboard

- `GET ordinaries/review`: new optional `search` (rating, readable number, review text or unit title, case-insensitive). Still only the caller's own reviews.

## Additions of the new API: business calendar (4)

The web business calendar ("التقويم"). All routes are business (`auth:api`) + localization and answer
another owner's unit, or an unknown one, with 404 "not found data". Validation errors are 422
`{ success, message, errors }`. The calendar also uses existing routes: the minimum / maximum nights and
the availability window go through `PUT business/unit/updateTimingData/{unit_id}`, a discount percent
through `PUT business/unit/updateLongPriceUnit/{unit_id}` (`price` adds it, `updated_price` changes it,
`deleted_price` turns it off).

| Method | Path | Request | Status | Success message | Notes |
|---|---|---|---|---|---|
| GET | `/api/v1/business/calendar/units` | none | 200 | "Data displayed successfully" | The owner's complete units of complete properties, property then unit: `id`, `title`, `property_id`, `property_name`, `rent_type` (`day` / `hour`). |
| GET | `/api/v1/business/calendar/{unit}` | `month` (`Y-m`, default this month, app time zone) | 200 | "Data displayed successfully" | `unit`: `title`, `property_name`, `rent_type`, `base_price` (`prices.price`), `hour_price`, `less_time_reservation`, `more_time_reservation` (0 = no limit), `availability_window` (months, text), `discounts` (every `long_prices` row, oldest first: `id`, `key`, `name`, `num_day`, `enabled` = the unit has it, `percent` or null) and `enabled_discounts`. `month`, `today` and `days`: per day `date`, `price` (before discounts), `source` (`day` = its own price, `weekend` = the Thursday / Friday / Saturday price of a day unit, `base`), `day_price`, `blocked` (a whole-day block), `blocked_hours` (a part-day block of an hour unit), `past`, and `booking` `{ id, unique_id, guest }` when an accepted or payment-pending booking holds the day (else null). |
| PUT | `/api/v1/business/calendar/{unit}/days` | `from` (`Y-m-d`), `to` (optional, `Y-m-d`, at most 366 days), `status` (`available` / `blocked`), `price` (money, 2 decimals; null or "" removes the day's own price); `status` or `price` required | 200 | "Update data successfully" | Changes every day from `from` to `to`; days a booking holds are skipped. `blocked` writes a whole-day `blocked_dates` row (also on an hour unit), `available` removes the day's rows; `price` is a `unit_day_prices` row. Answer: `changed`, `skipped_booked` and the new `days` (as above). 422 for a past `from` (app time zone), `to` before `from`, neither `status` nor `price`, or a bad value. |
| PUT | `/api/v1/business/calendar/{unit}/base-price` | `price` (money, 2 decimals) | 200 | "Update data successfully" | Sets `prices.price` (a day unit's night price, an hour unit's hour price); a unit without a price row gets one (`type` day). Answer `{ base_price }`. |

Price engine: a night of a day booking costs its `unit_day_prices` price when it has one, else the
weekend price of its weekday, else `prices.price`; the hours of an hour booking cost the price of their
date when the booking takes `prices.price` (no `hour_price`). The discounts (deal, new-property
promotion, long stay, offer, coupon, owner discount) apply on top as before. In
`CalculateTheReservationPrice`, a night with its own price is a `days` group of its own keyed by its date
(`"2026-12-10": { beforePrice, afterPrice, count, ... }`); units without date prices answer exactly as
before.

## Changes for the QA fixes (2026-12-13, owner-approved)

Each rule only checks what a request sends, so the app's step-by-step wizard keeps working. Errors use the
route's validation style (400 `{ message }` on these routes) and are translated (`lang`).

- Letters: `nameProperty`, `nameUnit`, a unit `title`, `location.city` and `location.street`, when filled, need
  at least one Arabic or Latin letter (`..` or `12` is refused, `needs_letter`). Routes: `business/property/add`,
  `updatePropertyUnit`, `property/update/{id}`, `unit/update/{id}` (business and admin).
- Unit number: `num_unit` is unique within its property (trimmed, case ignored, deleted units left out;
  `unit_number_taken`), on a new unit of an existing property and on a change of an existing unit. A new property
  starts its own numbers. `num_unit` is saved trimmed.
- Check-in and check-out: a unit sent with `is_complete_unit: 1` needs `access_time` and `leaving_time` (`H:i`),
  sent now or already saved (`required`). Drafts may still leave them for a later step.
- Lookup names in the request language: the rooms (`main_infos` of `business/allFeatures`, `UnitMainInfos`
  translations) and the stay type, unit type and hosting type of the units in `business/property`,
  `property/{id}`, `admin/property` and `business/property/show/{id}`.
- Seed: the Arabic names of the rooms (غرف النوم, دورات المياه, الأسرّة). `npm run seed:names` (or
  `node dist/seed/names.js` in the API image) writes only the names (lookups and known cities): no admin, no rows,
  safe to run again on the shared test server.
