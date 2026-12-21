import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { compare, hash } from 'bcryptjs';
import { Environment, EnvironmentVariables } from '../../config/env.validation';
import { otpStatus, randomOtpCode } from './otp.rules';

export interface IssuedOtp {
  /** Send this to the user; never store or log it. */
  code: string;
  /** Store this. */
  hash: string;
  expiresAt: Date;
}

export interface StoredOtp {
  hash: string;
  attempts: number;
  expiresAt: Date;
}

export type OtpResult = 'ok' | 'missing' | 'expired' | 'locked' | 'wrong';

const HASH_ROUNDS = 8;

/**
 * Creates and checks one-time codes: random, hashed in the database, expiring,
 * with an attempt limit. Callers store the row, so a new code replaces the old one.
 */
@Injectable()
export class OtpService {
  constructor(
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async issue(): Promise<IssuedOtp> {
    const ttl = this.config.get('OTP_TTL_SECONDS', { infer: true });
    const code = this.fixedCode() ?? randomOtpCode();
    return {
      code,
      hash: await hash(code, HASH_ROUNDS),
      expiresAt: new Date(Date.now() + ttl * 1000),
    };
  }

  /** When a stored code was issued: its expiry minus the code lifetime. */
  issuedAt(stored: Pick<StoredOtp, 'expiresAt'>): Date {
    const ttl = this.config.get('OTP_TTL_SECONDS', { infer: true });
    return new Date(stored.expiresAt.getTime() - ttl * 1000);
  }

  /** `onWrongCode` lets the caller persist the failed attempt. */
  async verify(
    stored: StoredOtp | null,
    code: string,
    onWrongCode: () => Promise<unknown>,
  ): Promise<OtpResult> {
    if (!stored) {
      return 'missing';
    }
    const status = otpStatus(
      stored,
      new Date(),
      this.config.get('OTP_MAX_ATTEMPTS', { infer: true }),
    );
    if (status !== 'open') {
      return status;
    }
    if (await compare(code, stored.hash)) {
      return 'ok';
    }
    await onWrongCode();
    return 'wrong';
  }

  /**
   * The stored code that `code` belongs to. The old email flow looks a code up
   * without the email, so this scans the few pending codes.
   */
  async find<T extends StoredOtp>(
    candidates: T[],
    code: string,
  ): Promise<T | undefined> {
    for (const candidate of candidates) {
      if (await compare(code, candidate.hash)) {
        return candidate;
      }
    }
    return undefined;
  }

  // The fixed code is for dev and tests only; env validation also rejects it in production.
  private fixedCode(): string | undefined {
    const production =
      this.config.get('NODE_ENV', { infer: true }) === Environment.Production;
    return production
      ? undefined
      : this.config.get('OTP_FIXED_CODE', { infer: true });
  }
}
