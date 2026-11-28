import { BadRequestException, Injectable } from '@nestjs/common';
import { ruleKeyFailure } from '../../catalog/common/failures';
import { BUSINESS_MORPH_TYPE } from '../../common/morph-types';
import { normalizePhone } from '../../common/phone/normalize-phone';
import { toApiRow } from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { PayoutMethodDto } from './payout-method.dto';

const STAMPS: string[] = [];

/** How a lessor wants to receive money (`wayToReceive`): one method per lessor. */
@Injectable()
export class PayoutMethodsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: PayoutMethodDto) {
    const data = await this.validated(dto);
    const exists = await this.prisma.wayReceiveAmount.count({
      where: { userId },
    });
    if (exists > 0) {
      throw new BadRequestException('reservations.cant_add_payment_way');
    }
    const row = await this.prisma.wayReceiveAmount.create({
      data: { ...data, userId, userType: BUSINESS_MORPH_TYPE },
    });
    return toApiRow(row);
  }

  /** The old update ignored the id: it removed every method of the lessor and added the new one. */
  async replace(userId: string, dto: PayoutMethodDto) {
    const data = await this.validated(dto);
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.wayReceiveAmount.deleteMany({ where: { userId } });
      return tx.wayReceiveAmount.create({
        data: { ...data, userId, userType: BUSINESS_MORPH_TYPE },
      });
    });
    return toApiRow(row);
  }

  /** Only the lessor's own method can be removed (the old code removed any id). */
  async remove(userId: string, id: string) {
    const row = isUuid(id)
      ? await this.prisma.wayReceiveAmount.findFirst({ where: { id, userId } })
      : null;
    if (!row) {
      return null;
    }
    await this.prisma.wayReceiveAmount.delete({ where: { id } });
    return toApiRow(row);
  }

  async show(userId: string) {
    const row = await this.prisma.wayReceiveAmount.findFirst({
      where: { userId },
      include: { bank: true, paymentMethod: true },
    });
    if (!row) {
      return null;
    }
    const { bank, paymentMethod, ...own } = row;
    return {
      ...toApiRow(own),
      bank: bank && toApiRow(bank),
      payment_method: paymentMethod && toApiRow(paymentMethod, STAMPS),
    };
  }

  /** Checks the rules that need the database and returns the columns to save. */
  private async validated(
    dto: PayoutMethodDto,
  ): Promise<
    Omit<Prisma.WayReceiveAmountUncheckedCreateInput, 'userId' | 'userType'>
  > {
    const method = isUuid(dto.payment_method_id)
      ? await this.prisma.paymentMethod.findUnique({
          where: { id: dto.payment_method_id },
        })
      : null;
    if (!method) {
      throw ruleFailure('payment_method_id', 'exists');
    }
    const phone = dto.phone ? normalizePhone(dto.phone) : null;
    const name = method.name?.toLowerCase();
    const issues = [
      name === 'stc' && !phone && this.required('phone'),
      name === 'bank' && !dto.bank_id && this.required('bank_id'),
    ].flatMap((issue) => (issue ? issue.issues : []));
    if (dto.bank_id && !(await this.bankExists(dto.bank_id))) {
      issues.push(...ruleFailure('bank_id', 'exists').issues);
    }
    if (issues.length) {
      throw new ValidationFailedException(issues);
    }
    return {
      paymentMethodId: method.id,
      bankId: dto.bank_id ?? null,
      accountHolderName: dto.account_holder_name ?? null,
      numAccount: dto.num_account ?? null,
      phone,
    };
  }

  private bankExists(id: string): Promise<boolean> {
    return isUuid(id)
      ? this.prisma.bank.count({ where: { id } }).then((count) => count > 0)
      : Promise.resolve(false);
  }

  private required(path: string) {
    return ruleKeyFailure(path, 'required', `The ${path} field is required.`);
  }
}
