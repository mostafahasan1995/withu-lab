import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import { otpStatus } from './otp/otp.rules';
import { ruleFailure } from '../common/validation/rule-failure';
import { UserOrdinary } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { presentOrdinary } from '../users/user.presenter';
import {
  CheckCodeEmailDto,
  LoginOldEmailDto,
  SavePasswordDto,
} from './dto/ordinary-email.dto';
import { OtpMessenger } from './otp/otp-messenger';
import { OtpService, StoredOtp } from './otp/otp.service';
import { IssuedToken, TokenService } from './token/token.service';
import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../config/env.validation';

type WithToken = Record<string, unknown> & IssuedToken;

// How long after the code check the password may still be saved.
const PASSWORD_STEP_WINDOW_MS = 10 * 60_000;
const PASSWORD_ROUNDS = 10;

/** Ordinary sign-up and login with an email: code by email, then a password. */
@Injectable()
export class OrdinaryEmailAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly otp: OtpService,
    private readonly messenger: OtpMessenger,
    private readonly tokens: TokenService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  /** Creates the account (inactive) on first use, or replaces the pending code. */
  async requestCode(email: string): Promise<Record<string, unknown>> {
    const user = await this.prisma.userOrdinary.findUnique({
      where: { email },
    });
    if (user?.deletedAt) {
      throw new ForbiddenException('auth.user_deactivated');
    }
    if (user?.status === 'active') {
      throw new ConflictException('auth.email_exists');
    }

    const otp = await this.otp.issue();
    const data = {
      code: otp.hash,
      codeExpiresAt: otp.expiresAt,
      codeAttempts: 0,
      codeVerifiedAt: null,
      status: 'inactive' as const,
    };
    const saved = user
      ? await this.prisma.userOrdinary.update({ where: { email }, data })
      : await this.prisma.userOrdinary.create({ data: { email, ...data } });

    await this.messenger.sendMail(email, otp.code);
    return presentOrdinary(saved);
  }

  /** Confirms the emailed code; the password step needs this. */
  async checkCode({
    code,
    email,
  }: CheckCodeEmailDto): Promise<{ code: string }> {
    const user = email
      ? await this.checkOwnCode(email, code)
      : await this.checkAnyCode(code);

    await this.prisma.userOrdinary.update({
      where: { id: user.id },
      data: { codeVerifiedAt: new Date() },
    });
    return { code };
  }

  async savePassword({ email, password }: SavePasswordDto): Promise<WithToken> {
    const user = await this.prisma.userOrdinary.findFirst({
      where: { email, deletedAt: null },
    });
    if (!user) {
      throw ruleFailure('email', 'exists');
    }
    const verifiedAt = user.codeVerifiedAt?.getTime() ?? 0;
    if (
      user.status !== 'inactive' ||
      Date.now() - verifiedAt > PASSWORD_STEP_WINDOW_MS
    ) {
      throw new BadRequestException('auth.code_not_verified');
    }

    const saved = await this.prisma.userOrdinary.update({
      where: { id: user.id },
      data: {
        password: await hash(password, PASSWORD_ROUNDS),
        status: 'active',
        code: null,
        codeExpiresAt: null,
        codeAttempts: 0,
        codeVerifiedAt: null,
      },
    });
    return this.withToken(saved);
  }

  async login({ email, password }: LoginOldEmailDto): Promise<WithToken> {
    const user = await this.prisma.userOrdinary.findUnique({
      where: { email },
    });
    if (!user) {
      throw ruleFailure('email', 'exists');
    }
    if (user.deletedAt) {
      throw new ForbiddenException('auth.user_deactivated');
    }
    if (!user.password || !(await compare(password, user.password))) {
      throw new UnauthorizedException('auth.incorrect_password');
    }
    return this.withToken(user);
  }

  // With the email the attempt limit applies to that account.
  private async checkOwnCode(email: string, code: string) {
    const user = await this.prisma.userOrdinary.findFirst({
      where: { email, deletedAt: null },
    });
    const result = await this.otp.verify(
      user?.code ? storedOf(user) : null,
      code,
      () =>
        this.prisma.userOrdinary.update({
          where: { id: user!.id },
          data: { codeAttempts: { increment: 1 } },
        }),
    );
    if (result !== 'ok') {
      throw this.codeFailure(result === 'expired');
    }
    return user!;
  }

  // Old behaviour: the code alone identifies the pending account.
  private async checkAnyCode(code: string) {
    const pending = await this.prisma.userOrdinary.findMany({
      where: {
        code: { not: null },
        codeExpiresAt: { not: null },
        deletedAt: null,
      },
      orderBy: { codeExpiresAt: 'desc' },
      take: 20,
    });
    const match = await this.otp.find(
      pending.map((user) => ({ ...storedOf(user), user })),
      code,
    );
    if (!match) {
      throw this.codeFailure(false);
    }
    const status = otpStatus(
      match,
      new Date(),
      this.config.get('OTP_MAX_ATTEMPTS', { infer: true }),
    );
    if (status !== 'open') {
      throw this.codeFailure(status === 'expired');
    }
    return match.user;
  }

  private codeFailure(expired: boolean): BadRequestException {
    return new BadRequestException(
      expired ? 'auth.code_expired' : 'auth.code_not_found',
    );
  }

  private async withToken(user: UserOrdinary): Promise<WithToken> {
    const token = await this.tokens.issue('ordinary', user.id);
    return { ...presentOrdinary(user), ...token };
  }
}

function storedOf(user: UserOrdinary): StoredOtp {
  return {
    hash: user.code ?? '',
    attempts: user.codeAttempts,
    expiresAt: user.codeExpiresAt ?? new Date(0),
  };
}
