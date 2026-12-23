/**
 * `journals.source_type` values: the old PHP class names, like the other morph columns
 * (see docs/db/mapping.md), so `source_id` always points to one document.
 */
export const JOURNAL_SOURCE = {
  /** Sales e-invoice (`electronic_invoices`). */
  EINVOICE:
    'App\\Models\\ERP\\Accounting\\ElectronicInvoices\\ElectronicInvoices',
  /** Credit note of a sales e-invoice (`creditor_e_invoices`). */
  CREDITOR_EINVOICE:
    'App\\Models\\ERP\\Accounting\\ElectronicInvoices\\CreditorEInvoice',
  /** Purchase invoice or returned purchase invoice (`accounting_invoices`). */
  ACCOUNTING_INVOICE: 'App\\Models\\ERP\\Accounting\\AccountingInvoice',
  /** Receipt or payment voucher (`financial_bonds`). */
  FINANCIAL_BOND: 'App\\Models\\ERP\\Accounting\\FinancialBond',
  /** Payment of a purchase invoice (`bill_payments`). */
  BILL_PAYMENT: 'App\\Models\\ERP\\Accounting\\BillPayments',
  /** Approved stock count (`stockings`). */
  STOCKING: 'App\\Models\\ERP\\Warehouse\\Stocking',
} as const;

export type JournalSourceType =
  (typeof JOURNAL_SOURCE)[keyof typeof JOURNAL_SOURCE];
