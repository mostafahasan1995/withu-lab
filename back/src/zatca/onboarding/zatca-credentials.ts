import { Inject, Injectable } from '@nestjs/common';
import type { ZatcaSetting } from '../../generated/prisma/client';
import type { ApiCredentials } from '../api/zatca-api-client';
import { SECRET_CIPHER, type SecretCipher } from '../crypto/secret-cipher';
import type { SigningCredentials } from '../invoice/xades-signer';

export interface StageCredentials {
  signing: SigningCredentials;
  api: ApiCredentials;
}

/** Decrypts the stored keys, certificates and secrets of a seller. Never log or return the result. */
@Injectable()
export class ZatcaCredentials {
  constructor(@Inject(SECRET_CIPHER) private readonly cipher: SecretCipher) {}

  encrypt(value: string): string {
    return this.cipher.encrypt(value);
  }

  /** Compliance stage (sample documents), or null before the compliance CSID. */
  forCompliance(setting: ZatcaSetting): StageCredentials | null {
    return this.build(
      setting.privateKey,
      setting.complianceCertificate,
      setting.complianceSecret,
    );
  }

  /** Production stage (real documents), or null before the production CSID. */
  forProduction(setting: ZatcaSetting): StageCredentials | null {
    return this.build(
      setting.privateKey,
      setting.productionCertificate,
      setting.productionSecret,
    );
  }

  private build(
    key: string | null,
    certificate: string | null,
    secret: string | null,
  ): StageCredentials | null {
    if (!key || !certificate || !secret) return null;
    const plainCertificate = this.cipher.decrypt(certificate);
    return {
      signing: {
        privateKeyPem: this.cipher.decrypt(key),
        certificate: plainCertificate,
      },
      api: {
        certificate: plainCertificate,
        secret: this.cipher.decrypt(secret),
      },
    };
  }
}
