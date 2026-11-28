import { presentRow } from '../common/present';

const INVOICE_DATES = ['releaseDate', 'dueDate', 'supplyDate'] as const;

/** An accounting invoice as the old model serialised it. `parentUniqueId` replaces the parent's uuid. */
export function presentInvoice(
  row: object & { parentInvoiceId?: string | null },
  parentUniqueId?: string | null,
) {
  const result = presentRow(row, {
    dates: INVOICE_DATES,
    flags: ['haveReturned'],
  });
  if (parentUniqueId !== undefined) {
    // Clients know the parent by its readable id (BIL...), as in the old column.
    result.parent_invoice_id = parentUniqueId;
  }
  return result;
}

/** A product line of an invoice (the old column `priceAfterDiscount` keeps its camelCase name). */
export const presentProductLine = (row: object) =>
  presentRow(row, { rename: { priceAfterDiscount: 'priceAfterDiscount' } });

/** The fields of the business user shown with an invoice. */
export const INVOICE_USER_SELECT = {
  id: true,
  username: true,
  nationalAddressCountry: true,
  taxNumber: true,
  commercialRegistrationNo: true,
  phone: true,
  email: true,
} as const;

export const INVOICE_SUPPLIER_SELECT = {
  id: true,
  phone: true,
  email: true,
} as const;
