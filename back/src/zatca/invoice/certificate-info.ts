import { X509Certificate, createHash } from 'node:crypto';
import { readChildren } from '../asn1/der';

export interface CertificateInfo {
  /** The certificate as ZATCA hands it out: base64 DER, no PEM lines. */
  base64: string;
  /** Base64 of the hex SHA-256 of `base64` (the form XAdES CertDigest uses at ZATCA). */
  digest: string;
  /** `CN=..., DC=..., DC=...` (most specific first). */
  issuerName: string;
  /** Decimal. */
  serialNumber: string;
  /** SPKI DER. */
  publicKey: Buffer;
  /** DER ECDSA signature of the issuer over the certificate. */
  signature: Buffer;
  validTo: Date;
}

export function parseCertificate(base64: string): CertificateInfo {
  const plain = base64.replace(/\s/g, '');
  const der = Buffer.from(plain, 'base64');
  const certificate = new X509Certificate(der);
  const [, , signatureNode] = readChildren(readChildren(der)[0].value);
  return {
    base64: plain,
    // ZATCA-VERIFY: digest is base64(hex(sha256(base64 text))), as in the old prototype.
    digest: Buffer.from(
      createHash('sha256').update(plain).digest('hex'),
    ).toString('base64'),
    issuerName: certificate.issuer.split('\n').reverse().join(', '),
    serialNumber: BigInt(`0x${certificate.serialNumber}`).toString(),
    publicKey: certificate.publicKey.export({ type: 'spki', format: 'der' }),
    signature: signatureNode.value.subarray(1),
    validTo: new Date(certificate.validTo),
  };
}
