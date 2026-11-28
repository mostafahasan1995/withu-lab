import type { DocumentInput } from '../documents/document-input.mapper';
import { buildTotals, toUblLines } from '../invoice/document-totals';
import type { DocumentKind, InvoiceSubtype, UblParty } from '../invoice/types';

const KINDS: DocumentKind[] = ['invoice', 'credit_note', 'debit_note'];

/** The `title` flags of the CSR: tax (standard), simplified, then two reserved. */
export function enabledSubtypes(invoiceTypes: string): InvoiceSubtype[] {
  const subtypes: InvoiceSubtype[] = [];
  if (invoiceTypes[0] === '1') subtypes.push('standard');
  if (invoiceTypes[1] === '1') subtypes.push('simplified');
  return subtypes;
}

// ZATCA-VERIFY: the compliance checks expect one signed sample of every document kind the EGS declares.
/** Sample documents for the compliance checks of the invoice types the business declared. */
export function complianceSamples(
  invoiceTypes: string,
  supplier: UblParty,
  now: Date = new Date(),
): DocumentInput[] {
  const date = new Date(now.getTime() + 3 * 3_600_000).toISOString();
  const raw = [
    {
      name: 'Compliance sample',
      quantity: 1,
      price: 100,
      totalPrice: 100,
      taxPercent: 15,
      taxAmount: 15,
    },
  ];
  const buyer: UblParty = {
    name: 'Compliance sample buyer',
    vatNumber: '399999999800003',
    address: {
      street: 'Sample street',
      buildingNumber: '1111',
      citySubdivision: 'Sample district',
      city: 'Riyadh',
      postalZone: '12222',
    },
  };
  return enabledSubtypes(invoiceTypes).flatMap((subtype) =>
    KINDS.map((kind, index): DocumentInput => ({
      kind,
      subtype,
      number: `SAMPLE-${subtype}-${kind}-${index + 1}`,
      issueDate: date.slice(0, 10),
      issueTime: date.slice(11, 19),
      supplyDate: date.slice(0, 10),
      supplier,
      customer: subtype === 'standard' ? buyer : { name: buyer.name },
      lines: toUblLines(raw),
      ...buildTotals(raw, 15, 115),
      ...(kind === 'invoice'
        ? {}
        : {
            billing: { number: 'SAMPLE-INVOICE', issueDate: date.slice(0, 10) },
            reason: 'Compliance sample',
          }),
    })),
  );
}
