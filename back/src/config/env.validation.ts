import { plainToInstance, Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  ValidateIf,
  validateSync,
} from 'class-validator';

export enum Environment {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

export enum StorageDriver {
  Local = 'local',
  S3 = 's3',
}

export enum QueueDriver {
  BullMq = 'bullmq',
  Memory = 'memory',
}

export enum RealtimeDriver {
  Redis = 'redis',
  Memory = 'memory',
}

const isS3 = (env: EnvironmentVariables) =>
  env.STORAGE_DRIVER === StorageDriver.S3;

export enum ZatcaEnv {
  Sandbox = 'sandbox',
  Simulation = 'simulation',
  Production = 'production',
}

const DEV_PAYMENT_SECRET = 'dev-payment-webhook-secret';

export class EnvironmentVariables {
  @IsEnum(Environment)
  NODE_ENV: Environment = Environment.Development;

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  @Matches(/^postgres(ql)?:\/\//, {
    message: 'DATABASE_URL must be a PostgreSQL connection string',
  })
  DATABASE_URL: string;

  /** `*` (Laravel default) or a comma-separated list of allowed origins. */
  @IsString()
  CORS_ORIGIN: string = '*';

  /** Reverse proxies in front of the app (e.g. 1 behind nginx), for real client IPs. */
  @IsInt()
  @Min(0)
  @Max(10)
  TRUST_PROXY_HOPS: number = 0;

  // One signing secret per actor, so a token of one actor never opens another's routes.
  @MinLength(32)
  JWT_SECRET_BUSINESS: string;

  @MinLength(32)
  JWT_SECRET_ORDINARY: string;

  @MinLength(32)
  JWT_SECRET_ADMIN: string;

  @MinLength(32)
  JWT_SECRET_EMPLOYEE: string;

  /** Token lifetime in minutes (the old API used about 10 years). */
  @IsInt()
  @Min(1)
  JWT_TTL: number = 5_256_000;

  /** Minutes a price snapshot can be used to book. */
  @IsInt()
  @Min(1)
  PRICE_SNAPSHOT_TTL_MINUTES: number = 30;

  @IsInt()
  @Min(1)
  OTP_TTL_SECONDS: number = 180;

  @IsInt()
  @Min(1)
  OTP_MAX_ATTEMPTS: number = 5;

  /** Dev/test only: every OTP gets this code. Startup fails when set in production. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value || undefined)
  @Matches(/^[0-9]{4}$/, { message: 'OTP_FIXED_CODE must be 4 digits' })
  OTP_FIXED_CODE?: string;
  @IsEnum(StorageDriver)
  STORAGE_DRIVER: StorageDriver = StorageDriver.Local;

  /** Folder of the local-disk driver, relative to the working directory. */
  @IsString()
  STORAGE_LOCAL_DIR: string = 'storage/uploads';

  /** Folder of the per-row translation JSON files (old `translate_file_path`). */
  @IsString()
  TRANSLATIONS_DIR: string = 'storage/translations';

  /** Base URL that serves stored files (CDN or Spaces endpoint). */
  @IsOptional()
  @IsString()
  STORAGE_PUBLIC_URL?: string;

  // The S3 settings (DigitalOcean Spaces) are required only for the s3 driver.
  @ValidateIf(isS3)
  @IsNotEmpty()
  @IsString()
  STORAGE_ENDPOINT?: string;

  @ValidateIf(isS3)
  @IsNotEmpty()
  @IsString()
  STORAGE_REGION?: string;

  @ValidateIf(isS3)
  @IsNotEmpty()
  @IsString()
  STORAGE_BUCKET?: string;

  @ValidateIf(isS3)
  @IsNotEmpty()
  @IsString()
  STORAGE_KEY?: string;

  @ValidateIf(isS3)
  @IsNotEmpty()
  @IsString()
  STORAGE_SECRET?: string;

  @Matches(/^rediss?:\/\//, { message: 'REDIS_URL must be a redis:// URL' })
  REDIS_URL: string = 'redis://localhost:6379';

  /** Defaults to memory when NODE_ENV is test, to bullmq otherwise. */
  @IsOptional()
  @IsEnum(QueueDriver)
  QUEUE_DRIVER?: QueueDriver;

  /**
   * How realtime events reach every server instance: through Redis pub/sub, or in this process only.
   * Defaults to memory when NODE_ENV is test, to redis otherwise.
   */
  @IsOptional()
  @IsEnum(RealtimeDriver)
  REALTIME_DRIVER?: RealtimeDriver;

  /** ZATCA (Fatoora) environment the deployment talks to. */
  @IsEnum(ZatcaEnv)
  ZATCA_ENV: ZatcaEnv = ZatcaEnv.Sandbox;

  /** Overrides the Fatoora gateway URL of ZATCA_ENV. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value || undefined)
  @IsString()
  ZATCA_BASE_URL?: string;

  /** Protects ZATCA private keys and secrets at rest (AES-256-GCM); at least 32 bytes. */
  @MinLength(32)
  ZATCA_ENCRYPTION_KEY: string;

  /** Secret that signs the payment provider webhooks (must be set to a real value in production). */
  @MinLength(16)
  PAYMENT_WEBHOOK_SECRET: string = DEV_PAYMENT_SECRET;

  /**
   * Origins a client's payment `return_url` may point to, comma-separated
   * (e.g. `https://withu.sa,https://www.withu.sa`). Unset: any http(s) URL (development).
   */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value || undefined)
  @IsString()
  PAYMENT_RETURN_ORIGINS?: string;

  /** fastforex.io key for the daily exchange-rate refresh ("demo" like the old code). */
  @IsString()
  EXCHANGE_RATE_API_KEY: string = 'demo';
}

// Used by ConfigModule: fails fast at startup when a setting is missing or invalid.
export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const env = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(env);
  if (env.NODE_ENV === Environment.Production && env.OTP_FIXED_CODE) {
    throw new Error(
      'Invalid environment variables: OTP_FIXED_CODE must not be set in production',
    );
  }

  if (
    env.NODE_ENV === Environment.Production &&
    env.PAYMENT_WEBHOOK_SECRET === DEV_PAYMENT_SECRET
  ) {
    throw new Error(
      'Invalid environment variables: PAYMENT_WEBHOOK_SECRET must be set in production',
    );
  }
  if (errors.length > 0) {
    const details = errors
      .flatMap((error) => Object.values(error.constraints ?? {}))
      .join('; ');
    throw new Error(`Invalid environment variables: ${details}`);
  }

  return env;
}
