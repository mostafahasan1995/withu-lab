import {
  otpStatus,
  randomOtpCode,
  RESEND_COOLDOWN_SECONDS,
  resendWaitSeconds,
} from './otp.rules';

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

describe('resendWaitSeconds', () => {
  const issued = new Date('2026-01-01T10:00:00Z');
  const after = (seconds: number) =>
    new Date(issued.getTime() + seconds * 1000);

  it('waits a whole minute after a code was sent', () => {
    expect(RESEND_COOLDOWN_SECONDS).toBe(60);
    expect(resendWaitSeconds(issued, issued)).toBe(60);
    expect(resendWaitSeconds(issued, after(0.5))).toBe(60);
    expect(resendWaitSeconds(issued, after(45))).toBe(15);
    expect(resendWaitSeconds(issued, after(59.2))).toBe(1);
  });

  it('allows a new code from 60 seconds on', () => {
    expect(resendWaitSeconds(issued, after(60))).toBe(0);
    expect(resendWaitSeconds(issued, after(600))).toBe(0);
  });
});
