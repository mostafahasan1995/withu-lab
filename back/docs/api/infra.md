# infra: route inventory

21 routes (`api/apiBusiness.php` 2, `api/Common/Location.php` 7, `api/Common/languages_translation.php` 5, `api/Common/exchange_rate_service.php` 7). See [README](README.md) for conventions, guards and how to read this table.

## Temporary media upload (2)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/saveTempMedia` | business (`auth:api`) + localization | `TempMediaController@saveTempMedia` | saveTempMediaRequest [V400] | 200 | "ok" | Multipart `image` or `video`. Stored on disk `do_spaces` under `images/PropertySection/TempMedia` (jpeg/png converted to WebP q75, name `<orig>_compressed_<YmdHis>.webp`; other types stored as is). Row in `temp_media`. `data` = the stored path string (not a full URL). Errors: 404 "not found data"; 500 "Some problem please try again". | api/apiBusiness.php:213 |
| POST | `/api/v1/business/deleteTempMedia` | business (`auth:api`) + localization | `TempMediaController@deleteTempMedia` | none | 200 | "Data deleted successfully" | Body `deleted_images[]` (paths): deletes each file from `do_spaces` and its `temp_media` row. `data` = the request body. Missing `deleted_images` → 500. Errors: 500 "Some problem please try again". | api/apiBusiness.php:214 |

## Cities (location) (7)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/public/cities` | public (no `localization`) | `CityController@index` | none | 200 | "ok" | `per_page` default 8. Filter `search` (name). `cities` translations: `CityObserver` dispatches the auto-translation job on create/update/delete. Errors: 500 "Some problem please try again". | api/Common/Location.php:7 |
| GET | `/api/v1/public/cities/{id}` | public (no `localization`) | `CityController@show` | none | 200 | key `backend.ok` | `data` = city or null. | api/Common/Location.php:8 |
| GET | `/api/v1/admin/cities` | admin (`auth:api_admin`) + localization | `CityController@index` | none | 200 | "ok" | `per_page` default 8. Filter `search` (name). `cities` translations: `CityObserver` dispatches the auto-translation job on create/update/delete. Errors: 500 "Some problem please try again". | api/Common/Location.php:13 |
| GET | `/api/v1/admin/cities/{id}` | admin (`auth:api_admin`) + localization | `CityController@show` | none | 200 | key `backend.ok` | `data` = city or null. | api/Common/Location.php:14 |
| DELETE | `/api/v1/admin/cities/{id}` | admin (`auth:api_admin`) + localization | `CityController@delete` | none | 200 | key `backend.ok` | `data:null`. | api/Common/Location.php:15 |
| POST | `/api/v1/admin/cities` | admin (`auth:api_admin`) + localization | `CityController@create` | CityRequest [V400] | 200 | key `backend.ok` | `data` = created city. | api/Common/Location.php:16 |
| PUT | `/api/v1/admin/cities/{id}` | admin (`auth:api_admin`) + localization | `CityController@update` | CityRequest [V400] | 200 | key `backend.ok` | `data` = update result. | api/Common/Location.php:17 |

## Languages (translation targets) (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/public/languages_translations` | public (no `localization`) | `LanguagesTranslationController@index` | none | 200 | "ok" | `per_page` default 8. Languages that the auto-translation job translates into (`languages_translations`, `status=1` = active). Passing `search` makes `CoreRepository::index` filter on a non-existent `search` column → 500. Errors: 500 "Some problem please try again". | api/Common/languages_translation.php:7 |
| GET | `/api/v1/public/languages_translations/active` | public (no `localization`) | `LanguagesTranslationController@indexActive` | none | 200 | key `backend.ok` | Filter `status = 1`. **Without `per_page` → 500** (null passed to `int $per_page`); `per_page=0` → plain array. | api/Common/languages_translation.php:8 |
| GET | `/api/v1/admin/languages_translations` | admin (`auth:api_admin`) + localization | `LanguagesTranslationController@index` | none | 200 | "ok" | `per_page` default 8. Languages that the auto-translation job translates into (`languages_translations`, `status=1` = active). Passing `search` makes `CoreRepository::index` filter on a non-existent `search` column → 500. Errors: 500 "Some problem please try again". | api/Common/languages_translation.php:13 |
| DELETE | `/api/v1/admin/languages_translations/{id}` | admin (`auth:api_admin`) + localization | `LanguagesTranslationController@delete` | none | 200 | key `backend.ok` | `deleteLang(int $id)`. | api/Common/languages_translation.php:14 |
| PUT | `/api/v1/admin/languages_translations/{id}` | admin (`auth:api_admin`) + localization | `LanguagesTranslationController@update` | LanguagesRequest [V400] | 200 | key `backend.ok` | `data` = update result. | api/Common/languages_translation.php:15 |

## Exchange rates (7)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/public/ExchangeRateService` | public (no `localization`) | `ExchangeRateController@index` | ListRequest [V400] | 200 | "ok" | `ListRequest`: client may send `per_page` (default 8), `columns[]`, `filters[]` (raw where triples), `with[]`, `searchInfo{search,search_on_columns[]}`, `orderBy` (default `id`), `orderDirection`, `ranges` — all passed straight to the query builder. Errors: 500 "Some problem please try again". | api/Common/exchange_rate_service.php:7 |
| GET | `/api/v1/public/ExchangeRateService/{id}` | public (no `localization`) | `ExchangeRateController@show` | none | 200 | key `backend.ok` | `data` = rate or null. | api/Common/exchange_rate_service.php:8 |
| GET | `/api/v1/admin/ExchangeRateService` | admin (`auth:api_admin`) + localization | `ExchangeRateController@index` | ListRequest [V400] | 200 | "ok" | `ListRequest`: client may send `per_page` (default 8), `columns[]`, `filters[]` (raw where triples), `with[]`, `searchInfo{search,search_on_columns[]}`, `orderBy` (default `id`), `orderDirection`, `ranges` — all passed straight to the query builder. Errors: 500 "Some problem please try again". | api/Common/exchange_rate_service.php:13 |
| GET | `/api/v1/admin/ExchangeRateService/{id}` | admin (`auth:api_admin`) + localization | `ExchangeRateController@show` | none | 200 | key `backend.ok` | `data` = rate or null. | api/Common/exchange_rate_service.php:14 |
| DELETE | `/api/v1/admin/ExchangeRateService/{id}` | admin (`auth:api_admin`) + localization | `ExchangeRateController@delete` | none | 200 | key `backend.ok` |  | api/Common/exchange_rate_service.php:15 |
| POST | `/api/v1/admin/ExchangeRateService` | admin (`auth:api_admin`) + localization | `ExchangeRateController@create` | ExchangeRateRequest [V400] | 200 | key `backend.ok` | Manual rate. Rates are also refreshed daily at 01:00 from fastforex.io (see README, scheduler). | api/Common/exchange_rate_service.php:16 |
| PUT | `/api/v1/admin/ExchangeRateService/{id}` | admin (`auth:api_admin`) + localization | `ExchangeRateController@update` | ExchangeRateRequest [V400] | 200 | key `backend.ok` |  | api/Common/exchange_rate_service.php:17 |
