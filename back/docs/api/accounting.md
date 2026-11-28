# accounting: route inventory

75 routes (`api/apiBusiness.php` 2, `api/ERP/accounting.php` 73). See [README](README.md) for conventions, guards and how to read this table.

## Ad-hoc Excel closure (business root) (1)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/export` | business (`auth:api`) + localization | `Closure` | none | 200 | (file download) | Inline closure: `Excel::download(new AccountingInvoiceExport, 'فاتورة مشتريات.xlsx')`. Same export as `GET .../accountingInvoice/export` and the `web.php` debug route. Looks like a leftover test route; port only if a client uses it. | api/apiBusiness.php:71 |

## Taxes (1)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/taxes` | business (`auth:api`) + localization | `PaymentMethodController@taxes` | none | 200 | "Data displayed successfully" | Tax rates lookup (`PaymentMethodRepo::taxes`). Errors: 500 "Some problem please try again". | api/apiBusiness.php:610 |

## Chart of accounts (account tree) (20)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Accounting/COA/account-tree/index` | business (`auth:api`) + localization | `AccountTreeController@index` | none | 200 | "ok" | Account tree of the current user. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:43 |
| GET | `/api/v1/business/ERP/Accounting/COA/account-tree/add/available-accounts` | business (`auth:api`) + localization | `AccountTreeController@getAvailableAccounts` | none | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:45 |
| GET | `/api/v1/business/ERP/Accounting/COA/account-tree/add/account-info/{account_id?}` | business (`auth:api`) + localization | `AccountTreeController@getAccountInfo` | HaveAccountRequest [V400] | 200 | "ok" | Type and next code for a child of the selected parent account. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:47 |
| POST | `/api/v1/business/ERP/Accounting/COA/account-tree/add` | business (`auth:api`) + localization | `AccountTreeController@add` | AddRequest [V400] | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:49 |
| GET | `/api/v1/business/ERP/Accounting/COA/account-tree/show/{account_id?}` | business (`auth:api`) + localization | `AccountTreeController@show` | HaveAccountRequest [V400] | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:51 |
| GET | `/api/v1/business/ERP/Accounting/COA/account-tree/update/details/{account_id?}` | business (`auth:api`) + localization | `AccountTreeController@getDetails` | HaveAccountRequest [V400] | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:53 |
| PUT | `/api/v1/business/ERP/Accounting/COA/account-tree/update/{account_id?}` | business (`auth:api`) + localization | `AccountTreeController@update` | UpdateRequest [V400] | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:55 |
| DELETE | `/api/v1/business/ERP/Accounting/COA/account-tree/delete/{account_id?}` | business (`auth:api`) + localization | `AccountTreeController@delete` | HaveAccountRequest [V400] | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:57 |
| GET | `/api/v1/business/ERP/Accounting/COA/account-tree/move/required-data/{account_id?}` | business (`auth:api`) + localization | `AccountTreeController@getMoveRequiredData` | HaveAccountRequest [V400] | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:59 |
| POST | `/api/v1/business/ERP/Accounting/COA/account-tree/move` | business (`auth:api`) + localization | `AccountTreeController@move` | MoveRequest [V400] | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:61 |
| PUT | `/api/v1/business/ERP/Accounting/COA/account-tree/update-speed/name/{account_id?}` | business (`auth:api`) + localization | `AccountTreeController@updateSpeedName` | UpdateSpeedRequest [V400] | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:63 |
| GET | `/api/v1/business/ERP/Accounting/COA/account-tree/update-speed/type/get/{account_id?}` | business (`auth:api`) + localization | `AccountTreeController@getSpeedType` | UpdateSpeedRequest [V400] | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:65 |
| PUT | `/api/v1/business/ERP/Accounting/COA/account-tree/update-speed/type/{account_id?}` | business (`auth:api`) + localization | `AccountTreeController@updateSpeedType` | UpdateSpeedRequest [V400] | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:67 |
| PUT | `/api/v1/business/ERP/Accounting/COA/account-tree/update-speed/description/{account_id?}` | business (`auth:api`) + localization | `AccountTreeController@updateSpeedDescription` | UpdateSpeedRequest [V400] | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:69 |
| GET | `/api/v1/business/ERP/Accounting/COA/account-tree/export` | business (`auth:api`) + localization | `AccountTreeController@export` | none | 200 | (file download) | Excel file download (`BinaryFileResponse`), not JSON. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:71 |
| GET | `/api/v1/business/ERP/Accounting/COA/account-tree/export/template/{num_row}` | business (`auth:api`) + localization | `AccountTreeController@exportTemplate` | none | 200 | (file download) | Excel template download with `{num_row}` rows. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:73 |
| POST | `/api/v1/business/ERP/Accounting/COA/account-tree/import` | business (`auth:api`) + localization | `AccountTreeController@import` | ImportInvoiceRequest [V400] | 200 | "ok" | Multipart `file` (Excel) imported into the account tree. `data:null`. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:75 |
| GET | `/api/v1/business/ERP/Accounting/COA/account-tree/archive/get` | business (`auth:api`) + localization | `AccountTreeController@getSoftDeletedAccounts` | none | 200 | "ok" | Archived (soft-deleted) accounts. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:77 |
| DELETE | `/api/v1/business/ERP/Accounting/COA/account-tree/archive/purge` | business (`auth:api`) + localization | `AccountTreeController@purgeSoftDeletedAccounts` | - | 500 | (controller method does not exist) | **BROKEN: controller method does not exist (BadMethodCallException → 500).** | api/ERP/accounting.php:79 |
| POST | `/api/v1/business/ERP/Accounting/COA/account-tree/archive/restore` | business (`auth:api`) + localization | `AccountTreeController@restoreSoftDeletedAccount` | - | 500 | (controller method does not exist) | **BROKEN: controller method does not exist (BadMethodCallException → 500).** | api/ERP/accounting.php:81 |

## Journals (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Accounting/COA/journals` | business (`auth:api`) + localization | `JournalController@index` | ShowJournalRequest [V400] | 200 | "Data created successfully" | `ShowJournalRequest` (`per_page`, `type`). Columns `id, unique_id, description, date, amount` + `lines_count`. Returned as `JournalIndexResource::collection(paginator)` inside `successResponse`, so **pagination meta is lost** (data = plain list). **Not filtered by user** (any business user sees all journals). Message literally "Data created successfully". Errors: 500 "Some problem please try again". | api/ERP/accounting.php:89 (apiResource) |
| POST | `/api/v1/business/ERP/Accounting/COA/journals` | business (`auth:api`) + localization | `JournalController@store` | StoreJournalRequest [V400] | 200 | "Data created successfully" | `type`, `date`, `description?`, `file?` (stored under `files/Journal`), `lines[]`; `amount` computed from lines; lines attached in a transaction. User = `api` guard user (or the employee's owner for `api_employees`). `data:null`. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:89 (apiResource) |
| GET | `/api/v1/business/ERP/Accounting/COA/journals/{journal}` | business (`auth:api`) + localization | `JournalController@show` | ShowJournalRequest [V400] | 200 | "Data created successfully" | `JournalShowResource` with `lines.account`. Not filtered by user. Message literally "Data created successfully". Errors: 500 "Some problem please try again". | api/ERP/accounting.php:89 (apiResource) |
| PUT\|PATCH | `/api/v1/business/ERP/Accounting/COA/journals/{journal}` | business (`auth:api`) + localization | `JournalController@update` | UpdateJournalRequest [V400] | 200 | "Data updated successfully" | Lines replaced when `lines` sent; `file` replaced. `data:null`. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:89 (apiResource) |
| DELETE | `/api/v1/business/ERP/Accounting/COA/journals/{journal}` | business (`auth:api`) + localization | `JournalController@destroy` | none | 200 | (empty body) | **Empty method**: returns 200 with an empty body, deletes nothing. | api/ERP/accounting.php:89 (apiResource) |

## Easy journals (7)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Accounting/COA/JournalsEasy` | business (`auth:api`) + localization | `JournalsEasyController@index` | ListRequest [V400] | 200 | "ok" | `ListRequest` (client-driven `filters`/`with`/`columns`, `per_page` default 8). Errors: 500 "Some problem please try again". | api/ERP/accounting.php:91 (apiResource) |
| POST | `/api/v1/business/ERP/Accounting/COA/JournalsEasy` | business (`auth:api`) + localization | `JournalsEasyController@store` | JournalsEasyRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:91 (apiResource) |
| GET | `/api/v1/business/ERP/Accounting/COA/JournalsEasy/{JournalsEasy}` | business (`auth:api`) + localization | `JournalsEasyController@show` | - | 500 | (controller method does not exist) | **BROKEN: controller method does not exist (BadMethodCallException → 500).** | api/ERP/accounting.php:91 (apiResource) |
| PUT\|PATCH | `/api/v1/business/ERP/Accounting/COA/JournalsEasy/{JournalsEasy}` | business (`auth:api`) + localization | `JournalsEasyController@update` | JournalsEasyRequest [V400] | 200 | key `backend.ok` |  | api/ERP/accounting.php:91 (apiResource) |
| DELETE | `/api/v1/business/ERP/Accounting/COA/JournalsEasy/{JournalsEasy}` | business (`auth:api`) + localization | `JournalsEasyController@destroy` | - | 500 | (controller method does not exist) | **BROKEN: controller method does not exist (BadMethodCallException → 500).** | api/ERP/accounting.php:91 (apiResource) |
| GET | `/api/v1/business/ERP/Accounting/COA/JournalEasyTypes` | business (`auth:api`) + localization | `JournalsEasyController@types` | none | 200 | "ok" | Lookup of easy-journal types. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:92 |
| GET | `/api/v1/business/ERP/Accounting/COA/JournalEasyTypes/{type}` | business (`auth:api`) + localization | `JournalsEasyController@getAccountsByTypes` | none | 200 | "ok" | Accounts usable for the given easy-journal type. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:93 |

## Financial bonds (receipt / payment vouchers) (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/ERP/Accounting/financialBond` | business (`auth:api`) + localization | `FinancialBondController@store` | FinancialBondRequest [V400] | 201 | "Data created successfully" | Receipt (`catch`) or payment (`exchange`) voucher for a client / supplier of the user; wrong owner → 400 `client_not_for_you` / `supplier_not_for_you`. No journal entry is created (`FinancialBondObserver` exists but is not registered). Errors: 400 `$result['message']`; 500 "Some problem please try again". | api/ERP/accounting.php:106 |
| GET | `/api/v1/business/ERP/Accounting/financialBond` | business (`auth:api`) + localization | `FinancialBondController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Filter `bond_model`. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:108 |
| GET | `/api/v1/business/ERP/Accounting/financialBond/{id}` | business (`auth:api`) + localization | `FinancialBondController@show` | none | 200 | key `backend.ok` |  | api/ERP/accounting.php:110 |
| DELETE | `/api/v1/business/ERP/Accounting/financialBond/{id}` | business (`auth:api`) + localization | `FinancialBondController@delete` | none | 200 | key `backend.ok` |  | api/ERP/accounting.php:112 |
| PUT | `/api/v1/business/ERP/Accounting/financialBond/{id}` | business (`auth:api`) + localization | `FinancialBondController@update` | FinancialBondRequest [V400] | 200 | key `backend.ok` |  | api/ERP/accounting.php:114 |

## Purchase invoices (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/ERP/Accounting/accountingInvoice/purchases` | business (`auth:api`) + localization | `AccountingInvoiceController@store` | AccountingInvoiceRequest [V400] | 201 | "Data created successfully" | Purchase invoice for the current user; optional `file`; `products[]` saved via `ProductInvoiceRepo`, which dispatches `ProductCountUpdated` twice per product: invoice totals (`total_discount`, `total_taxable`, `total_VAT`, `total_balance`, `remaining_balance`) and stock increment (PURCHASE). `data` = `{invoice, productInvoice}`. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:126 |
| GET | `/api/v1/business/ERP/Accounting/accountingInvoice/purchases` | business (`auth:api`) + localization | `AccountingInvoiceController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Errors: 500 "Some problem please try again". | api/ERP/accounting.php:128 |
| GET | `/api/v1/business/ERP/Accounting/accountingInvoice/purchases/{id}` | business (`auth:api`) + localization | `AccountingInvoiceController@show` | none | 200 | key `backend.ok` | Own invoice with `paymentTerm`, `user`, `supplier`, `products`. | api/ERP/accounting.php:130 |
| DELETE | `/api/v1/business/ERP/Accounting/accountingInvoice/purchases/{id}` | business (`auth:api`) + localization | `AccountingInvoiceController@delete` | AccountingInvoiceRequest [V400] | 200 | key `backend.ok` | Uses `AccountingInvoiceRequest` on DELETE. Only when status is `approved`; otherwise 400 `invoice_delete_restricted_after_payment`. `InvoiceObserver::deleted` deletes bill payments and detaches products. Errors: 400 `$result['message']`. | api/ERP/accounting.php:132 |
| PUT | `/api/v1/business/ERP/Accounting/accountingInvoice/purchases/{id}` | business (`auth:api`) + localization | `AccountingInvoiceController@update` | AccountingInvoiceRequest [V400] | 201 | "ok" | Only when `approved` (else 400). Products are deleted and re-created. Returns **201** with "ok". Errors: 500 "Some problem please try again". | api/ERP/accounting.php:134 |

## Returned invoices (4)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/ERP/Accounting/accountingInvoice/returned` | business (`auth:api`) + localization | `ReturnedInvoicesController@store` | ReturnedInvoicesRequest [V400] | 201 | "Data created successfully" | Returned purchase invoice against a parent invoice of the user (400 `data wrong` otherwise); updates parent invoice fields and stock (`ProductCountUpdated`, RETURNED). Errors: 400 `$result['message']`; 500 "Some problem please try again". | api/ERP/accounting.php:139 |
| GET | `/api/v1/business/ERP/Accounting/accountingInvoice/returned` | business (`auth:api`) + localization | `ReturnedInvoicesController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Errors: 500 "Some problem please try again". | api/ERP/accounting.php:141 |
| GET | `/api/v1/business/ERP/Accounting/accountingInvoice/returned/{id}` | business (`auth:api`) + localization | `ReturnedInvoicesController@show` | none | 200 | (empty body) | **Empty method** (`//`): 200 with empty body. | api/ERP/accounting.php:143 |
| DELETE | `/api/v1/business/ERP/Accounting/accountingInvoice/returned/{id}` | business (`auth:api`) + localization | `ReturnedInvoicesController@delete` | - | 500 | (controller method does not exist) | **BROKEN: controller method does not exist (BadMethodCallException → 500).** | api/ERP/accounting.php:145 |

## Invoice Excel import / export (3)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Accounting/accountingInvoice/export3` | business (`auth:api`) + localization | `InvoiceExcelController@exportTemplateInvoice` | none | 200 | (file download) | Excel download `TemplateInvoiceExport` (file name `فاتورة مشترياoت.xlsx`, typo as written). On error: 200 `{success:true, message:"export-error"}`. | api/ERP/accounting.php:149 |
| POST | `/api/v1/business/ERP/Accounting/accountingInvoice/import` | business (`auth:api`) + localization | `InvoiceExcelController@importInvoice` | ImportInvoiceRequest [V400] | 200 | "ok" | Multipart `file`. `AccountingInvoiceImport` queues `AccountingInvoiceImportJob` (skips 2 header rows; columns: reference, number, supplier name, due date, release date, total, remaining, status). The job uses `Auth::id()`, which is null when a real queue worker runs it. | api/ERP/accounting.php:151 |
| GET | `/api/v1/business/ERP/Accounting/accountingInvoice/export` | business (`auth:api`) + localization | `InvoiceExcelController@exportInvoice` | none | 200 | (file download) | Excel download `AccountingInvoiceExport` (`فاتورة مشتريات.xlsx`). On error: 200 `{success:true, message:"export-error"}`. | api/ERP/accounting.php:153 |

## Creditor notices (1)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/ERP/Accounting/accountingInvoice/creditorNotice` | business (`auth:api`) + localization | `CreditorNoticeController@store` | CreditorNoticeRequest [V400] | 201 | "Data created successfully" | Creditor notice; service returns `{success:false, message}` → 400. Errors: 400 `$result['message']`; 500 "Some problem please try again". | api/ERP/accounting.php:158 |

## Invoice products (1)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Accounting/accountingInvoice/productInvoices/{invoiceId}` | business (`auth:api`) + localization | `ProductInvoicesController@getInvoiceProducts` | none | 200 | key `backend.ok` | Products of a purchase invoice. | api/ERP/accounting.php:162 |

## Payment terms (1)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Accounting/accountingInvoice/payment-terms` | business (`auth:api`) + localization | `PaymentTermsController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Errors: 500 "Some problem please try again". | api/ERP/accounting.php:165 |

## Bill payments (3)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/ERP/Accounting/billPayments` | business (`auth:api`) + localization | `BillPaymentsController@store` | BillPaymentsRequest [V400] | 201 | "Data created successfully" | Pays a purchase invoice: checks remaining balance (400 `the amount paid is wrong`), sets invoice status `paid` / `partially_paid`, creates an `exchange` financial bond to the supplier. Errors: 400 `$result['message']`; 500 "Some problem please try again". | api/ERP/accounting.php:175 |
| GET | `/api/v1/business/ERP/Accounting/billPayments` | business (`auth:api`) + localization | `BillPaymentsController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Errors: 500 "Some problem please try again". | api/ERP/accounting.php:176 |
| GET | `/api/v1/business/ERP/Accounting/billPayments/{id}` | business (`auth:api`) + localization | `BillPaymentsController@show` | none | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:177 |

## Pledges (custody) (4)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/ERP/Accounting/pledge` | business (`auth:api`) + localization | `PledgeController@store` | PledgeRequest [V400] | 200 | key `The operation was successful.` | Message via `__('The operation was successful.')` (no such key, so the English text). `data` = validated input. | api/ERP/accounting.php:188 |
| GET | `/api/v1/business/ERP/Accounting/pledge` | business (`auth:api`) + localization | `PledgeController@index` | none | 200 | "The operation was successful." | `per_page` default 8. Literal "The operation was successful.". Errors: 500 "Some problem please try again". | api/ERP/accounting.php:189 |
| GET | `/api/v1/business/ERP/Accounting/pledge/{id}` | business (`auth:api`) + localization | `PledgeController@show` | none | 200 | key `The operation was successful.` |  | api/ERP/accounting.php:190 |
| DELETE | `/api/v1/business/ERP/Accounting/pledge/{id}` | business (`auth:api`) + localization | `PledgeController@delete` | none | 200 | key `The operation was successful.` |  | api/ERP/accounting.php:191 |

## Fixed asset categories (3)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Accounting/fixedAssetsCategory` | business (`auth:api`) + localization | `FixedAssetsCategoryController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Errors: 500 "Some problem please try again". | api/ERP/accounting.php:203 |
| POST | `/api/v1/business/ERP/Accounting/fixedAssetsCategory` | business (`auth:api`) + localization | `FixedAssetsCategoryController@store` | FixedAssetsCategoryRequest [V400] | 201 | "Data created successfully" | Errors: 400 `$result['message']`; 500 "Some problem please try again". | api/ERP/accounting.php:204 |
| PUT | `/api/v1/business/ERP/Accounting/fixedAssetsCategory/{id}` | business (`auth:api`) + localization | `FixedAssetsCategoryController@update` | FixedAssetsCategoryRequest [V400] | 201 | "Data created successfully" | Returns **201** "Data created successfully" (copy-paste). Errors: 500 "Some problem please try again". | api/ERP/accounting.php:205 |

## Fixed assets (3)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Accounting/fixedAssets` | business (`auth:api`) + localization | `FixedAssetsController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Errors: 500 "Some problem please try again". | api/ERP/accounting.php:216 |
| POST | `/api/v1/business/ERP/Accounting/fixedAssets` | business (`auth:api`) + localization | `FixedAssetsController@store` | FixedAssetRequest [V400] | 201 | "Data created successfully" | Errors: 400 `$result['message']`; 500 "Some problem please try again". | api/ERP/accounting.php:217 |
| PUT | `/api/v1/business/ERP/Accounting/fixedAssets/{id}` | business (`auth:api`) + localization | `FixedAssetsController@update` | FixedAssetRequest [V400] | 201 | "Data created successfully" | Returns **201** "Data created successfully" (copy-paste). Errors: 500 "Some problem please try again". | api/ERP/accounting.php:218 |

## Accounting settings (4)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/ERP/Accounting/settings/general-settings` | business (`auth:api`) + localization | `GeneralSettingsController@manageGeneralSettings` | GeneralSettingsRequest [V400] | 200 | "General settings updated successfully." | Upserts `accounting_general_settings` of the user (incl. the `account_ids` map of default accounts, e.g. `debtors`). Errors: 500 "Some problem please try again". | api/ERP/accounting.php:230 |
| POST | `/api/v1/business/ERP/Accounting/settings/salesAndReturnPolicy` | business (`auth:api`) + localization | `GeneralSettingsController@saveSalesAndReturnPolicy` | none | 200 | "General settings updated successfully." | Saves `sales_and_return_policy` only (no validation). Errors: 500 "Some problem please try again". | api/ERP/accounting.php:231 |
| GET | `/api/v1/business/ERP/Accounting/settings/payment-account` | business (`auth:api`) + localization | `PaymentAccountSettingsController@indexPaymentAccountSettings` | none | 200 | "Payment account settings retrieved successfully." | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:241 |
| PUT | `/api/v1/business/ERP/Accounting/settings/payment-account/update` | business (`auth:api`) + localization | `PaymentAccountSettingsController@updatePaymentAccountSettings` | PaymentAccountSettingsRequest [V422] | 200 | "Payment account settings updated successfully" | Errors: 500 "Some problem please try again". | api/ERP/accounting.php:244 |

## Cost centers (4)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Accounting/cost-center` | business (`auth:api`) + localization | `CostCenterController@index` | none | 200 | "Cost centers retrieved successfully." | `per_page` > 0 paginates, otherwise all (custom `getPerPage`, default 0). Errors: 500 "Some problem please try again". | api/ERP/accounting.php:255 |
| POST | `/api/v1/business/ERP/Accounting/cost-center` | business (`auth:api`) + localization | `CostCenterController@store` | CostCenterRequest [V400] | 201 | "Cost center added successfully." | Returns the refreshed list (same `per_page` rule). Errors: 500 "Some problem please try again". | api/ERP/accounting.php:258 |
| PUT | `/api/v1/business/ERP/Accounting/cost-center/{id?}` | business (`auth:api`) + localization | `CostCenterController@update` | CostCenterRequest [V400] | 200 | "Cost center updated successfully." | Returns the refreshed list. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:261 |
| DELETE | `/api/v1/business/ERP/Accounting/cost-center/{id?}` | business (`auth:api`) + localization | `CostCenterController@delete` | CostCenterRequest [V400] | 200 | "Cost center deleted successfully." | Uses `CostCenterRequest` on DELETE. `CostCenterObserver::deleted` nulls `account_tree_journal.cost_center_id`. Returns the refreshed list. Errors: 500 "Some problem please try again". | api/ERP/accounting.php:264 |
