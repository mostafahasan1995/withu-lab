import { Prisma } from '../../generated/prisma/client';

/** Longest search text that is used (the rest is ignored). */
const SEARCH_MAX = 100;

/** Invoice list search: the invoice number, the readable id (BIL...) or the supplier name contains it. */
export function invoiceSearch(
  search: unknown,
): Prisma.AccountingInvoiceWhereInput {
  const text =
    typeof search === 'string' ? search.trim().slice(0, SEARCH_MAX) : '';
  if (!text) return {};
  const contains = {
    contains: text.replace(/^#/, ''),
    mode: 'insensitive' as const,
  };
  return {
    OR: [
      { invoiceNumber: contains },
      { uniqueId: contains },
      { supplierName: contains },
    ],
  };
}
