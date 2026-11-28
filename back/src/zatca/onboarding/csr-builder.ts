import { createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { der } from '../asn1/der';
import { ZatcaEnv } from '../../config/env.validation';

export const CSR_BUILDER = 'ZATCA_CSR_BUILDER';

export interface CsrSubject {
  /** VAT registration number: 15 digits, starts and ends with 3 (UID). */
  vatNumber: string;
  /** EGS serial number `1-Solution|2-Version|3-Serial` (SN). */
  egsSerialNumber: string;
  commonName: string;
  organizationUnitName: string;
  organizationName: string;
  /** Four flags: tax, simplified, future, future (title). */
  invoiceTypes: string;
  registeredAddress: string;
  businessCategory: string;
}

export interface CsrBuilder {
  /** PEM certificate request for the private key. */
  build(
    privateKeyPem: string,
    subject: CsrSubject,
    environment: ZatcaEnv,
  ): string;
}

const OID = {
  commonName: '2.5.4.3',
  country: '2.5.4.6',
  organization: '2.5.4.10',
  organizationUnit: '2.5.4.11',
  title: '2.5.4.12',
  businessCategory: '2.5.4.15',
  registeredAddress: '2.5.4.26',
  // Openssl's "SN" short name in the ZATCA template is the surname attribute.
  serialNumber: '2.5.4.4',
  userId: '0.9.2342.19200300.100.1.1',
  certificateTemplateName: '1.3.6.1.4.1.311.20.2',
  subjectAltName: '2.5.29.17',
  extensionRequest: '1.2.840.113549.1.9.14',
  ecdsaWithSha256: '1.2.840.10045.4.3.2',
};

// ZATCA-VERIFY: template name and string type per environment. The old prototype used a UTF8String for
// the sandbox name and a PrintableString for simulation and production.
const TEMPLATES: Record<ZatcaEnv, () => Buffer> = {
  [ZatcaEnv.Sandbox]: () => der.utf8('TSTZATCA-Code-Signing'),
  [ZatcaEnv.Simulation]: () => der.printable('PREZATCA-Code-Signing'),
  [ZatcaEnv.Production]: () => der.printable('ZATCA-Code-Signing'),
};

const attribute = (oid: string, value: string) =>
  der.set(der.sequence(der.oid(oid), der.utf8(value)));

const extension = (oid: string, value: Buffer) =>
  der.sequence(der.oid(oid), der.octetString(value));

/** PKCS#10 request built by hand (Node has no CSR API), signed with ecdsa-with-SHA256. */
export class Pkcs10CsrBuilder implements CsrBuilder {
  build(
    privateKeyPem: string,
    subject: CsrSubject,
    environment: ZatcaEnv,
  ): string {
    const key = createPrivateKey(privateKeyPem);
    const publicKey = createPublicKey(key).export({
      type: 'spki',
      format: 'der',
    });

    // ZATCA-VERIFY: subject attribute order (CN, OU, O, C as in the ZATCA openssl template).
    const name = der.sequence(
      attribute(OID.commonName, subject.commonName),
      attribute(OID.organizationUnit, subject.organizationUnitName),
      attribute(OID.organization, subject.organizationName),
      attribute(OID.country, 'SA'),
    );
    const alternativeName = der.sequence(
      der.context(
        4,
        der.sequence(
          attribute(OID.serialNumber, subject.egsSerialNumber),
          attribute(OID.userId, subject.vatNumber),
          attribute(OID.title, subject.invoiceTypes),
          attribute(OID.registeredAddress, subject.registeredAddress),
          attribute(OID.businessCategory, subject.businessCategory),
        ),
      ),
    );
    const extensions = der.sequence(
      extension(OID.certificateTemplateName, TEMPLATES[environment]()),
      extension(OID.subjectAltName, alternativeName),
    );
    const info = der.sequence(
      der.integer(0),
      name,
      publicKey,
      der.context(
        0,
        der.sequence(der.oid(OID.extensionRequest), der.set(extensions)),
      ),
    );
    const signature = sign('sha256', info, key);
    const request = der.sequence(
      info,
      der.sequence(der.oid(OID.ecdsaWithSha256)),
      der.bitString(signature),
    );
    const lines = request.toString('base64').match(/.{1,64}/g) ?? [];
    return [
      '-----BEGIN CERTIFICATE REQUEST-----',
      ...lines,
      '-----END CERTIFICATE REQUEST-----',
      '',
    ].join('\n');
  }
}
