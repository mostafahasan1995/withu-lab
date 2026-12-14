import { randomInt } from 'node:crypto';

export interface OtpState {
  attempts: number;
  expiresAt: Date;
}

/** A 4-digit code without leading zero, like the old `rand(1000, 9999)`. */
export function randomOtpCode(): string {
  return String(randomInt(1000, 10_000));
}

/** Whether a stored code may still be tried, before the code itself is compared. */
export function otpStatus(
  entry: OtpState,
  now: Date,
  maxAttempts: number,
): 'open' | 'expired' | 'locked' {
  if (entry.expiresAt <= now) {
    return 'expired';
  }
  return entry.attempts >= maxAttempts ? 'locked' : 'open';
}
