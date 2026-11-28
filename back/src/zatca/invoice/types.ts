export type DocumentKind = 'invoice' | 'credit_note' | 'debit_note';
/** standard = tax invoice to a business (clearance), simplified = to a consumer (reporting). */
export type InvoiceSubtype = 'standard' | 'simplified';

export interface UblAddress {
  street: string;
  buildingNumber: string;
  plotIdentification?: string;
  citySubdivision: string;
  city: string;
  postalZone: string;
}

export interface UblParty {
  name: string;
  vatNumber?: string;
  /** Commercial registration number. */
  crn?: string;
  address?: UblAddress;
}

/** Amounts are text with two decimals (quantities too), ready to be written. */
export interface UblLine {
  id: string;
  name: string;
  quantity: string;
  unitPrice: string;
  lineExtension: string;
  taxPercent: string;
  taxAmount: string;
  /** Line amount with VAT (RoundingAmount). */
  lineTotal: string;
}

export interface UblTaxSubtotal {
  category: 'S' | 'Z';
  percent: string;
  taxable: string;
  tax: string;
}

export interface UblTotals {
  lineExtension: string;
  allowance: string;
  taxExclusive: string;
  taxInclusive: string;
  taxAmount: string;
  prepaid: string;
  payable: string;
}

export interface UblDocument {
  kind: DocumentKind;
  subtype: InvoiceSubtype;
  /** Invoice number shown to the customer. */
  number: string;
  uuid: string;
  /** Invoice counter value. */
  icv: number;
  /** Base64 hash of the previous invoice of the seller. */
  previousHash: string;
  /** `YYYY-MM-DD`. */
  issueDate: string;
  /** `HH:mm:ss`. */
  issueTime: string;
  /** `YYYY-MM-DD`. */
  supplyDate: string;
  supplier: UblParty;
  customer: UblParty;
  lines: UblLine[];
  subtotals: UblTaxSubtotal[];
  totals: UblTotals;
  /** Credit and debit notes: the invoice they correct. */
  billing?: { number: string; issueDate: string };
  /** Credit and debit notes: why the note was issued. */
  reason?: string;
}
