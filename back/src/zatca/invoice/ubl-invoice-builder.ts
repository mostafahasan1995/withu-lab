import { NS } from './namespaces';
import type {
  DocumentKind,
  InvoiceSubtype,
  UblAddress,
  UblDocument,
  UblParty,
  UblTaxSubtotal,
} from './types';
import { el, tx } from './xml';

export const INVOICE_XML_BUILDER = 'ZATCA_INVOICE_XML_BUILDER';

export interface InvoiceXmlBuilder {
  /** The unsigned invoice: UBL 2.1 without UBLExtensions, QR and Signature (the signer adds them). */
  build(document: UblDocument): string;
}

const CURRENCY = 'SAR';
const money = (name: string, value: string) =>
  tx(name, value, { currencyID: CURRENCY });

// UN/CEFACT 1001 document type codes.
const TYPE_CODE: Record<DocumentKind, string> = {
  invoice: '388',
  credit_note: '381',
  debit_note: '383',
};

/** ZATCA-VERIFY: the 7 flags NNPNESB; only the first two (01 standard, 02 simplified) are used. */
const SUBTYPE_FLAGS: Record<InvoiceSubtype, string> = {
  standard: '0100000',
  simplified: '0200000',
};

const taxScheme = () => el('cac:TaxScheme', null, tx('cbc:ID', 'VAT'));

// ZATCA-VERIFY: the exemption reason of a 0% category is the one the old prototype used for exports.
const taxCategory = (
  tag: string,
  category: 'S' | 'Z',
  percent: string,
  withSchemeIds: boolean,
) =>
  el(
    tag,
    null,
    tx(
      'cbc:ID',
      category,
      withSchemeIds
        ? { schemeAgencyID: '6', schemeID: 'UN/ECE 5305' }
        : undefined,
    ),
    tx('cbc:Percent', percent),
    category === 'Z' && tx('cbc:TaxExemptionReasonCode', 'VATEX-SA-32'),
    category === 'Z' && tx('cbc:TaxExemptionReason', 'Export of goods'),
    el(
      'cac:TaxScheme',
      null,
      tx(
        'cbc:ID',
        'VAT',
        withSchemeIds
          ? { schemeAgencyID: '6', schemeID: 'UN/ECE 5153' }
          : undefined,
      ),
    ),
  );

const address = (value: UblAddress) =>
  el(
    'cac:PostalAddress',
    null,
    tx('cbc:StreetName', value.street),
    tx('cbc:BuildingNumber', value.buildingNumber),
    value.plotIdentification &&
      tx('cbc:PlotIdentification', value.plotIdentification),
    tx('cbc:CitySubdivisionName', value.citySubdivision),
    tx('cbc:CityName', value.city),
    tx('cbc:PostalZone', value.postalZone),
    el('cac:Country', null, tx('cbc:IdentificationCode', 'SA')),
  );

const party = (tag: string, value: UblParty) =>
  el(
    tag,
    null,
    el(
      'cac:Party',
      null,
      value.crn &&
        el(
          'cac:PartyIdentification',
          null,
          tx('cbc:ID', value.crn, { schemeID: 'CRN' }),
        ),
      value.address && address(value.address),
      value.vatNumber &&
        el(
          'cac:PartyTaxScheme',
          null,
          tx('cbc:CompanyID', value.vatNumber),
          taxScheme(),
        ),
      el('cac:PartyLegalEntity', null, tx('cbc:RegistrationName', value.name)),
    ),
  );

const subtotal = (value: UblTaxSubtotal) =>
  el(
    'cac:TaxSubtotal',
    null,
    money('cbc:TaxableAmount', value.taxable),
    money('cbc:TaxAmount', value.tax),
    taxCategory('cac:TaxCategory', value.category, value.percent, true),
  );

const line = (document: UblDocument, index: number) => {
  const value = document.lines[index];
  const category = Number(value.taxPercent) > 0 ? 'S' : 'Z';
  return el(
    'cac:InvoiceLine',
    null,
    tx('cbc:ID', value.id),
    tx('cbc:InvoicedQuantity', value.quantity, { unitCode: 'PCE' }),
    money('cbc:LineExtensionAmount', value.lineExtension),
    el(
      'cac:TaxTotal',
      null,
      money('cbc:TaxAmount', value.taxAmount),
      money('cbc:RoundingAmount', value.lineTotal),
    ),
    el(
      'cac:Item',
      null,
      tx('cbc:Name', value.name),
      taxCategory(
        'cac:ClassifiedTaxCategory',
        category,
        value.taxPercent,
        false,
      ),
    ),
    el('cac:Price', null, money('cbc:PriceAmount', value.unitPrice)),
  );
};

/** UBL 2.1 invoice, credit note or debit note in the element order ZATCA validates. */
export class UblInvoiceBuilder implements InvoiceXmlBuilder {
  build(document: UblDocument): string {
    const isNote = document.kind !== 'invoice';
    const { totals } = document;
    const header = [
      tx('cbc:ProfileID', 'reporting:1.0'),
      tx('cbc:ID', document.number),
      tx('cbc:UUID', document.uuid),
      tx('cbc:IssueDate', document.issueDate),
      tx('cbc:IssueTime', document.issueTime),
      tx('cbc:InvoiceTypeCode', TYPE_CODE[document.kind], {
        name: SUBTYPE_FLAGS[document.subtype],
      }),
      tx('cbc:DocumentCurrencyCode', CURRENCY),
      tx('cbc:TaxCurrencyCode', CURRENCY),
    ];
    // ZATCA-VERIFY: text of the reference to the corrected invoice.
    const billing =
      isNote &&
      document.billing &&
      el(
        'cac:BillingReference',
        null,
        el(
          'cac:InvoiceDocumentReference',
          null,
          tx(
            'cbc:ID',
            `Invoice Number: ${document.billing.number}; Invoice Issue Date: ${document.billing.issueDate}`,
          ),
        ),
      );
    const references = [
      el(
        'cac:AdditionalDocumentReference',
        null,
        tx('cbc:ID', 'ICV'),
        tx('cbc:UUID', String(document.icv)),
      ),
      el(
        'cac:AdditionalDocumentReference',
        null,
        tx('cbc:ID', 'PIH'),
        el(
          'cac:Attachment',
          null,
          tx('cbc:EmbeddedDocumentBinaryObject', document.previousHash, {
            mimeCode: 'text/plain',
          }),
        ),
      ),
    ];
    const rate = document.subtotals[0];
    const body = [
      party('cac:AccountingSupplierParty', document.supplier),
      party('cac:AccountingCustomerParty', document.customer),
      el(
        'cac:Delivery',
        null,
        tx('cbc:ActualDeliveryDate', document.supplyDate),
        tx('cbc:LatestDeliveryDate', document.supplyDate),
      ),
      el(
        'cac:PaymentMeans',
        null,
        tx('cbc:PaymentMeansCode', '10'),
        isNote &&
          tx('cbc:InstructionNote', document.reason ?? 'Returned goods'),
      ),
      el(
        'cac:AllowanceCharge',
        null,
        tx('cbc:ChargeIndicator', 'false'),
        tx('cbc:AllowanceChargeReason', 'discount'),
        money('cbc:Amount', totals.allowance),
        rate &&
          taxCategory('cac:TaxCategory', rate.category, rate.percent, true),
      ),
      el('cac:TaxTotal', null, money('cbc:TaxAmount', totals.taxAmount)),
      el(
        'cac:TaxTotal',
        null,
        money('cbc:TaxAmount', totals.taxAmount),
        ...document.subtotals.map(subtotal),
      ),
      el(
        'cac:LegalMonetaryTotal',
        null,
        money('cbc:LineExtensionAmount', totals.lineExtension),
        money('cbc:TaxExclusiveAmount', totals.taxExclusive),
        money('cbc:TaxInclusiveAmount', totals.taxInclusive),
        money('cbc:AllowanceTotalAmount', totals.allowance),
        money('cbc:PrepaidAmount', totals.prepaid),
        money('cbc:PayableAmount', totals.payable),
      ),
      ...document.lines.map((_, index) => line(document, index)),
    ];
    const root = {
      xmlns: NS.invoice,
      'xmlns:cac': NS.cac,
      'xmlns:cbc': NS.cbc,
      'xmlns:ext': NS.ext,
    };
    return `<?xml version="1.0" encoding="UTF-8"?>\n${el('Invoice', root, ...header, billing, ...references, ...body)}`;
  }
}
