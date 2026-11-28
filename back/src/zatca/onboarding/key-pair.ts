import { generateKeyPairSync } from 'node:crypto';

export const KEY_PAIR_GENERATOR = 'ZATCA_KEY_PAIR_GENERATOR';

export interface KeyPairGenerator {
  /** A new private key as PEM. */
  generatePrivateKeyPem(): string;
}

/** ZATCA requires ECDSA keys on the secp256k1 curve. */
export class Secp256k1KeyPairGenerator implements KeyPairGenerator {
  generatePrivateKeyPem(): string {
    const { privateKey } = generateKeyPairSync('ec', {
      namedCurve: 'secp256k1',
    });
    // SEC1 "EC PRIVATE KEY", the form `openssl ecparam -genkey` writes.
    return privateKey.export({ type: 'sec1', format: 'pem' }).toString();
  }
}
