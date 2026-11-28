import { buildTotals, toUblLines } from '../invoice/document-totals';
import type {
  DocumentKind,
  InvoiceSubtype,
  UblDocument,
} from '../invoice/types';

/** A small valid document for tests: two lines, 15% VAT, a 10.00 discount. */
export function sampleDocument(
  overrides: Partial<UblDocument> & {
    kind?: DocumentKind;
    subtype?: InvoiceSubtype;
  } = {},
): UblDocument {
  const raw = [
    {
      name: 'Room night',
      quantity: 2,
      price: 100,
      totalPrice: 200,
      taxPercent: 15,
      taxAmount: 30,
    },
    {
      name: 'Cleaning & towels',
      quantity: 1,
      price: 50,
      totalPrice: 50,
      taxPercent: 15,
      taxAmount: 7.5,
    },
  ];
  // 250 - 10 discount = 240 taxable, VAT 36, total 276.
  const { totals, subtotals } = buildTotals(raw, 36, 276);
  return {
    kind: 'invoice',
    subtype: 'simplified',
    number: 'EI0001',
    uuid: '8e6000cf-1a98-4174-b3e7-b5d5954bc10d',
    icv: 1,
    previousHash:
      'NWZlY2ViNjZmZmM4NmYzOGQ5NTI3ODZjNmQ2OTZjNzljMmRiYzIzOWRkNGU5MWI0NjcyOWQ3M2EyN2ZiNTdlOQ==',
    issueDate: '2026-03-01',
    issueTime: '10:15:30',
    supplyDate: '2026-03-01',
    supplier: {
      name: 'Al Noor Stays',
      vatNumber: '399999999900003',
      crn: '1010010000',
      address: {
        street: 'King Fahd Road',
        buildingNumber: '1234',
        citySubdivision: 'Al Olaya',
        city: 'Riyadh',
        postalZone: '12211',
      },
    },
    customer: { name: 'Walk-in customer' },
    lines: toUblLines(raw),
    subtotals,
    totals,
    ...overrides,
  };
}
