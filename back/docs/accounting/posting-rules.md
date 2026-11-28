# Automatic journal entries: posting rules

The old `InvoicePaymentProcessor::process()` was empty and `FinancialBondObserver` was never registered, so
the old system never booked anything on its own. The new `JournalPostingService`
(`src/accounting/posting/journal-posting.service.ts`) books each business event as one balanced journal.

Rules marked **(old)** come from the old code. Rules marked **(assumption)** are standard double entry,
chosen where the old code gives no answer. Please review those with an accountant.

## What the old code tells us

| Old source | What it says |
|---|---|
| `AccountingGeneralSettingsSeeder` | Three default accounts per business: `sales_service_revenue` (04.01.01), `debtors` (01.02.03), `value_added_tax_payable` (02.01.05). They are stored in `accounting_general_settings.account_ids`. |
| `InvoicePaymentProcessor::prepareJournalEntryAccounts` | A payment of a sales e-invoice is `[chosen account => amount, debtors => amount]`: the chosen cash or bank account is debited, `debtors` is credited. |
| `ReservationManager::createCatchBondForReservation` | Receipt vouchers use `cash_in_treasury` (Cash), `card_stripe_stc_pay_merchant_account` (CreditCard, Stc), the bank account of the chosen bank (Bank, Network) or `debtors` (DeferredPayment) as the voucher's `account_tree_id`. |
| `BillPaymentsService::createBondExchange` | Paying a purchase invoice creates an `exchange` voucher to the supplier from the chosen account. |
| `ReturnedInvoicesService` | A returned purchase invoice lowers the parent invoice's `remaining_balance`. |

## How an entry is found and stored

* **Accounts** are found per business (`PostingAccounts`): first the account in the general settings
  (`debtors`, `sales_service_revenue`, `value_added_tax_payable`), otherwise the seeded account with the
  same `account_key`. `creditors` (02.01.01) and `inventory` (01.02.06) have no settings key and are found by
  `account_key`. A missing account gives HTTP 422 `accounting.posting_account_missing`.
* **Link:** `journals.source_type` / `source_id` (see `source-types.ts`, the old PHP class names like the other morph columns).
* **Idempotent:** posting the same `sourceId` again replaces the lines of the existing journal (so an edited
  document keeps one entry). A per-document advisory lock makes parallel calls create one journal.
* **Transaction:** every method takes an optional `tx`. With a `tx` it runs inside the caller's transaction;
  without one it opens its own.
* **Balanced:** all lines go through `JournalLedger` and `normalizeBalancedLines`, which rounds each line
  to 2 decimals (as stored) and refuses an entry where debit is not equal to credit.
* **Rounding:** a gap of up to 0.01 between a document total and the sum of its parts (per-line VAT rounding)
  is moved into the last part (VAT). A bigger gap is refused (422 `accounting.posting_totals_mismatch`).
* **Zero amounts** post nothing (`null`, and an earlier entry of the same document is cancelled).
* **Type:** automatic entries are `journals.type = manual` (the enum has no "automatic" value) with `source_*` set.
* **Account balances** (`account_trees.balance`) are not updated by journals, as in the old code.

## Mapping

| Method | Source type | Debit | Credit | Status |
|---|---|---|---|---|
| `postEInvoice` (sales invoice) | `EINVOICE` | `debtors`: total including VAT | `sales_service_revenue`: taxable total; `value_added_tax_payable`: VAT | Settings keys (old); the layout is standard (assumption) |
| `postReturnedEInvoice` (credit note) | `CREDITOR_EINVOICE` | `sales_service_revenue`: taxable total; `value_added_tax_payable`: VAT | `debtors`: total including VAT | Assumption: mirror of the sale |
| `postPurchaseInvoice` | `ACCOUNTING_INVOICE` | per product line: the line's own `account_tree_id`, else `inventory` (price after discount); `value_added_tax_payable`: input VAT | `creditors`: total including VAT | Assumption. Input VAT is netted against VAT payable (the chart has no VAT receivable account). |
| `postReturnedInvoice` (returned purchase invoice) | `ACCOUNTING_INVOICE` | `creditors`: total | the same goods accounts and VAT as the purchase | Assumption. The old code lowers the amount owed to the supplier, so the return is booked against `creditors`. `account_paid_id` is not used. |
| `postFinancialBond`, receipt (`catch`) | `FINANCIAL_BOND` | the voucher's `account_tree_id` (cash, bank, gateway) | `debtors` | Old (`prepareJournalEntryAccounts`) |
| `postFinancialBond`, payment (`exchange`) | `FINANCIAL_BOND` | `creditors` | the voucher's `account_tree_id` | Assumption: mirror of the receipt |
| `postBillPayment` | `BILL_PAYMENT` | `creditors`: amount paid | the payment's `account_tree_id` | Assumption |

Notes:

* A voucher without `account_tree_id` (a reservation voucher whose account was not found) is not booked (`null`).
* A bill payment also creates a payment voucher in the old code. The new code creates that voucher **without**
  its own entry (`post: false`), so a bill payment is booked once, by `postBillPayment`.
* A receipt for a deferred reservation payment uses `debtors` as its account, so its two lines are on the same account and cancel out.
* Deleting a voucher or an invoice cancels (archives) its entry with `removeEntry`.

## Which routes post

| Route | Entry |
|---|---|
| `POST/PUT/DELETE .../financialBond` | `postFinancialBond` / `removeEntry` |
| `POST/PUT/DELETE .../accountingInvoice/purchases` | `postPurchaseInvoice` / `removeEntry` |
| `POST .../accountingInvoice/returned` | `postReturnedInvoice` |
| `POST .../billPayments` | `postBillPayment` |
| e-invoices and reservations (other modules) | call `postEInvoice`, `postReturnedEInvoice`, `postFinancialBond` |
