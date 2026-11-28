import { DOMParser } from '@xmldom/xmldom';
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  verify,
} from 'node:crypto';
import { ZatcaEnv } from '../../config/env.validation';
import { Pkcs10CsrBuilder } from '../onboarding/csr-builder';
import { Secp256k1KeyPairGenerator } from '../onboarding/key-pair';
import { issueTestCertificate } from '../testing/test-ca';
import { sampleDocument } from '../testing/sample-document';
import { parseCertificate } from './certificate-info';
import { buildTotals } from './document-totals';
import { FIRST_PREVIOUS_HASH } from './first-hash';
import { Sha256InvoiceHasher, canonicalInvoice } from './invoice-hasher';
import { NS } from './namespaces';
import { encodeQr, tlv } from './qr-tlv';
import { UblInvoiceBuilder } from './ubl-invoice-builder';
import { XadesInvoiceSigner } from './xades-signer';

const hasher = new Sha256InvoiceHasher();
const builder = new UblInvoiceBuilder();

const children = (xml: string) => {
  const root = new DOMParser().parseFromString(xml, 'text/xml').documentElement;
  return Array.from({ length: root?.childNodes.length ?? 0 }, (_, i) => {
    const node = root?.childNodes[i];
    return node && 'tagName' in node ? String(node.tagName) : '';
  });
};

describe('TLV and QR', () => {
  it('encodes the ZATCA phase 1 sample (tag, byte length, value)', () => {
    const records = Buffer.concat([
      tlv(1, 'Bobs Records'),
      tlv(2, '1234567891'),
      tlv(3, '2022-04-25T15:30:00Z'),
      tlv(4, '1000.00'),
      tlv(5, '150.00'),
    ]);
    expect(records.toString('base64')).toBe(
      'AQxCb2JzIFJlY29yZHMCCjEyMzQ1Njc4OTEDFDIwMjItMDQtMjVUMTU6MzA6MDBaBAcxMDAwLjAwBQYxNTAuMDA=',
    );
  });

  it('counts bytes, not characters, and rejects values over 255 bytes', () => {
    expect([...tlv(1, 'نور')].slice(0, 2)).toEqual([1, 6]);
    expect(() => tlv(1, 'x'.repeat(256))).toThrow('255');
  });

  it('adds the certificate signature tag only when given', () => {
    const base = {
      sellerName: 'S',
      vatNumber: '3',
      timestamp: 't',
      totalWithVat: '1',
      vatTotal: '0',
      invoiceHash: 'h',
      signature: 's',
      publicKey: Buffer.from([1, 2]),
    };
    expect(Buffer.from(encodeQr(base), 'base64').at(-4)).toBe(8);
    const full = Buffer.from(
      encodeQr({ ...base, certificateSignature: Buffer.from([9]) }),
      'base64',
    );
    expect([...full.subarray(-3)]).toEqual([9, 1, 9]);
  });
});

describe('invoice hash', () => {
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n<Invoice xmlns:ext="urn:test:ext" xmlns:cbc="urn:test:cbc" xmlns="urn:test:invoice">' +
    '<cbc:ID b="2" a="1">INV&amp;1</cbc:ID><cbc:Note/></Invoice>';

  it('matches the golden SHA-256 of the canonical form', () => {
    expect(canonicalInvoice(xml)).toBe(
      '<Invoice xmlns="urn:test:invoice" xmlns:cbc="urn:test:cbc" xmlns:ext="urn:test:ext"><cbc:ID a="1" b="2">INV&amp;1</cbc:ID><cbc:Note></cbc:Note></Invoice>',
    );
    // Computed with: printf '%s' <canonical> | openssl dgst -sha256 -binary | base64
    expect(hasher.hash(xml)).toBe(
      'yHbgYxmzaVxcgQP6sWI1U/0H6+WZGK1sEji8KXZQhSU=',
    );
  });

  it('drops UBLExtensions, Signature and the QR reference but keeps other references', () => {
    const base = `<Invoice xmlns="${NS.invoice}" xmlns:cbc="${NS.cbc}" xmlns:cac="${NS.cac}" xmlns:ext="${NS.ext}"><cbc:ID>1</cbc:ID></Invoice>`;
    const extra = base.replace(
      '<cbc:ID>',
      '<ext:UBLExtensions><x/></ext:UBLExtensions><cac:Signature/><cac:AdditionalDocumentReference><cbc:ID>QR</cbc:ID></cac:AdditionalDocumentReference><cbc:ID>',
    );
    expect(hasher.hash(extra)).toBe(hasher.hash(base));
    const icv = base.replace(
      '<cbc:ID>',
      '<cac:AdditionalDocumentReference><cbc:ID>ICV</cbc:ID></cac:AdditionalDocumentReference><cbc:ID>',
    );
    expect(hasher.hash(icv)).not.toBe(hasher.hash(base));
  });

  it('seeds the chain with the hash of "0"', () => {
    expect(FIRST_PREVIOUS_HASH).toBe(
      'NWZlY2ViNjZmZmM4NmYzOGQ5NTI3ODZjNmQ2OTZjNzljMmRiYzIzOWRkNGU5MWI0NjcyOWQ3M2EyN2ZiNTdlOQ==',
    );
  });
});

describe('document totals', () => {
  it('turns a stored discount into an allowance that balances', () => {
    const { totals, subtotals } = sampleDocument();
    expect(totals).toEqual({
      lineExtension: '250.00',
      allowance: '10.00',
      taxExclusive: '240.00',
      taxInclusive: '276.00',
      taxAmount: '36.00',
      prepaid: '0.00',
      payable: '276.00',
    });
    expect(subtotals).toEqual([
      { category: 'S', percent: '15.00', taxable: '240.00', tax: '36.00' },
    ]);
  });

  it('splits several VAT rates and keeps the sums exact', () => {
    const lines = [
      {
        name: 'a',
        quantity: 1,
        price: 100,
        totalPrice: 100,
        taxPercent: 15,
        taxAmount: 15,
      },
      {
        name: 'b',
        quantity: 1,
        price: 100,
        totalPrice: 100,
        taxPercent: 0,
        taxAmount: 0,
      },
    ];
    const { subtotals, totals } = buildTotals(lines, 15, 215);
    expect(subtotals.map((s) => s.category)).toEqual(['S', 'Z']);
    expect(subtotals.reduce((n, s) => n + Number(s.tax), 0)).toBe(15);
    expect(totals.allowance).toBe('0.00');
  });
});

describe('UBL builder', () => {
  it('writes the elements in the order ZATCA validates', () => {
    const order = children(builder.build(sampleDocument()));
    expect(order).toEqual([
      'cbc:ProfileID',
      'cbc:ID',
      'cbc:UUID',
      'cbc:IssueDate',
      'cbc:IssueTime',
      'cbc:InvoiceTypeCode',
      'cbc:DocumentCurrencyCode',
      'cbc:TaxCurrencyCode',
      'cac:AdditionalDocumentReference',
      'cac:AdditionalDocumentReference',
      'cac:AccountingSupplierParty',
      'cac:AccountingCustomerParty',
      'cac:Delivery',
      'cac:PaymentMeans',
      'cac:AllowanceCharge',
      'cac:TaxTotal',
      'cac:TaxTotal',
      'cac:LegalMonetaryTotal',
      'cac:InvoiceLine',
      'cac:InvoiceLine',
    ]);
  });

  it('marks simplified and standard invoices and notes', () => {
    const code = (xml: string) =>
      /<cbc:InvoiceTypeCode name="(\d+)">(\d+)</.exec(xml)?.slice(1);
    expect(code(builder.build(sampleDocument()))).toEqual(['0200000', '388']);
    expect(
      code(builder.build(sampleDocument({ subtype: 'standard' }))),
    ).toEqual(['0100000', '388']);
    const credit = builder.build(
      sampleDocument({
        kind: 'credit_note',
        billing: { number: 'EI0001', issueDate: '2026-03-01' },
        reason: 'Cancelled stay',
      }),
    );
    expect(code(credit)).toEqual(['0200000', '381']);
    expect(credit).toContain('<cac:BillingReference>');
    expect(credit).toContain(
      '<cbc:InstructionNote>Cancelled stay</cbc:InstructionNote>',
    );
    expect(builder.build(sampleDocument())).not.toContain('BillingReference');
  });

  it('carries ICV, PIH, amounts and escapes text', () => {
    const xml = builder.build(sampleDocument({ icv: 7 }));
    expect(xml).toContain('<cbc:ID>ICV</cbc:ID><cbc:UUID>7</cbc:UUID>');
    expect(xml).toContain(`mimeCode="text/plain">${FIRST_PREVIOUS_HASH}<`);
    expect(xml).toContain('<cbc:TaxInclusiveAmount currencyID="SAR">276.00<');
    expect(xml).toContain('Cleaning &amp; towels');
    expect(() =>
      new DOMParser({
        onError: (_l, message) => {
          throw new Error(message);
        },
      }).parseFromString(xml, 'text/xml'),
    ).not.toThrow();
  });
});

describe('XAdES signer', () => {
  const privateKeyPem = new Secp256k1KeyPairGenerator().generatePrivateKeyPem();
  const csr = new Pkcs10CsrBuilder().build(
    privateKeyPem,
    {
      vatNumber: '399999999900003',
      egsSerialNumber: '1-A|2-1|3-x',
      commonName: 'EGS1',
      organizationUnitName: 'Branch',
      organizationName: 'Org',
      invoiceTypes: '1100',
      registeredAddress: 'Addr',
      businessCategory: 'Cat',
    },
    ZatcaEnv.Sandbox,
  );
  const certificate = issueTestCertificate(csr);
  const signer = new XadesInvoiceSigner(hasher);
  const unsigned = builder.build(sampleDocument());
  const signed = signer.sign(
    unsigned,
    { privateKeyPem, certificate },
    new Date('2026-03-01T10:15:31Z'),
  );

  it('reads the certificate', () => {
    const info = parseCertificate(certificate);
    expect(info.issuerName).toBe(
      'CN=PRZEINVOICESCA4-CA, DC=extgazt, DC=gov, DC=local',
    );
    expect(info.serialNumber).toMatch(/^\d+$/);
    expect(
      info.publicKey.equals(
        createPublicKey(privateKeyPem).export({ type: 'spki', format: 'der' }),
      ),
    ).toBe(true);
  });

  it('keeps the hash of the unsigned invoice and signs it', () => {
    expect(signed.invoiceHash).toBe(hasher.hash(unsigned));
    expect(hasher.hash(signed.xml)).toBe(signed.invoiceHash);
    const signature = /<ds:SignatureValue>([^<]+)</.exec(signed.xml)?.[1] ?? '';
    expect(
      verify(
        'sha256',
        Buffer.from(signed.invoiceHash, 'base64'),
        createPrivateKey(privateKeyPem),
        Buffer.from(signature, 'base64'),
      ),
    ).toBe(true);
  });

  it('inserts extensions, QR and signature at the ZATCA positions', () => {
    const order = children(signed.xml);
    expect(order.slice(0, 2)).toEqual(['ext:UBLExtensions', 'cbc:ProfileID']);
    const at = order.indexOf('cac:Signature');
    expect(order.slice(at - 1, at + 2)).toEqual([
      'cac:AdditionalDocumentReference',
      'cac:Signature',
      'cac:AccountingSupplierParty',
    ]);
    expect(signed.xml).toContain('Id="xadesSignedProperties"');
    expect(signed.xml).toContain('<ds:X509Certificate>' + certificate);
  });

  it('digests the signed properties as written in the document', () => {
    const block =
      /<xades:SignedProperties[\s\S]*?<\/xades:SignedProperties>/.exec(
        signed.xml,
      )?.[0] ?? '';
    const digest =
      /URI="#xadesSignedProperties"><ds:DigestMethod[^>]*\/?><\/ds:DigestMethod><ds:DigestValue>([^<]+)</.exec(
        signed.xml,
      )?.[1];
    expect(digest).toBe(
      Buffer.from(createHash('sha256').update(block).digest('hex')).toString(
        'base64',
      ),
    );
  });

  it('fills the QR with the phase 2 tags', () => {
    const bytes = Buffer.from(signed.qrCode, 'base64');
    const tags: Record<number, Buffer> = {};
    for (let i = 0; i < bytes.length;) {
      tags[bytes[i]] = bytes.subarray(i + 2, i + 2 + bytes[i + 1]);
      i += 2 + bytes[i + 1];
    }
    expect(tags[1].toString()).toBe('Al Noor Stays');
    expect(tags[2].toString()).toBe('399999999900003');
    expect(tags[3].toString()).toBe('2026-03-01T10:15:30');
    expect(tags[4].toString()).toBe('276.00');
    expect(tags[5].toString()).toBe('36.00');
    expect(tags[6].toString()).toBe(signed.invoiceHash);
    expect(Object.keys(tags)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
    ]);
    const standard = signer.sign(
      builder.build(sampleDocument({ subtype: 'standard' })),
      { privateKeyPem, certificate },
      new Date(),
    );
    expect(Object.keys(decode(standard.qrCode))).toHaveLength(8);
  });
});

function decode(qr: string) {
  const bytes = Buffer.from(qr, 'base64');
  const tags: Record<number, Buffer> = {};
  for (let i = 0; i < bytes.length;) {
    tags[bytes[i]] = bytes.subarray(i + 2, i + 2 + bytes[i + 1]);
    i += 2 + bytes[i + 1];
  }
  return tags;
}
