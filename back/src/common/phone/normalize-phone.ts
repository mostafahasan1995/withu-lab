import { BadRequestException } from '@nestjs/common';

/**
 * Old `checkPhoneNumber`: `05x...` or `5x...` becomes `9665x...`, anything else is invalid.
 * Only the business routes normalise; ordinary routes keep the phone as sent.
 */
export function normalizePhone(phone: string): string | null {
  if (phone.startsWith('05')) {
    return `9665${phone.slice(2)}`;
  }
  if (phone.startsWith('5')) {
    return `9665${phone.slice(1)}`;
  }
  return null;
}

/** Like `normalizePhone`, but answers 400 `incorrect number` for an invalid phone. */
export function normalizePhoneOrFail(phone: string): string {
  const normalized = normalizePhone(phone);
  if (!normalized) {
    throw new BadRequestException('auth.incorrect_number');
  }
  return normalized;
}
