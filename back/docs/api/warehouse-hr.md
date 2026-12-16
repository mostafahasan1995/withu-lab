# warehouse-hr: route inventory

74 routes (`api/apiBusiness.php` 34, `api/apiAdmin.php` 4, `api/ERP/wareHouse.php` 36). See [README](README.md) for conventions, guards and how to read this table.

## HR: employees (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/humanResourcesSection/employee/index` | business (`auth:api`) + localization | `EmployeeController@index` | none | 200 | "Data displayed successfully" | `per_page` default 8. Filter `search`. Employees of the current business user, with `permissions`. Errors: 500 "Some problem please try again". | api/apiBusiness.php:492 |
| GET | `/api/v1/business/humanResourcesSection/employee/show/{id}` | business (`auth:api`) + localization | `EmployeeController@show` | ShowRequest [V400] | 200 | "Data displayed successfully" | Employee + `getAllPermissions()` (Spatie, guard `api_employees`). Errors: 500 "Some problem please try again". | api/apiBusiness.php:494 |
| POST | `/api/v1/business/humanResourcesSection/employee/add` | business (`auth:api`) + localization | `EmployeeController@add` | AddRequest [V400] | 201 | "Data created successfully" | `user_id` = current business user. Optional `permissionsId[]` → `syncPermissions` (unknown id → exception → 500). Residence-permit photo stored under `images/…`. The employee row is the `api_employees` guard model, but no employee login route exists. Errors: 500 "Some problem please try again". | api/apiBusiness.php:496 |
| POST | `/api/v1/business/humanResourcesSection/employee/update/{id}` | business (`auth:api`) + localization | `EmployeeController@update` | UpdateRequest [V400] | 200 | "Update data successfully" | `permissionsId[]` synced; when absent all permissions are detached. Photo replaced. Errors: 500 "Some problem please try again". | api/apiBusiness.php:498 |
| DELETE | `/api/v1/business/humanResourcesSection/employee/delete/{id}/{status}` | business (`auth:api`) + localization | `EmployeeController@delete` | DeleteRequest [V400] | 200 | "Data deleted successfully" | Path `{status}` is not used by the controller. Deletes photo, clears permissions, deletes the row. `data:true`. Errors: 500 "Some problem please try again". | api/apiBusiness.php:500 |

## HR: settings (2)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/humanResourcesSection/settings` | business (`auth:api`) + localization | `SettingsHRController@store` | SettingsHRRequest [V400] | 201 | "Data created successfully" | HR settings of the business user (upsert). Errors: 500 "Some problem please try again". | api/apiBusiness.php:504 |
| POST | `/api/v1/business/humanResourcesSection/salarySettings` | business (`auth:api`) + localization | `SalarySettingsController@store` | SalarySettingsRequest [V400] | 201 | "Data created successfully" | Salary settings of the business user. Errors: 500 "Some problem please try again". | api/apiBusiness.php:529 |

## HR: rewards, discounts, social insurance (12)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/humanResourcesSection/reward` | business (`auth:api`) + localization | `EmployeeRewardController@store` | EmployeeRewardRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiBusiness.php:508 |
| GET | `/api/v1/business/humanResourcesSection/reward` | business (`auth:api`) + localization | `EmployeeRewardController@index` | none | 200 | "Data displayed successfully" | `per_page` default 8. Errors: 500 "Some problem please try again". | api/apiBusiness.php:509 |
| PUT | `/api/v1/business/humanResourcesSection/reward/{id}` | business (`auth:api`) + localization | `EmployeeRewardController@update` | EmployeeRewardRequest [V400] | 200 | key `The operation was successful.` | Message through `__('The operation was successful.')` (English text). `data` = validated input. | api/apiBusiness.php:510 |
| DELETE | `/api/v1/business/humanResourcesSection/reward/{id}` | business (`auth:api`) + localization | `EmployeeRewardController@delete` | none | 200 | key `The operation was successful.` | `data:true`. | api/apiBusiness.php:511 |
| POST | `/api/v1/business/humanResourcesSection/socialInsurance` | business (`auth:api`) + localization | `SocialInsurancePlanController@store` | SocialInsurancePlanRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiBusiness.php:515 |
| GET | `/api/v1/business/humanResourcesSection/socialInsurance` | business (`auth:api`) + localization | `SocialInsurancePlanController@index` | none | 200 | "Data displayed successfully" | `per_page` default 8. Errors: 500 "Some problem please try again". | api/apiBusiness.php:516 |
| PUT | `/api/v1/business/humanResourcesSection/socialInsurance/{id}` | business (`auth:api`) + localization | `SocialInsurancePlanController@update` | SocialInsurancePlanRequest [V400] | 200 | key `The operation was successful.` | `data` = validated input. | api/apiBusiness.php:517 |
| DELETE | `/api/v1/business/humanResourcesSection/socialInsurance/{id}` | business (`auth:api`) + localization | `SocialInsurancePlanController@delete` | none | 200 | key `The operation was successful.` |  | api/apiBusiness.php:518 |
| POST | `/api/v1/business/humanResourcesSection/discount` | business (`auth:api`) + localization | `EmployeeDiscountController@store` | EmployeeDiscountRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiBusiness.php:522 |
| GET | `/api/v1/business/humanResourcesSection/discount` | business (`auth:api`) + localization | `EmployeeDiscountController@index` | none | 200 | "Data displayed successfully" | `per_page` default 8. Errors: 500 "Some problem please try again". | api/apiBusiness.php:523 |
| PUT | `/api/v1/business/humanResourcesSection/discount/{id}` | business (`auth:api`) + localization | `EmployeeDiscountController@update` | EmployeeDiscountRequest [V400] | 200 | key `The operation was successful.` | `data` = validated input. | api/apiBusiness.php:524 |
| DELETE | `/api/v1/business/humanResourcesSection/discount/{id}` | business (`auth:api`) + localization | `EmployeeDiscountController@delete` | none | 200 | key `The operation was successful.` |  | api/apiBusiness.php:525 |

## HR: advances, attendance, end of service, payroll (9)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/humanResourcesSection/advance` | business (`auth:api`) + localization | `AdvanceController@store` | EmployeeAdvanceRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiBusiness.php:533 |
| GET | `/api/v1/business/humanResourcesSection/advance` | business (`auth:api`) + localization | `AdvanceController@index` | none | 200 | "Data displayed successfully" | `per_page` default 8. Errors: 500 "Some problem please try again". | api/apiBusiness.php:534 |
| PUT | `/api/v1/business/humanResourcesSection/advance/{id}` | business (`auth:api`) + localization | new (no Laravel route) | EmployeeAdvanceRequest [V400] | 200 | key `The operation was successful.` | Added for the business HR pages: every field, same rules as store; an unknown id or another owner's advance is a 400 (`id`). | - |
| DELETE | `/api/v1/business/humanResourcesSection/advance/{id}` | business (`auth:api`) + localization | new (no Laravel route) | none | 200 | key `The operation was successful.` | Added for the business HR pages. `data:true`; only the owner's advance is deleted. | - |
| GET | `/api/v1/business/humanResourcesSection/payroll` | business (`auth:api`) + localization | `PayrollController@getPayRoll` | none | 200 | "Data displayed successfully" | `per_page` default 8. Filters `year`, `month`. Payroll computed from employees, rewards, discounts, advances, social insurance. Errors: 500 "Some problem please try again". | api/apiBusiness.php:538 |
| POST | `/api/v1/business/humanResourcesSection/employeeAttendance` | business (`auth:api`) + localization | `EmployeeAttendanceController@store` | EmployeeAttendanceRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiBusiness.php:542 |
| GET | `/api/v1/business/humanResourcesSection/employeeAttendance` | business (`auth:api`) + localization | `EmployeeAttendanceController@index` | none | 200 | "Data displayed successfully" | `per_page` default 8. Errors: 500 "Some problem please try again". | api/apiBusiness.php:543 |
| POST | `/api/v1/business/humanResourcesSection/endOfService` | business (`auth:api`) + localization | `EndOfServiceBenefitsController@store` | EndOfServiceBenefitsRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiBusiness.php:547 |
| GET | `/api/v1/business/humanResourcesSection/endOfService` | business (`auth:api`) + localization | `EndOfServiceBenefitsController@index` | none | 200 | "Data displayed successfully" | `per_page` default 8. Errors: 500 "Some problem please try again". | api/apiBusiness.php:548 |

## HR: employee types and permissions (6)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/humanResourcesSection/permission/index` | business (`auth:api`) + localization | `PermissionController@index` | none | 200 | "Data displayed successfully" | Permission tree: departments with `subDepartments.permissions` (no pagination). Errors: 500 "Some problem please try again". | api/apiBusiness.php:558 |
| GET | `/api/v1/business/humanResourcesSection/employeeType/index` | business (`auth:api`) + localization | `EmployeeTypeController@index` | none | 200 | "Data displayed successfully" | `per_page` default 8. Errors: 500 "Some problem please try again". | api/apiBusiness.php:566 |
| GET | `/api/v1/admin/humanResourcesSection/employeeType/index` | admin (`auth:api_admin`) + localization | `EmployeeTypeController@index` | none | 200 | "Data displayed successfully" | `per_page` default 8. Errors: 500 "Some problem please try again". | api/apiAdmin.php:474 |
| POST | `/api/v1/admin/humanResourcesSection/employeeType/add` | admin (`auth:api_admin`) + localization | `EmployeeTypeController@add` | AddRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiAdmin.php:476 |
| POST | `/api/v1/admin/humanResourcesSection/employeeType/update/{id}` | admin (`auth:api_admin`) + localization | `EmployeeTypeController@update` | UpdateRequest [V400] | 200 | "Update data successfully" | Signature is `update(string $id, UpdateRequest)`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:478 |
| DELETE | `/api/v1/admin/humanResourcesSection/employeeType/delete/{id}/{status}` | admin (`auth:api_admin`) + localization | `EmployeeTypeController@delete` | DeleteRequest [V400] | 200 | "Data deleted successfully" | Path `{status}` is not used. `data:true`. Errors: 500 "Some problem please try again". | api/apiAdmin.php:480 |

## Product categories (8)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/productCategory` | business (`auth:api`) + localization | `ProductCategoriesController@store` | addProductCategoryRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/apiBusiness.php:591 |
| PUT | `/api/v1/business/productCategory/{id}` | business (`auth:api`) + localization | `ProductCategoriesController@update` | updateProductCategoryRequest [V400] | 200 | key `backend.ok` |  | api/apiBusiness.php:593 |
| DELETE | `/api/v1/business/productCategory/{id}` | business (`auth:api`) + localization | `ProductCategoriesController@delete` | none | 200 | key `backend.ok` |  | api/apiBusiness.php:595 |
| GET | `/api/v1/business/productCategory` | business (`auth:api`) + localization | `ProductCategoriesController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Categories of the current user. Errors: 500 "Some problem please try again". | api/apiBusiness.php:597 |
| POST | `/api/v1/business/ERP/Inventory/productCategory` | business (`auth:api`) + localization | `ProductCategoriesController@store` | addProductCategoryRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:122 |
| PUT | `/api/v1/business/ERP/Inventory/productCategory/{id}` | business (`auth:api`) + localization | `ProductCategoriesController@update` | updateProductCategoryRequest [V400] | 200 | key `backend.ok` |  | api/ERP/wareHouse.php:124 |
| DELETE | `/api/v1/business/ERP/Inventory/productCategory/{id}` | business (`auth:api`) + localization | `ProductCategoriesController@delete` | none | 200 | key `backend.ok` |  | api/ERP/wareHouse.php:126 |
| GET | `/api/v1/business/ERP/Inventory/productCategory` | business (`auth:api`) + localization | `ProductCategoriesController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Categories of the current user. Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:128 |

## Product category Excel closures (business root) (2)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/exportProduct` | business (`auth:api`) + localization | `Closure` | none | 200 | (file download) | Inline closure: `Excel::download(new ProductCategoriesExport(10), 'ProductCategoriesExport.xlsx')` (hard-coded 10). Looks like a leftover test route; port only if a client uses it. | api/apiBusiness.php:662 |
| POST | `/api/v1/business/importProduct` | business (`auth:api`) + localization | `Closure` | none (reads `file`) | 200 | raw `{"message":"تم استيراد المنتجات بنجاح"}` (no `success`/`data`) | Inline closure: `Excel::import(new ProductCategoriesImport, $request->file('file'))`. Response is NOT the standard envelope. Looks like a leftover test route; port only if a client uses it. | api/apiBusiness.php:667 |

## Warehouses (7)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Inventory/wareHouse/config` | business (`auth:api`) + localization | `WareHouseController@configProducts` | none | 200 | "The operation was successful" | Lookups for the product form. Literal "The operation was successful" (no final dot). Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:26 |
| GET | `/api/v1/business/ERP/Inventory/wareHouse` | business (`auth:api`) + localization | `WareHouseController@index` | none | 200 | "The operation was successful." | `per_page` default 8. Filter `search`. Literal "The operation was successful." (with dot). Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:28 |
| POST | `/api/v1/business/ERP/Inventory/wareHouse` | business (`auth:api`) + localization | `WareHouseController@store` | WareHouseRequest [V400] | 200 | key `The operation was successful.` | Message through `__()` with a non-existent key (English text returned). `data` = validated input. | api/ERP/wareHouse.php:30 |
| PUT | `/api/v1/business/ERP/Inventory/wareHouse/{id}` | business (`auth:api`) + localization | `WareHouseController@update` | WareHouseRequest [V400] | 200 | key `The operation was successful.` | `data` = validated input. | api/ERP/wareHouse.php:32 |
| GET | `/api/v1/business/ERP/Inventory/wareHouse/{id}` | business (`auth:api`) + localization | `WareHouseController@show` | none | 200 | key `The operation was successful.` |  | api/ERP/wareHouse.php:34 |
| DELETE | `/api/v1/business/ERP/Inventory/wareHouse/{id}` | business (`auth:api`) + localization | `WareHouseController@delete` | none | 200 | key `The operation was successful.` |  | api/ERP/wareHouse.php:36 |
| GET | `/api/v1/business/ERP/Inventory/getStatistics` | business (`auth:api`) + localization | `WareHouseController@getStatistics` | none | 200 | "The operation was successful" | Warehouse / product statistics of the user. Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:39 |

## Product brands (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Inventory/productBrand` | business (`auth:api`) + localization | `ProductBrandController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Brands of the current user. Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:47 |
| POST | `/api/v1/business/ERP/Inventory/productBrand` | business (`auth:api`) + localization | `ProductBrandController@store` | ProductBrandRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:49 |
| PUT | `/api/v1/business/ERP/Inventory/productBrand/{id}` | business (`auth:api`) + localization | `ProductBrandController@update` | ProductBrandRequest [V400] | 200 | key `backend.ok` |  | api/ERP/wareHouse.php:51 |
| GET | `/api/v1/business/ERP/Inventory/productBrand/{id}` | business (`auth:api`) + localization | `ProductBrandController@show` | - | 500 | (controller method does not exist) | **BROKEN: controller method does not exist (BadMethodCallException → 500).** | api/ERP/wareHouse.php:53 |
| DELETE | `/api/v1/business/ERP/Inventory/productBrand/{id}` | business (`auth:api`) + localization | `ProductBrandController@delete` | none | 200 | key `backend.ok` |  | api/ERP/wareHouse.php:55 |

## Product units (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Inventory/productUnit` | business (`auth:api`) + localization | `ProductUnitController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Units of measure of the current user. Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:65 |
| POST | `/api/v1/business/ERP/Inventory/productUnit` | business (`auth:api`) + localization | `ProductUnitController@store` | ProductUnitRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:67 |
| PUT | `/api/v1/business/ERP/Inventory/productUnit/{id}` | business (`auth:api`) + localization | `ProductUnitController@update` | ProductUnitRequest [V400] | 200 | key `backend.ok` |  | api/ERP/wareHouse.php:69 |
| GET | `/api/v1/business/ERP/Inventory/productUnit/{id}` | business (`auth:api`) + localization | `ProductUnitController@show` | - | 500 | (controller method does not exist) | **BROKEN: controller method does not exist (BadMethodCallException → 500).** | api/ERP/wareHouse.php:71 |
| DELETE | `/api/v1/business/ERP/Inventory/productUnit/{id}` | business (`auth:api`) + localization | `ProductUnitController@delete` | none | 200 | key `backend.ok` |  | api/ERP/wareHouse.php:73 |

## Suppliers (5)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Inventory/supplier` | business (`auth:api`) + localization | `SupplierController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Suppliers of the current user. Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:83 |
| POST | `/api/v1/business/ERP/Inventory/supplier` | business (`auth:api`) + localization | `SupplierController@store` | SupplierRequest [V400] | 201 | "Data created successfully" | Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:85 |
| PUT | `/api/v1/business/ERP/Inventory/supplier/{id}` | business (`auth:api`) + localization | `SupplierController@update` | SupplierRequest [V400] | 200 | key `backend.ok` |  | api/ERP/wareHouse.php:87 |
| GET | `/api/v1/business/ERP/Inventory/supplier/{id}` | business (`auth:api`) + localization | `SupplierController@show` | - | 500 | (controller method does not exist) | **BROKEN: controller method does not exist (BadMethodCallException → 500).** | api/ERP/wareHouse.php:89 |
| DELETE | `/api/v1/business/ERP/Inventory/supplier/{id}` | business (`auth:api`) + localization | `SupplierController@delete` | none | 200 | key `backend.ok` |  | api/ERP/wareHouse.php:91 |

## Products (6)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| GET | `/api/v1/business/ERP/Inventory/product` | business (`auth:api`) + localization | `ProductController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Filter `type`. Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:101 |
| POST | `/api/v1/business/ERP/Inventory/product` | business (`auth:api`) + localization | `ProductController@store` | ProductRequest [V400] | 201 | "Data created successfully" | Product with prices, unit, category, brand, warehouse; stock `count` is changed later by invoices (`ProductCountUpdated`). Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:103 |
| GET | `/api/v1/business/ERP/Inventory/product/{id}` | business (`auth:api`) + localization | `ProductController@show` | none | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:105 |
| PUT | `/api/v1/business/ERP/Inventory/product/{id}` | business (`auth:api`) + localization | `ProductController@update` | ProductRequest [V400] | 200 | key `backend.ok` |  | api/ERP/wareHouse.php:107 |
| DELETE | `/api/v1/business/ERP/Inventory/product/{id}` | business (`auth:api`) + localization | `ProductController@delete` | none | 200 | key `backend.ok` |  | api/ERP/wareHouse.php:109 |
| GET | `/api/v1/business/ERP/Inventory/product/details` | business (`auth:api`) + localization | `ProductController@getProductsDetails` | none | 200 | "ok" | **SHADOWED** by `GET /api/v1/business/ERP/Inventory/product/{id}` (api/ERP/wareHouse.php:105, registered first): such requests never reach this method. `per_page` default 0 (0 = no pagination, plain array). Products with selling price. Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:111 |

## Stocking (stock counts) (4)

| Method | Path | Actor + middleware | Controller@method | Request | Status | Success message | Notes | Source |
|---|---|---|---|---|---|---|---|---|
| POST | `/api/v1/business/ERP/Inventory/stocking` | business (`auth:api`) + localization | `StockingController@store` | StockingRequest [V400] | 201 | "Data created successfully" | Stock count (inventory check) record. Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:133 |
| GET | `/api/v1/business/ERP/Inventory/stocking` | business (`auth:api`) + localization | `StockingController@index` | none | 200 | "ok" | `per_page` default 0 (0 = no pagination, plain array). Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:135 |
| GET | `/api/v1/business/ERP/Inventory/stocking/{id}` | business (`auth:api`) + localization | `StockingController@show` | none | 200 | "ok" | Errors: 500 "Some problem please try again". | api/ERP/wareHouse.php:137 |
| DELETE | `/api/v1/business/ERP/Inventory/stocking/{id}` | business (`auth:api`) + localization | `StockingController@delete` | none | 200 | "ok" | `data:null`. | api/ERP/wareHouse.php:139 |

## New in the rewrite: web HR employees and settings pages

Not in the old API (listed apart from the inventory above, which `test/warehouse-hr/routes.e2e-spec.ts` counts). All business (`auth:api`) + localization, scoped to the current business user.

- `GET /api/v1/business/humanResourcesSection/settings` → 200 "Data displayed successfully". The latest HR settings (the row payroll reads): `{ id, data: [{ type: delay|extra, from_minute, to_minute, salary_percentage }], hr_manager, image, updated_at, files: [{ id, path, name, mime_type, size, created_at }] }`; `id: null` and empty lists before the first save.
- `POST /api/v1/business/humanResourcesSection/settings/files` (multipart `files`, 1-10 files: jpg / png / gif / webp / pdf, 5120 KB each) → 201 "Data created successfully", `data` = the new file rows. Stored under `images/HR/Files/`. [V400]
- `DELETE /api/v1/business/humanResourcesSection/settings/files/{id}` → 200 "Data deleted successfully", `data: true`; deletes the stored file. Unknown id → 400 "The selected id is invalid."; another user's file → 400 "The attribute does not belong to the authenticated user".

Changes to the old routes (additive, old clients unaffected):

- `POST settings`: when `hr_manager` or `image` is not sent, the new row keeps the previous row's values (the old code stored null).
- `POST employee/add` and `employee/update/{id}`: `manager_id` must be an employee of the same user (400 "The selected record does not belong to the authenticated user."); optional fields may be sent as `null` to empty them; new optional `dashboard` (boolean): `false` removes the employee's login (`employee_name`, `password`) and all its permissions.
- `GET payroll` (social insurance, GOSI): an employee whose `social_welfare` is the id of one of the user's social insurance plans has the plan's `employee_share` % of (`salary` + `housing_allowance`) taken from `total_salary`, rounded to 2 decimals (half up). New key `total_social_insurance` (that amount; `"0"` without a plan). Any other `social_welfare` (older free text such as `"9.75"`, an unknown id, another user's plan) means no plan. The company share is not taken from the employee, and payroll posts no journal entries. `employee/add` and `employee/update/{id}` still take any text in `social_welfare` (the web sends the plan id).

## New in the rewrite: web warehouses page

Not in the old API (listed apart from the inventory above). Business (`auth:api`) + localization, scoped to the current business user.

- `GET /api/v1/business/ERP/Inventory/wareHouse/{id}/invoices?type=sales|purchases` → 200 "The operation was successful.". Paginated (`page`, `per_page`, default 8), newest first, only invoices with at least one line whose product is stored in this warehouse; each invoice's `products` holds only those lines. `type=sales` (default, any other value too): the user's sales e-invoices (returned lines left out), e-invoice JSON. `type=purchases`: the user's purchase invoices (`accounting_invoices` of type purchase, not deleted), invoice JSON with `products` = its `product_invoices` lines plus `product_name`. A missing or deleted warehouse → 400 "The selected id is invalid."; another user's warehouse → 400 "The selected record does not belong to the authenticated user.".

Changes to the old routes:

- `POST wareHouse` / `PUT wareHouse/{id}`: the per-user unique `phone` and `email` ignore deleted warehouses (a deleted warehouse's phone and email can be used again).

## Changes for the web products page (QA B18)

Additive; old clients (the mobile app, the e-invoice and purchase forms) are unaffected. Business (`auth:api`) + localization, scoped to the current business user.

- `GET /api/v1/business/ERP/Inventory/product`: new `search` (part of the name or the code, case-insensitive, or the readable id `#12` / `12`; first 100 characters). Each row also has `product_unit`, `purchase_unit` (`{ id, name, symbol }`), `product_category`, `product_brand` and `ware_house` (`{ id, name }`), or `null`.
- `PUT /api/v1/business/ERP/Inventory/product/{id}`: new optional `selling_price` (numeric), `tax_id` and `account_tree_id` (UUIDs that must exist, as on the store: 400 "The selected tax id is invalid." / "The selected account tree id is invalid.").
