import type { ElectronicInvoiceProduct } from '../generated/prisma/client';
import { presentRow } from '../accounting/common/present';

const DATES = ['date', 'supplyDate'] as const;

/** An e-invoice as the old model serialised it (`is_draft` is an MySQL 0/1, `have_returned` a boolean). */
export function presentEInvoice(
  row: object,
  lines?: readonly ElectronicInvoiceProduct[],
) {
  const invoice = presentRow(row, { dates: DATES, flags: ['isDraft'] });
  return lines ? { ...invoice, products: lines.map(presentLine) } : invoice;
}

export const presentLine = (row: ElectronicInvoiceProduct) =>
  presentRow(row, { rename: { finalWithVat: 'final_with_VAT' } });

export const presentBankAccount = (row: object) => presentRow(row);

export const presentCreditNote = (row: object) =>
  presentRow(row, {
    dates: ['date'],
    rename: { finalPriceAfterDiscount: 'finalPriceAfterDiscount' },
  });
