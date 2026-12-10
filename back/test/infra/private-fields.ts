import { randomInt } from 'node:crypto';

const digits = (count: number) =>
  Array.from({ length: count }, () => randomInt(10)).join('');

/**
 * Private columns of a business user, with values unique to the run (identity numbers are unique,
 * and the profile routes refuse an email, tax or registration number another account has).
 */
export const privateBusinessFields = () => ({
  email: `owner-${digits(12)}@private-test.example`,
  identityResidence: `1${digits(9)}`,
  identityType: 'identity' as const,
  taxNumber: `3${digits(14)}`,
  commercialRegistrationNo: `CR${digits(10)}`,
  nationalAddressCountry: `Country-${digits(6)}`,
  nationalAddressNeighborhood: `Hood-${digits(6)}`,
  nationalAddressStreet: `Street-${digits(6)}`,
  nationalAddressPostalCode: `PC-${digits(6)}`,
  nationalAddressBuildingNum: `BN-${digits(6)}`,
  nationalAddressSubNumber: `SN-${digits(6)}`,
});

/** Private columns of a tenant account (also unique to the run). */
export const privateTenantFields = () => ({
  email: `tenant-${digits(12)}@private-test.example`,
  phone: `05${digits(8)}`,
  password: `$2a$04$private-hash-${digits(12)}`,
  identityResidence: `2${digits(9)}`,
  identityType: 'residence' as const,
  taxNumber: `3${digits(14)}`,
  fullAddress: `Full-address-${digits(6)}`,
  dateOfBirth: new Date('1971-03-17T00:00:00.000Z'),
  nationalAddressStreet: `Street-${digits(6)}`,
  nationalAddressPostalCode: `PC-${digits(6)}`,
});

/** The private values as they would appear in JSON, to check that an answer carries none of them. */
export const privateValues = (fields: Record<string, unknown>): string[] =>
  Object.entries(fields)
    .filter(([key]) => key !== 'identityType')
    .map(([, value]) =>
      value instanceof Date ? value.toISOString().slice(0, 10) : String(value),
    );
