import { Injectable } from '@nestjs/common';
import { ruleKeyFailure } from '../../catalog/common/failures';
import { flag } from '../../catalog/common/values';
import { toApiRow } from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import type { TermsConditionsUser } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { TermsDto } from './terms.dto';
import {
  cleanTermsText,
  hasVisibleText,
  TERMS_TEXT_MAX,
  visibleText,
} from './terms-html';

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
    const conditions = cleanTermsText(dto.conditions);
    const cancellationPolicy = cleanTermsText(dto.cancellation_policy);
    this.requireValues(current, dto, { conditions, cancellationPolicy });
    const data = {
      insurance: dto.insurance,
      insuranceValue: dto.insurance_value,
      conditions,
      cancellationPolicy,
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

  /**
   * A value is required when its on/off switch differs from the saved terms, and each text
   * must still show something once sanitized (an empty editor sends `<p></p>`) and show at
   * most TERMS_TEXT_MAX characters (markup does not count, see `visibleText`).
   */
  private requireValues(
    current: TermsConditionsUser | null,
    dto: TermsDto,
    texts: { conditions: string; cancellationPolicy: string },
  ): void {
    const issues = [
      !hasVisibleText(texts.conditions) && 'conditions',
      !hasVisibleText(texts.cancellationPolicy) && 'cancellation_policy',
      current &&
        current.insurance !== dto.insurance &&
        dto.insurance_value === undefined &&
        'insurance_value',
      current &&
        current.numberCancellationDays !== dto.number_cancellation_days &&
        dto.number_cancellation_days_value === undefined &&
        'number_cancellation_days_value',
    ].flatMap((path) =>
      path
        ? ruleKeyFailure(path, 'required', `The ${path} field is required.`)
            .issues
        : [],
    );
    for (const [path, text] of [
      ['conditions', texts.conditions],
      ['cancellation_policy', texts.cancellationPolicy],
    ] as const) {
      if (visibleText(text).length > TERMS_TEXT_MAX) {
        issues.push(
          ...ruleKeyFailure(
            path,
            'terms_text_max',
            `The ${path.replace('_', ' ')} may not be longer than ${TERMS_TEXT_MAX} characters (formatting does not count).`,
            { max: TERMS_TEXT_MAX },
          ).issues,
        );
      }
    }
    if (issues.length) {
      throw new ValidationFailedException(issues);
    }
  }
}
