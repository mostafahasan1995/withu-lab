import { Environment, validateEnv } from './env.validation';

const DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
const SECRET = 'x'.repeat(32);
const BASE = {
  DATABASE_URL,
  JWT_SECRET_BUSINESS: SECRET,
  JWT_SECRET_ORDINARY: SECRET,
  JWT_SECRET_ADMIN: SECRET,
  JWT_SECRET_EMPLOYEE: SECRET,
  ZATCA_ENCRYPTION_KEY: SECRET,
  PAYMENT_WEBHOOK_SECRET: SECRET,
};

describe('validateEnv', () => {
  it('applies defaults when optional variables are missing', () => {
    const env = validateEnv(BASE);

    expect(env.NODE_ENV).toBe(Environment.Development);
    expect(env.PORT).toBe(3000);
    expect(env.DATABASE_URL).toBe(DATABASE_URL);
  });

  it('converts PORT from string to number', () => {
    const env = validateEnv({
      ...BASE,
      NODE_ENV: 'production',
      PORT: '8080',
    });

    expect(env.NODE_ENV).toBe(Environment.Production);
    expect(env.PORT).toBe(8080);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => validateEnv({ ...BASE, NODE_ENV: 'staging' })).toThrow(
      /Invalid environment variables: NODE_ENV/,
    );
  });

  it('rejects a non-numeric PORT', () => {
    expect(() => validateEnv({ ...BASE, PORT: 'abc' })).toThrow(
      /Invalid environment variables: PORT/,
    );
  });

  it('requires a PostgreSQL DATABASE_URL', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL must be/);
    expect(() => validateEnv({ DATABASE_URL: 'mysql://x' })).toThrow(
      /DATABASE_URL must be/,
    );
  });

  it('applies the OTP and JWT defaults', () => {
    const env = validateEnv(BASE);

    expect(env.OTP_TTL_SECONDS).toBe(180);
    expect(env.OTP_MAX_ATTEMPTS).toBe(5);
    expect(env.JWT_TTL).toBe(5_256_000);
    expect(env.OTP_FIXED_CODE).toBeUndefined();
  });

  it('fails startup when a JWT secret is missing or shorter than 32 chars', () => {
    expect(() => validateEnv({ ...BASE, JWT_SECRET_ADMIN: 'short' })).toThrow(
      /JWT_SECRET_ADMIN/,
    );
    expect(() =>
      validateEnv({ ...BASE, JWT_SECRET_EMPLOYEE: undefined }),
    ).toThrow(/JWT_SECRET_EMPLOYEE/);
  });

  it('allows OTP_FIXED_CODE outside production only', () => {
    expect(
      validateEnv({ ...BASE, OTP_FIXED_CODE: '0000' }).OTP_FIXED_CODE,
    ).toBe('0000');
    expect(() =>
      validateEnv({ ...BASE, NODE_ENV: 'production', OTP_FIXED_CODE: '0000' }),
    ).toThrow(/OTP_FIXED_CODE must not be set in production/);
    expect(() => validateEnv({ ...BASE, OTP_FIXED_CODE: '12' })).toThrow(
      /OTP_FIXED_CODE must be 4 digits/,
    );
  });

  it('treats an empty OTP_FIXED_CODE as unset', () => {
    const env = validateEnv({
      ...BASE,
      NODE_ENV: 'production',
      OTP_FIXED_CODE: '',
    });

    expect(env.OTP_FIXED_CODE).toBeUndefined();
  });
  it('defaults to the local storage driver without S3 settings', () => {
    const env = validateEnv(BASE);

    expect(env.STORAGE_DRIVER).toBe('local');
    expect(env.REDIS_URL).toBe('redis://localhost:6379');
  });

  it('requires the S3 settings only for the s3 driver', () => {
    expect(() => validateEnv({ ...BASE, STORAGE_DRIVER: 's3' })).toThrow(
      /STORAGE_ENDPOINT/,
    );
    expect(() =>
      validateEnv({
        ...BASE,
        STORAGE_DRIVER: 's3',
        STORAGE_ENDPOINT: 'https://fra1.example.com',
        STORAGE_REGION: 'fra1',
        STORAGE_BUCKET: 'bucket',
        STORAGE_KEY: 'key',
        STORAGE_SECRET: 'secret',
      }),
    ).not.toThrow();
  });

  it('needs a ZATCA encryption key of at least 32 bytes', () => {
    const { ZATCA_ENCRYPTION_KEY: _key, ...without } = BASE;
    expect(() => validateEnv(without)).toThrow(/ZATCA_ENCRYPTION_KEY/);
    expect(() =>
      validateEnv({ ...BASE, ZATCA_ENCRYPTION_KEY: 'short' }),
    ).toThrow(/ZATCA_ENCRYPTION_KEY/);
  });

  it('defaults ZATCA_ENV to sandbox and rejects unknown environments', () => {
    expect(validateEnv(BASE).ZATCA_ENV).toBe('sandbox');
    expect(validateEnv({ ...BASE, ZATCA_ENV: 'production' }).ZATCA_ENV).toBe(
      'production',
    );
    expect(() => validateEnv({ ...BASE, ZATCA_ENV: 'live' })).toThrow(
      /ZATCA_ENV/,
    );
  });
});
