import { BadRequestException } from '@nestjs/common';

/** A Saudi mobile: `05` + 8 digits, `5` + 8 digits, or the stored form `9665` + 8 digits. */
const SAUDI_MOBILE = /^(?:05|5|9665)(\d{8})$/;

/**
 * Old `checkPhoneNumber`: `05x...` or `5x...` becomes `9665x...`, anything else is invalid.
 * A phone that is already `9665x...` (what `business/login` answers) is kept, so normalising
 * twice gives the same phone. Only the business routes normalise; ordinary routes keep the
 * phone as sent.
 */
export function normalizePhone(phone: string): string | null {
  const match = SAUDI_MOBILE.exec(phone);
  return match ? `9665${match[1]}` : null;
}

/** Like `normalizePhone`, but answers 400 `incorrect number` for an invalid phone. */
export function normalizePhoneOrFail(phone: string): string {
  const normalized = normalizePhone(phone);
  if (!normalized) {
    throw new BadRequestException('auth.incorrect_number');
  }
  return normalized;
}
