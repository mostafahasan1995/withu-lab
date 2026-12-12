import { User, UserOrdinary } from '../generated/prisma/client';
import { toApiRow, toCamelCase } from '../common/serialization/to-api-row';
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

/**
 * What a public answer (no login) shows of a column: `shown` as is, `private` as null (the key
 * stays, so the apps keep their shape), `omitted` not at all (keys the old public answers never had).
 * Every column is listed: a new column fails the type check until someone decides how public it is.
 */
type Exposure = 'shown' | 'private' | 'omitted';

const BUSINESS_EXPOSURE: Record<keyof User, Exposure> = {
  id: 'shown',
  uniqueId: 'shown',
  username: 'shown',
  typeAccount: 'shown',
  phone: 'private',
  companyName: 'shown',
  email: 'private',
  commercialRegistrationNo: 'private',
  cityId: 'shown',
  about: 'shown',
  identityResidence: 'private',
  identityType: 'private',
  taxNumber: 'private',
  image: 'shown',
  statusAccount: 'shown',
  logo: 'shown',
  seal: 'shown',
  nationalAddressCountry: 'private',
  nationalAddressNeighborhood: 'private',
  nationalAddressStreet: 'private',
  nationalAddressPostalCode: 'private',
  nationalAddressBuildingNum: 'private',
  nationalAddressSubNumber: 'private',
  responseDuration: 'shown',
  deletedAt: 'shown',
  createdAt: 'shown',
  updatedAt: 'omitted',
};

/** The old public unit detail already left out the `makeHidden` fields of a tenant. */
const ORDINARY_EXPOSURE: Record<keyof UserOrdinary, Exposure> = {
  id: 'shown',
  uniqueId: 'shown',
  status: 'omitted',
  code: 'omitted',
  codeExpiresAt: 'omitted',
  codeAttempts: 'omitted',
  codeVerifiedAt: 'omitted',
  username: 'shown',
  companyName: 'shown',
  email: 'omitted',
  password: 'omitted',
  identityResidence: 'omitted',
  identityType: 'omitted',
  taxNumber: 'omitted',
  nationality: 'shown',
  country: 'shown',
  city: 'shown',
  fullAddress: 'private',
  phone: 'omitted',
  dateOfBirth: 'private',
  type: 'shown',
  image: 'shown',
  nationalAddressCountry: 'private',
  nationalAddressNeighborhood: 'private',
  nationalAddressStreet: 'private',
  nationalAddressPostalCode: 'private',
  nationalAddressBuildingNum: 'private',
  nationalAddressSubNumber: 'private',
  lastUpdatePassword: 'omitted',
  lastUpdatePhone: 'omitted',
  responseDuration: 'shown',
  deletedAt: 'omitted',
  createdAt: 'shown',
  updatedAt: 'omitted',
};

/** Applies an exposure list to presented JSON; keys of no listed column (loaded relations) are dropped. */
function publicPart(
  presented: Record<string, unknown>,
  exposure: Record<string, Exposure>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(presented).flatMap(([key, value]) => {
      switch (exposure[toCamelCase(key)]) {
        case 'shown':
          return [[key, value]];
        case 'private':
          return [[key, null]];
        default:
          return [];
      }
    }),
  );
}

/**
 * A business user (owner) in a public answer: name, photo, logo, join date and the like.
 * Identity, contact, tax, registration and address fields are null.
 */
export function presentPublicBusiness(user: User): Record<string, unknown> {
  return publicPart(presentBusiness(user), BUSINESS_EXPOSURE);
}

/** A tenant in a public answer (a reviewer on the unit page): name, photo and city, nothing private. */
export function presentPublicOrdinary(
  user: UserOrdinary,
): Record<string, unknown> {
  return publicPart(presentOrdinary(user), ORDINARY_EXPOSURE);
}
