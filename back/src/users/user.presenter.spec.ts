import type { User, UserOrdinary } from '../generated/prisma/client';
import {
  presentBusiness,
  presentOrdinary,
  presentPublicBusiness,
  presentPublicOrdinary,
} from './user.presenter';

const at = new Date('2026-01-02T03:04:05.000Z');

const owner: User = {
  id: 'owner-1',
  uniqueId: 'B-1',
  username: 'Owner Name',
  typeAccount: 'business',
  phone: '966500000001',
  companyName: 'Al Noor Stays',
  email: 'owner@example.com',
  commercialRegistrationNo: '1010123456',
  cityId: 'city-1',
  about: 'We rent flats',
  identityResidence: '1023456789',
  identityType: 'identity',
  taxNumber: '300000000000003',
  image: 'images/Business/Profile/a.webp',
  statusAccount: 'active',
  logo: 'images/Business/Logo/a.webp',
  seal: 'images/Business/Seal/a.webp',
  nationalAddressCountry: 'SA',
  nationalAddressNeighborhood: 'Al Olaya',
  nationalAddressStreet: 'King Fahd Rd',
  nationalAddressPostalCode: '12211',
  nationalAddressBuildingNum: '7788',
  nationalAddressSubNumber: '1234',
  responseDuration: 60,
  deletedAt: null,
  createdAt: at,
  updatedAt: at,
};

const tenant: UserOrdinary = {
  id: 'tenant-1',
  uniqueId: 'U-1',
  status: 'active',
  code: 'hashed-code',
  codeExpiresAt: at,
  codeAttempts: 1,
  codeVerifiedAt: at,
  username: 'Tenant Name',
  companyName: null,
  email: 'tenant@example.com',
  password: '$2a$10$hash',
  identityResidence: '2023456789',
  identityType: 'residence',
  taxNumber: '300000000000004',
  nationality: 'SA',
  country: 'Saudi Arabia',
  city: 'Riyadh',
  fullAddress: 'Street 1, Riyadh',
  phone: '0500000002',
  dateOfBirth: new Date('1990-05-06T00:00:00.000Z'),
  type: 'individual',
  image: 'images/Ordinary/a.webp',
  nationalAddressCountry: 'SA',
  nationalAddressNeighborhood: 'Al Malqa',
  nationalAddressStreet: 'Street 9',
  nationalAddressPostalCode: '13521',
  nationalAddressBuildingNum: '1111',
  nationalAddressSubNumber: '2222',
  lastUpdatePassword: at,
  lastUpdatePhone: at,
  responseDuration: 30,
  deletedAt: null,
  createdAt: at,
  updatedAt: at,
};

const OWNER_PRIVATE = [
  'phone',
  'email',
  'commercial_registration_no',
  'identity_residence',
  'identity_type',
  'tax_number',
  'national_address_country',
  'national_address_neighborhood',
  'national_address_street',
  'national_address_postal_code',
  'national_address_building_num',
  'national_address_sub_number',
];

describe('presentPublicBusiness', () => {
  it('keeps every key of the owner JSON and nulls the private ones', () => {
    const full = presentBusiness(owner);
    const shown = presentPublicBusiness(owner);

    expect(Object.keys(shown)).toEqual(Object.keys(full));
    for (const key of OWNER_PRIVATE) {
      expect(shown[key]).toBeNull();
    }
    expect(shown).toMatchObject({
      id: 'owner-1',
      unique_id: 'B-1',
      username: 'Owner Name',
      company_name: 'Al Noor Stays',
      about: 'We rent flats',
      image: 'images/Business/Profile/a.webp',
      logo: 'images/Business/Logo/a.webp',
      response_duration: 60,
      created_at: '2026-01-02T03:04:05.000000Z',
    });
  });

  it('carries none of the private values', () => {
    const text = JSON.stringify(presentPublicBusiness(owner));
    for (const column of [
      'phone',
      'email',
      'commercialRegistrationNo',
      'identityResidence',
      'taxNumber',
      'nationalAddressStreet',
      'nationalAddressPostalCode',
      'nationalAddressBuildingNum',
      'nationalAddressSubNumber',
    ] as const) {
      expect(text).not.toContain(String(owner[column]));
    }
  });

  it('drops loaded relations (raw rows of other people)', () => {
    const withRelations = Object.assign({}, owner, {
      businessReviews: [{ userOrdinary: tenant }],
      termsConditions: { id: 'terms-1' },
    });

    const shown = presentPublicBusiness(withRelations);

    expect(shown).not.toHaveProperty('business_reviews');
    expect(shown).not.toHaveProperty('terms_conditions');
    expect(JSON.stringify(shown)).not.toContain('$2a$10$hash');
  });

  it('leaves the owner view untouched', () => {
    expect(presentBusiness(owner)).toMatchObject({
      phone: '966500000001',
      email: 'owner@example.com',
      identity_residence: '1023456789',
      tax_number: '300000000000003',
      commercial_registration_no: '1010123456',
      national_address_street: 'King Fahd Rd',
    });
  });
});

describe('presentPublicOrdinary', () => {
  it('keeps the old public keys, with address and birth date null', () => {
    const shown = presentPublicOrdinary(tenant);

    expect(Object.keys(shown).sort()).toEqual(
      [
        'id',
        'unique_id',
        'username',
        'company_name',
        'nationality',
        'country',
        'city',
        'full_address',
        'date_of_birth',
        'type',
        'image',
        'national_address_country',
        'national_address_neighborhood',
        'national_address_street',
        'national_address_postal_code',
        'national_address_building_num',
        'national_address_sub_number',
        'response_duration',
        'created_at',
      ].sort(),
    );
    expect(shown).toMatchObject({
      id: 'tenant-1',
      username: 'Tenant Name',
      city: 'Riyadh',
      image: 'images/Ordinary/a.webp',
      full_address: null,
      date_of_birth: null,
      national_address_street: null,
      national_address_postal_code: null,
    });
  });

  it('carries no contact, identity, password or code values', () => {
    const text = JSON.stringify(presentPublicOrdinary(tenant));
    for (const secret of [
      'tenant@example.com',
      '$2a$10$hash',
      'hashed-code',
      '2023456789',
      '300000000000004',
      '0500000002',
      'Street 1, Riyadh',
      '1990-05-06',
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it('leaves the own-profile view untouched', () => {
    expect(presentOrdinary(tenant)).toMatchObject({
      email: 'tenant@example.com',
      phone: '0500000002',
      full_address: 'Street 1, Riyadh',
      date_of_birth: '1990-05-06',
    });
  });
});
