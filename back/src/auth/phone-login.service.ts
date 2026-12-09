import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  normalizePhone,
  normalizePhoneOrFail,
} from '../common/phone/normalize-phone';
import { PrismaService } from '../prisma/prisma.service';
import {
  BUSINESS_USER_CREATED,
  BusinessUserCreated,
} from '../users/user-events';
import { presentBusiness, presentOrdinary } from '../users/user.presenter';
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
      find: async (phone) => {
        const user = await this.prisma.userOrdinary.findUnique({
          where: { phone },
        });
        return user && this.ordinary(user);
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

  /** Returns the phone the code was sent to (normalised for business). */
  async requestCode(
    actor: PhoneActor,
    rawPhone: string,
    channel: 'sms' | 'whatsapp',
  ): Promise<string> {
    const phone =
      actor === 'business' ? normalizePhoneOrFail(rawPhone) : rawPhone;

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
    const phone = actor === 'business' ? normalizePhone(rawPhone) : rawPhone;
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
