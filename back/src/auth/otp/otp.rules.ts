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

/** A new code for the same phone is refused for this long after the last one was sent. */
export const RESEND_COOLDOWN_SECONDS = 60;

/**
 * Seconds left before another code may be sent for a phone whose current code was issued at
 * `issuedAt` (0 when it may be sent now).
 */
export function resendWaitSeconds(issuedAt: Date, now: Date): number {
  const elapsed = (now.getTime() - issuedAt.getTime()) / 1000;
  return elapsed >= RESEND_COOLDOWN_SECONDS
    ? 0
    : Math.ceil(RESEND_COOLDOWN_SECONDS - elapsed);
}
