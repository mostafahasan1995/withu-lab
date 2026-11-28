import { DOMParser, type Document } from '@xmldom/xmldom';
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { parseCertificate } from './certificate-info';
import type { InvoiceHasher } from './invoice-hasher';
import { NS } from './namespaces';
import { encodeQr } from './qr-tlv';
import { el, escapeText, tx } from './xml';

export const XADES_SIGNER = 'ZATCA_XADES_SIGNER';

export interface SigningCredentials {
  privateKeyPem: string;
  /** Base64 DER certificate (the CSID). */
  certificate: string;
}

export interface SignedInvoice {
  xml: string;
  /** Base64 hash of the unsigned content, the one ZATCA checks. */
  invoiceHash: string;
  /** Base64 TLV QR payload. */
  qrCode: string;
}

export interface InvoiceSigner {
  sign(
    unsignedXml: string,
    credentials: SigningCredentials,
    signingTime: Date,
  ): SignedInvoice;
}

const SHA256 = 'http://www.w3.org/2001/04/xmlenc#sha256';
const C14N11 = 'http://www.w3.org/2006/12/xml-c14n11';
const XPATH = 'http://www.w3.org/TR/1999/REC-xpath-19991116';
const XADES_URI = 'urn:oasis:names:specification:ubl:dsig:enveloped:xades';

const text = (
  document: Document,
  ns: string,
  local: string,
  within?: string,
) => {
  const scope = within
    ? document.getElementsByTagNameNS(NS.cac, within).item(0)
    : document.documentElement;
  return scope?.getElementsByTagNameNS(ns, local).item(0)?.textContent ?? '';
};

/** `YYYY-MM-DDTHH:mm:ss` in UTC. */
const timestamp = (date: Date) => date.toISOString().slice(0, 19);

/**
 * ZATCA-VERIFY: the exact text (indentation included) that is hashed for `xadesSignedProperties`
 * and written into the document. It follows the old prototype and ZATCA's SDK sample.
 */
function signedProperties(
  signingTime: string,
  certificateDigest: string,
  issuerName: string,
  serialNumber: string,
): string {
  const lines = [
    '<xades:SignedProperties xmlns:xades="http://uri.etsi.org/01903/v1.3.2#" Id="xadesSignedProperties">',
    '                                <xades:SignedSignatureProperties>',
    `                                    <xades:SigningTime>${signingTime}</xades:SigningTime>`,
    '                                    <xades:SigningCertificate>',
    '                                        <xades:Cert>',
    '                                            <xades:CertDigest>',
    `                                                <ds:DigestMethod xmlns:ds="${NS.ds}" Algorithm="${SHA256}"/>`,
    `                                                <ds:DigestValue xmlns:ds="${NS.ds}">${certificateDigest}</ds:DigestValue>`,
    '                                            </xades:CertDigest>',
    '                                            <xades:IssuerSerial>',
    `                                                <ds:X509IssuerName xmlns:ds="${NS.ds}">${escapeText(issuerName)}</ds:X509IssuerName>`,
    `                                                <ds:X509SerialNumber xmlns:ds="${NS.ds}">${serialNumber}</ds:X509SerialNumber>`,
    '                                            </xades:IssuerSerial>',
    '                                        </xades:Cert>',
    '                                    </xades:SigningCertificate>',
    '                                </xades:SignedSignatureProperties>',
    '                            </xades:SignedProperties>',
  ];
  return lines.join('\n');
}

const xpathTransform = (expression: string) =>
  el('ds:Transform', { Algorithm: XPATH }, tx('ds:XPath', expression));

function extensions(
  invoiceHash: string,
  signature: string,
  certificate: string,
  properties: string,
  propertiesDigest: string,
): string {
  const signedInfo = el(
    'ds:SignedInfo',
    null,
    el('ds:CanonicalizationMethod', { Algorithm: C14N11 }),
    el('ds:SignatureMethod', {
      Algorithm: 'http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha256',
    }),
    el(
      'ds:Reference',
      { Id: 'invoiceSignedData', URI: '' },
      el(
        'ds:Transforms',
        null,
        xpathTransform('not(//ancestor-or-self::ext:UBLExtensions)'),
        xpathTransform('not(//ancestor-or-self::cac:Signature)'),
        xpathTransform(
          "not(//ancestor-or-self::cac:AdditionalDocumentReference[cbc:ID='QR'])",
        ),
        el('ds:Transform', { Algorithm: C14N11 }),
      ),
      el('ds:DigestMethod', { Algorithm: SHA256 }),
      tx('ds:DigestValue', invoiceHash),
    ),
    el(
      'ds:Reference',
      {
        Type: 'http://www.w3.org/2000/09/xmldsig#SignatureProperties',
        URI: '#xadesSignedProperties',
      },
      el('ds:DigestMethod', { Algorithm: SHA256 }),
      tx('ds:DigestValue', propertiesDigest),
    ),
  );
  const dsSignature = el(
    'ds:Signature',
    { Id: 'signature', 'xmlns:ds': NS.ds },
    signedInfo,
    tx('ds:SignatureValue', signature),
    el(
      'ds:KeyInfo',
      null,
      el('ds:X509Data', null, tx('ds:X509Certificate', certificate)),
    ),
    el(
      'ds:Object',
      null,
      // The properties text is written as hashed, whitespace included.
      `<xades:QualifyingProperties xmlns:xades="${NS.xades}" Target="signature">${properties}</xades:QualifyingProperties>`,
    ),
  );
  return el(
    'ext:UBLExtensions',
    null,
    el(
      'ext:UBLExtension',
      null,
      tx('ext:ExtensionURI', XADES_URI),
      el(
        'ext:ExtensionContent',
        null,
        el(
          'sig:UBLDocumentSignatures',
          { 'xmlns:sac': NS.sac, 'xmlns:sbc': NS.sbc, 'xmlns:sig': NS.sig },
          el(
            'sac:SignatureInformation',
            null,
            tx('cbc:ID', 'urn:oasis:names:specification:ubl:signature:1'),
            tx(
              'sbc:ReferencedSignatureID',
              'urn:oasis:names:specification:ubl:signature:Invoice',
            ),
            dsSignature,
          ),
        ),
      ),
    ),
  );
}

/** XAdES-BES signature the way ZATCA expects it (hash signed with ECDSA, signature in UBLExtensions). */
export class XadesInvoiceSigner implements InvoiceSigner {
  constructor(private readonly hasher: InvoiceHasher) {}

  sign(
    unsignedXml: string,
    credentials: SigningCredentials,
    signingTime: Date,
  ): SignedInvoice {
    const certificate = parseCertificate(credentials.certificate);
    const invoiceHash = this.hasher.hash(unsignedXml);
    // ZATCA-VERIFY: the signature is ECDSA-SHA256 over the raw hash bytes, DER encoded (as the old prototype).
    const signature = sign(
      'sha256',
      Buffer.from(invoiceHash, 'base64'),
      createPrivateKey(credentials.privateKeyPem),
    ).toString('base64');

    const properties = signedProperties(
      timestamp(signingTime),
      certificate.digest,
      certificate.issuerName,
      certificate.serialNumber,
    );
    // ZATCA-VERIFY: base64 of the hex digest, like the certificate digest.
    const propertiesDigest = Buffer.from(
      createHash('sha256').update(properties).digest('hex'),
    ).toString('base64');

    const qrCode = this.qr(unsignedXml, invoiceHash, signature, certificate);
    const qrReference = el(
      'cac:AdditionalDocumentReference',
      null,
      tx('cbc:ID', 'QR'),
      el(
        'cac:Attachment',
        null,
        tx('cbc:EmbeddedDocumentBinaryObject', qrCode, {
          mimeCode: 'text/plain',
        }),
      ),
    );
    const signatureReference = el(
      'cac:Signature',
      null,
      tx('cbc:ID', 'urn:oasis:names:specification:ubl:signature:Invoice'),
      tx('cbc:SignatureMethod', XADES_URI),
    );
    const xml = unsignedXml
      .replace(
        '<cbc:ProfileID>',
        () =>
          `${extensions(invoiceHash, signature, certificate.base64, properties, propertiesDigest)}<cbc:ProfileID>`,
      )
      .replace(
        '<cac:AccountingSupplierParty>',
        () =>
          `${qrReference}${signatureReference}<cac:AccountingSupplierParty>`,
      );
    return { xml, invoiceHash, qrCode };
  }

  private qr(
    xml: string,
    invoiceHash: string,
    signature: string,
    certificate: ReturnType<typeof parseCertificate>,
  ): string {
    const document = new DOMParser().parseFromString(xml, 'text/xml');
    const typeName = document
      .getElementsByTagNameNS(NS.cbc, 'InvoiceTypeCode')
      .item(0)
      ?.getAttribute('name');
    const taxTotal = document
      .getElementsByTagNameNS(NS.cac, 'TaxTotal')
      .item(0);
    return encodeQr({
      sellerName: text(
        document,
        NS.cbc,
        'RegistrationName',
        'AccountingSupplierParty',
      ),
      vatNumber: text(document, NS.cbc, 'CompanyID', 'AccountingSupplierParty'),
      timestamp: `${text(document, NS.cbc, 'IssueDate')}T${text(document, NS.cbc, 'IssueTime')}`,
      totalWithVat: text(document, NS.cbc, 'TaxInclusiveAmount'),
      vatTotal:
        taxTotal?.getElementsByTagNameNS(NS.cbc, 'TaxAmount').item(0)
          ?.textContent ?? '',
      invoiceHash,
      signature,
      publicKey: certificate.publicKey,
      certificateSignature: typeName?.startsWith('02')
        ? certificate.signature
        : undefined,
    });
  }
}
