import { Injectable } from '@nestjs/common';
import { ruleKeyFailure } from '../../catalog/common/failures';
import { flag } from '../../catalog/common/values';
import { toApiRow } from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import type { TermsConditionsUser } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { TermsDto } from './terms.dto';

/** Old model: the flags and the insurance value are integer casts. */
export const presentTerms = (row: TermsConditionsUser) => ({
  ...toApiRow(row, ['createdAt', 'updatedAt']),
  insurance: flag(row.insurance),
  insurance_value: Math.trunc(Number(row.insuranceValue)),
  number_cancellation_days: flag(row.numberCancellationDays),
});

/** Booking terms of a lessor: insurance, conditions and the cancellation policy. */
@Injectable()
export class TermsService {
  constructor(private readonly prisma: PrismaService) {}

  async show(userId: string) {
    if (!isUuid(userId)) {
      return null;
    }
    const row = await this.prisma.termsConditionsUser.findUnique({
      where: { userId },
    });
    return row && presentTerms(row);
  }

  async save(userId: string, dto: TermsDto) {
    const current = await this.prisma.termsConditionsUser.findUnique({
      where: { userId },
    });
    this.requireChangedValues(current, dto);
    const data = {
      insurance: dto.insurance,
      insuranceValue: dto.insurance_value,
      conditions: dto.conditions,
      cancellationPolicy: dto.cancellation_policy,
      numberCancellationDays: dto.number_cancellation_days,
      numberCancellationDaysValue: dto.number_cancellation_days_value,
    };
    const row = await this.prisma.termsConditionsUser.upsert({
      where: { userId },
      create: { ...data, userId },
      update: data,
    });
    return presentTerms(row);
  }

  /** A value is required when its on/off switch differs from the saved terms. */
  private requireChangedValues(
    current: TermsConditionsUser | null,
    dto: TermsDto,
  ): void {
    if (!current) {
      return;
    }
    const issues = [
      current.insurance !== dto.insurance &&
        dto.insurance_value === undefined &&
        'insurance_value',
      current.numberCancellationDays !== dto.number_cancellation_days &&
        dto.number_cancellation_days_value === undefined &&
        'number_cancellation_days_value',
    ].flatMap((path) =>
      path
        ? ruleKeyFailure(path, 'required', `The ${path} field is required.`)
            .issues
        : [],
    );
    if (issues.length) {
      throw new ValidationFailedException(issues);
    }
  }
}
