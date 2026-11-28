import { User, UserOrdinary } from '../generated/prisma/client';
import { toApiRow } from '../common/serialization/to-api-row';
import { diffForHumans } from './diff-for-humans';

/** Business user JSON as Laravel serialises it (`updated_at` is hidden). */
export function presentBusiness(user: User): Record<string, unknown> {
  return toApiRow(user, ['updatedAt']);
}

/**
 * Ordinary user JSON. Hidden like the old `$hidden` (`updated_at`, `code`), plus
 * the password hash and the OTP bookkeeping the old API leaked or did not have.
 */
export function presentOrdinary(user: UserOrdinary): Record<string, unknown> {
  return {
    ...toApiRow(user, [
      'updatedAt',
      'code',
      'codeAttempts',
      'codeVerifiedAt',
      'password',
    ]),
    date_of_birth: user.dateOfBirth?.toISOString().slice(0, 10) ?? null,
    // Old accessor: a human readable "3 minutes ago".
    last_update_password: diffForHumans(user.lastUpdatePassword),
  };
}
