import { BadRequestException, Injectable } from '@nestjs/common';
import { OtpMessenger } from '../auth/otp/otp-messenger';
import { OtpService } from '../auth/otp/otp.service';
import {
  BUSINESS_MORPH_TYPE,
  ORDINARY_MORPH_TYPE,
} from '../common/morph-types';
import { normalizePhoneOrFail } from '../common/phone/normalize-phone';
import { ruleFailure } from '../common/validation/rule-failure';
import { toApiRow } from '../common/serialization/to-api-row';
import { PrismaService } from '../prisma/prisma.service';
import { presentBusiness, presentOrdinary } from './user.presenter';

export type PhoneChangeActor = 'business' | 'ordinary';

interface PhoneOwner {
  id: string;
  phone: string | null;
}

const MORPH_TYPES = {
  business: BUSINESS_MORPH_TYPE,
  ordinary: ORDINARY_MORPH_TYPE,
} as const;

/**
 * Changing the phone of an account: a code goes to the NEW number, and the phone
 * changes only once that code is confirmed (one pending code per account).
 */
@Injectable()
export class PhoneChangeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly otp: OtpService,
    private readonly messenger: OtpMessenger,
  ) {}

  async sendCode(
    actor: PhoneChangeActor,
    owner: PhoneOwner,
    dto: {
      current_phone: string;
      new_phone: string;
      channel: 'sms' | 'whatsapp';
    },
  ) {
    if (dto.current_phone !== owner.phone) {
      throw new BadRequestException('auth.incorrect_number');
    }
    // Business accounts log in with the stored `9665...` form (`business/login` normalises the
    // typed phone), so the new phone is stored the same way: `05...` / `5...` become `9665...`.
    const newPhone =
      actor === 'business'
        ? normalizePhoneOrFail(dto.new_phone)
        : dto.new_phone;
    if (await this.phoneTaken(actor, newPhone, owner.id)) {
      throw ruleFailure('new_phone', 'unique');
    }

    const otp = await this.otp.issue();
    const userType = MORPH_TYPES[actor];
    const [, confirmation] = await this.prisma.$transaction([
      this.prisma.phoneConfirmation.deleteMany({
        where: { userId: owner.id, userType },
      }),
      this.prisma.phoneConfirmation.create({
        data: {
          userId: owner.id,
          userType,
          newPhone,
          confirmationCode: otp.hash,
          expiresAt: otp.expiresAt,
        },
      }),
    ]);
    await this.messenger.sendSms(newPhone, otp.code, dto.channel);

    // The old response returned the row with its plain code; the hash stays private.
    return toApiRow(confirmation, [
      'confirmationCode',
      'attempts',
      'expiresAt',
      'createdAt',
      'updatedAt',
    ]);
  }

  async confirm(actor: PhoneChangeActor, owner: PhoneOwner, code: string) {
    const userType = MORPH_TYPES[actor];
    const pending = await this.prisma.phoneConfirmation.findFirst({
      where: { userId: owner.id, userType },
      orderBy: { createdAt: 'desc' },
    });
    const result = await this.otp.verify(
      pending && {
        hash: pending.confirmationCode,
        attempts: pending.attempts,
        expiresAt: pending.expiresAt,
      },
      code,
      () =>
        this.prisma.phoneConfirmation.update({
          where: { id: pending!.id },
          data: { attempts: { increment: 1 } },
        }),
    );
    // Like the old `exists:phone_confirmations,confirmation_code` rule.
    if (result !== 'ok') {
      throw ruleFailure('confirmation_code', 'exists');
    }

    const phone = pending!.newPhone;
    const [user] = await this.prisma.$transaction([
      actor === 'business'
        ? this.prisma.user.update({ where: { id: owner.id }, data: { phone } })
        : this.prisma.userOrdinary.update({
            where: { id: owner.id },
            data: { phone, lastUpdatePhone: new Date() },
          }),
      this.prisma.phoneConfirmation.delete({ where: { id: pending!.id } }),
    ]);
    return 'lastUpdatePhone' in user
      ? presentOrdinary(user)
      : presentBusiness(user);
  }

  private async phoneTaken(
    actor: PhoneChangeActor,
    phone: string,
    ownerId: string,
  ): Promise<boolean> {
    const where = { phone, id: { not: ownerId } };
    const count =
      actor === 'business'
        ? await this.prisma.user.count({ where })
        : await this.prisma.userOrdinary.count({ where });
    return count > 0;
  }
}
