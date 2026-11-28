import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { der, readChildren } from '../asn1/der';

const decodePem = (pem: string) =>
  Buffer.from(pem.replace(/-----[A-Z ]+-----|\s/g, ''), 'base64');

const ECDSA_SHA256 = '1.2.840.10045.4.3.2';
const rdn = (oid: string, value: Buffer) =>
  der.set(der.sequence(der.oid(oid), value));

/**
 * Stand-in for ZATCA's certificate authority in tests and the fake API client:
 * issues a certificate for the public key of a CSR. The issuer looks like ZATCA's sandbox CA.
 */
export function issueTestCertificate(csrPem: string): string {
  const request = readChildren(decodePem(csrPem))[0];
  const [, subject, publicKey] = readChildren(
    readChildren(request.value)[0].value,
  );
  const issuer = der.sequence(
    rdn('0.9.2342.19200300.100.1.25', der.ia5('local')),
    rdn('0.9.2342.19200300.100.1.25', der.ia5('gov')),
    rdn('0.9.2342.19200300.100.1.25', der.ia5('extgazt')),
    rdn('2.5.4.3', der.utf8('PRZEINVOICESCA4-CA')),
  );
  const algorithm = der.sequence(der.oid(ECDSA_SHA256));
  const notBefore = new Date(Date.now() - 86_400_000);
  const notAfter = new Date(Date.now() + 5 * 365 * 86_400_000);
  const tbs = der.sequence(
    der.context(0, der.integer(2)),
    der.unsigned(randomBytes(8)),
    algorithm,
    issuer,
    der.sequence(der.utcTime(notBefore), der.utcTime(notAfter)),
    subject.raw,
    publicKey.raw,
  );
  const { privateKey } = generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });
  const certificate = der.sequence(
    tbs,
    algorithm,
    der.bitString(sign('sha256', tbs, privateKey)),
  );
  return certificate.toString('base64');
}
