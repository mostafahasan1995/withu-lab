import { otpStatus, randomOtpCode } from './otp.rules';

describe('randomOtpCode', () => {
  it('always returns 4 digits', () => {
    for (let i = 0; i < 200; i++) {
      expect(randomOtpCode()).toMatch(/^[1-9][0-9]{3}$/);
    }
  });
});

describe('otpStatus', () => {
  const now = new Date('2026-01-01T10:00:00Z');
  const later = new Date('2026-01-01T10:03:00Z');

  it('is open before expiry with attempts left', () => {
    expect(otpStatus({ attempts: 4, expiresAt: later }, now, 5)).toBe('open');
  });

  it('expires exactly at expiresAt', () => {
    expect(otpStatus({ attempts: 0, expiresAt: now }, now, 5)).toBe('expired');
  });

  it('locks once the attempt limit is reached', () => {
    expect(otpStatus({ attempts: 5, expiresAt: later }, now, 5)).toBe('locked');
  });

  it('reports expiry before the lock', () => {
    expect(otpStatus({ attempts: 9, expiresAt: now }, now, 5)).toBe('expired');
  });
});
