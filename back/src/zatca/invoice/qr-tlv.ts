export interface QrFields {
  sellerName: string;
  vatNumber: string;
  /** `YYYY-MM-DDTHH:mm:ss`. */
  timestamp: string;
  totalWithVat: string;
  vatTotal: string;
  /** Base64 invoice hash. */
  invoiceHash: string;
  /** Base64 ECDSA signature of the hash. */
  signature: string;
  /** SPKI DER of the certificate public key. */
  publicKey: Buffer;
  /** Simplified invoices only: the signature of ZATCA's CA over the certificate. */
  certificateSignature?: Buffer;
}

/** One tag-length-value record. The length is one byte, so a value is at most 255 bytes. */
export function tlv(tag: number, value: Buffer | string): Buffer {
  const bytes = typeof value === 'string' ? Buffer.from(value, 'utf8') : value;
  if (bytes.length > 255) {
    throw new Error(`QR tag ${tag} is longer than 255 bytes`);
  }
  return Buffer.concat([Buffer.from([tag, bytes.length]), bytes]);
}

// ZATCA-VERIFY: tags 6 and 7 carry the base64 text (like the old prototype), tags 8 and 9 raw bytes.
export function encodeQr(fields: QrFields): string {
  const records = [
    tlv(1, fields.sellerName),
    tlv(2, fields.vatNumber),
    tlv(3, fields.timestamp),
    tlv(4, fields.totalWithVat),
    tlv(5, fields.vatTotal),
    tlv(6, fields.invoiceHash),
    tlv(7, fields.signature),
    tlv(8, fields.publicKey),
  ];
  if (fields.certificateSignature) {
    records.push(tlv(9, fields.certificateSignature));
  }
  return Buffer.concat(records).toString('base64');
}
