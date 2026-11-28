import { X509Certificate, createPublicKey, verify } from 'node:crypto';
import { ZatcaEnv } from '../../config/env.validation';
import { readChildren } from '../asn1/der';
import { Pkcs10CsrBuilder, type CsrSubject } from './csr-builder';
import { Secp256k1KeyPairGenerator } from './key-pair';

const subject: CsrSubject = {
  vatNumber: '399999999900003',
  egsSerialNumber: '1-WithU|2-1.0|3-ed22f1d8-e6a2-1118-9b58-d9a8f11e445f',
  commonName: 'EGS1-399999999900003',
  organizationUnitName: 'Riyadh Branch',
  organizationName: 'Maximum Speed Tech Supply LTD',
  invoiceTypes: '1100',
  registeredAddress: 'RRRD2929',
  businessCategory: 'Supply activities',
};

const decode = (pem: string) =>
  Buffer.from(pem.replace(/-----[A-Z ]+-----|\s/g, ''), 'base64');

describe('key pair and CSR', () => {
  const keys = new Secp256k1KeyPairGenerator();

  it('generates a secp256k1 private key', () => {
    const pem = keys.generatePrivateKeyPem();
    expect(pem).toContain('BEGIN EC PRIVATE KEY');
    expect(createPublicKey(pem).asymmetricKeyDetails?.namedCurve).toBe(
      'secp256k1',
    );
  });

  it('builds a request with a valid signature and the ZATCA fields', () => {
    const pem = keys.generatePrivateKeyPem();
    const csr = new Pkcs10CsrBuilder().build(pem, subject, ZatcaEnv.Sandbox);
    expect(csr).toMatch(/^-----BEGIN CERTIFICATE REQUEST-----\n/);

    const [info, algorithm, signature] = readChildren(
      readChildren(decode(csr))[0].value,
    );
    expect(algorithm.value.toString('hex')).toBe('06082a8648ce3d040302');
    const valid = verify(
      'sha256',
      info.raw,
      createPublicKey(pem),
      signature.value.subarray(1),
    );
    expect(valid).toBe(true);

    const text = info.raw.toString('utf8');
    for (const value of Object.values(subject)) expect(text).toContain(value);
    expect(text).toContain('TSTZATCA-Code-Signing');
    expect(text).toContain('SA');
    // certificateTemplateName extension OID 1.3.6.1.4.1.311.20.2
    expect(info.raw.toString('hex')).toContain('2b06010401823714');
  });

  it('uses the production template name outside the sandbox', () => {
    const pem = keys.generatePrivateKeyPem();
    const csr = new Pkcs10CsrBuilder().build(pem, subject, ZatcaEnv.Production);
    expect(decode(csr).toString('utf8')).toContain('ZATCA-Code-Signing');
    expect(decode(csr).toString('utf8')).not.toContain('TSTZATCA');
  });

  it('is not a certificate', () => {
    expect(() => new X509Certificate(decode('AAAA'))).toThrow();
  });
});
