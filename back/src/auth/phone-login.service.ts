import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  normalizePhone,
  normalizePhoneOrFail,
  storedPhoneForms,
} from '../common/phone/normalize-phone';
import { PrismaService } from '../prisma/prisma.service';
import {
  BUSINESS_USER_CREATED,
  BusinessUserCreated,
} from '../users/user-events';
import { presentBusiness, presentOrdinary } from '../users/user.presenter';
import { resendWaitSeconds } from './otp/otp.rules';
import { OtpMessenger } from './otp/otp-messenger';
import { OtpService } from './otp/otp.service';
import { IssuedToken, TokenService } from './token/token.service';

export type PhoneActor = 'business' | 'ordinary';

/** An account of either kind, ready to be answered. */
interface PhoneAccount {
  id: string;
  deleted: boolean;
  present(): Record<string, unknown>;
}

interface PhoneAccounts {
  find(phone: string): Promise<PhoneAccount | null>;
  create(phone: string): Promise<PhoneAccount>;
}

/**
 * Phone OTP login shared by business and ordinary users: `requestCode` stores a code
 * (one per phone) and sends it, `checkCode` verifies it and returns the account with a token.
 */
@Injectable()
export class PhoneLoginService {
  private readonly accounts: Record<PhoneActor, PhoneAccounts> = {
    business: {
      find: async (phone) => {
        const user = await this.prisma.user.findUnique({ where: { phone } });
        return user && this.business(user);
      },
      create: async (phone) => {
        const user = await this.prisma.user.create({ data: { phone } });
        const event: BusinessUserCreated = { userId: user.id };
        this.events.emit(BUSINESS_USER_CREATED, event);
        return this.business(user);
      },
    },
    ordinary: {
      // An account saved before phones were normalised is found under its old form.
      find: async (phone) => {
        const forms = storedPhoneForms(phone);
        const users = await this.prisma.userOrdinary.findMany({
          where: { phone: { in: forms } },
        });
        const user = forms
          .map((form) => users.find((row) => row.phone === form))
          .find((row) => row !== undefined);
        return user ? this.ordinary(user) : null;
      },
      create: async (phone) =>
        this.ordinary(
          await this.prisma.userOrdinary.create({ data: { phone } }),
        ),
    },
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly otp: OtpService,
    private readonly messenger: OtpMessenger,
    private readonly tokens: TokenService,
    private readonly events: EventEmitter2,
  ) {}

  /**
   * Returns the phone the code was sent to, normalised (`9665…`). Both kinds take a Saudi mobile
   * only (`05…`, `5…` or `9665…`; ordinary routes drop a leading `+`). A new code for the same
   * phone within a minute of the last one is refused (429).
   */
  async requestCode(
    actor: PhoneActor,
    rawPhone: string,
    channel: 'sms' | 'whatsapp',
  ): Promise<string> {
    const phone = normalizePhoneOrFail(rawPhone);
    await this.assertResendAllowed(phone);

    // The account is created on first login, before the code is verified (old behaviour).
    const account = await this.accounts[actor].find(phone);
    if (account?.deleted) {
      throw new ForbiddenException('auth.user_deactivated');
    }
    if (!account) {
      await this.accounts[actor].create(phone);
    }

    const otp = await this.otp.issue();
    const stored = { code: otp.hash, attempts: 0, expiresAt: otp.expiresAt };
    await this.prisma.verificationCode.upsert({
      where: { phone },
      create: { phone, ...stored },
      update: stored,
    });
    await this.messenger.sendSms(phone, otp.code, channel);
    return phone;
  }

  /**
   * `beforeLogin` (the business sign-up) runs once the code is right, with the account id; it
   * may refuse by throwing, and then the code stays usable. The answer shows the account as
   * `beforeLogin` left it.
   */
  async checkCode(
    actor: PhoneActor,
    rawPhone: string,
    code: string,
    beforeLogin?: (accountId: string) => Promise<void>,
  ): Promise<Record<string, unknown> & IssuedToken> {
    // A phone that cannot be normalised has no code, so it fails like a wrong one.
    const phone = normalizePhone(rawPhone);
    if (!phone || !(await this.codeIsValid(phone, code))) {
      throw new UnauthorizedException('auth.request_code_again');
    }

    const accounts = this.accounts[actor];
    let account =
      (await accounts.find(phone)) ?? (await accounts.create(phone));
    if (account.deleted) {
      throw new ForbiddenException('auth.user_deactivated');
    }
    if (beforeLogin) {
      await beforeLogin(account.id);
      account = (await accounts.find(phone)) ?? account;
    }

    const token = await this.tokens.issue(actor, account.id);
    await this.prisma.verificationCode.deleteMany({ where: { phone } });
    return { ...account.present(), ...token };
  }

  /** 429 while the phone's current code is less than a minute old. */
  private async assertResendAllowed(phone: string): Promise<void> {
    const row = await this.prisma.verificationCode.findUnique({
      where: { phone },
      select: { expiresAt: true },
    });
    if (row && resendWaitSeconds(this.otp.issuedAt(row), new Date()) > 0) {
      throw new HttpException(
        'auth.code_resend_wait',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  // Every failure (no code, wrong, expired, too many attempts) answers the same 401.
  private async codeIsValid(phone: string, code: string): Promise<boolean> {
    const row = await this.prisma.verificationCode.findUnique({
      where: { phone },
    });
    const result = await this.otp.verify(
      row && {
        hash: row.code,
        attempts: row.attempts,
        expiresAt: row.expiresAt,
      },
      code,
      () =>
        this.prisma.verificationCode.update({
          where: { phone },
          data: { attempts: { increment: 1 } },
        }),
    );
    return result === 'ok';
  }

  private business(user: Parameters<typeof presentBusiness>[0]): PhoneAccount {
    return {
      id: user.id,
      deleted: user.deletedAt !== null,
      present: () => presentBusiness(user),
    };
  }

  private ordinary(user: Parameters<typeof presentOrdinary>[0]): PhoneAccount {
    return {
      id: user.id,
      deleted: user.deletedAt !== null,
      present: () => presentOrdinary(user),
    };
  }
}
