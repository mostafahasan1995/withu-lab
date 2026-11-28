import { AesGcmCipher } from './secret-cipher';

const KEY = 'k'.repeat(32);

describe('AesGcmCipher', () => {
  const cipher = new AesGcmCipher(KEY);

  it('round-trips and never stores the plain text', () => {
    const stored = cipher.encrypt('-----BEGIN EC PRIVATE KEY-----secret');
    expect(stored).not.toContain('secret');
    expect(stored.startsWith('v1:')).toBe(true);
    expect(cipher.decrypt(stored)).toBe('-----BEGIN EC PRIVATE KEY-----secret');
  });

  it('uses a fresh IV for every value', () => {
    expect(cipher.encrypt('same')).not.toBe(cipher.encrypt('same'));
  });

  it('rejects a tampered value and a wrong key', () => {
    const stored = cipher.encrypt('value');
    const parts = stored.split(':');
    parts[3] = Buffer.from('tampered').toString('base64');
    expect(() => cipher.decrypt(parts.join(':'))).toThrow();
    expect(() => new AesGcmCipher('x'.repeat(32)).decrypt(stored)).toThrow();
  });

  it('rejects a short key and a malformed value', () => {
    expect(() => new AesGcmCipher('short')).toThrow('32 bytes');
    expect(() => cipher.decrypt('garbage')).toThrow();
  });
});
