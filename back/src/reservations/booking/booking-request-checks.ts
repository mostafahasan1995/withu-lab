import { Injectable } from '@nestjs/common';
import { customFailure, ruleKeyFailure } from '../../catalog/common/failures';
import { sum } from '../../common/money';
import { isUuid } from '../../common/validation/is-uuid';
import {
  ValidationFailedException,
  type ValidationIssue,
} from '../../common/validation/validation-failed.exception';
import { PrismaService } from '../../prisma/prisma.service';
import type { AddReservationDto } from './add-reservation.dto';
import type { BookingPlan } from './booking-plan';

export interface BookingCaller {
  actor: 'business' | 'ordinary';
  id: string;
}

/** The units of a booking with the lessor who owns them. */
export interface BookedUnit {
  id: string;
  reservationType: 'auto' | 'request';
  propertyId: string | null;
  lessorId: string | null;
}

const issue = (
  path: string,
  rule: string,
  fallback: string,
  args: Record<string, unknown> = {},
): ValidationIssue[] => ruleKeyFailure(path, rule, fallback, args).issues;

const custom = (path: string, message: string): ValidationIssue[] =>
  customFailure(path, message).issues;

const requiredIfReception = (path: string, label: string) =>
  issue(
    path,
    'required_if',
    `The ${label} field is required when reservation source is reception.`,
    {
      other: 'reservation source',
      value: 'reception',
    },
  );

export const PRICE_INVALID = 'The price is no longer valid. Please try again.';
export const UNITS_TAKEN =
  'The selected unit(s) are no longer available for reservation.';

/** A unit of the booking is booked or blocked in its period (`validation.units_not_available`). */
export const unitsTaken = (path = 'unit_ids') =>
  ruleKeyFailure(path, 'units_not_available', UNITS_TAKEN);

/** The rules of the old `AddReservation` request that need the quote or the database. */
@Injectable()
export class BookingRequestChecks {
  constructor(private readonly prisma: PrismaService) {}

  /** Fails with every broken rule, in the order of the old request. */
  async check(
    caller: BookingCaller,
    dto: AddReservationDto,
    plan: BookingPlan,
    units: BookedUnit[],
  ): Promise<void> {
    const lines = dto.payment_method ?? [];
    if (sum(lines.map((line) => line.amount ?? 0)).gt(plan.finalPrice)) {
      throw customFailure(
        'totalPaymentsError',
        'The total payments must be less than or equal to the final price.',
      );
    }
    const reception = plan.source === 'reception';
    const issues = [
      ...(await this.tenantIssues(caller, dto, plan, reception)),
      ...this.receivedAmountIssues(dto, plan, units[0]),
      ...(reception && !dto.payment_method
        ? requiredIfReception('payment_method', 'payment method')
        : []),
      ...(await this.paymentLineIssues(caller, lines)),
      ...this.unitIssues(caller, plan, units),
    ];
    if (issues.length) {
      throw new ValidationFailedException(issues);
    }
  }

  private async tenantIssues(
    caller: BookingCaller,
    dto: AddReservationDto,
    plan: BookingPlan,
    reception: boolean,
  ): Promise<ValidationIssue[]> {
    const id = dto.user_ordinary_id;
    if (reception && !id) {
      return requiredIfReception('user_ordinary_id', 'user ordinary id');
    }
    if (!id) {
      return [];
    }
    const found = isUuid(id)
      ? await this.prisma.userOrdinary.count({ where: { id } })
      : 0;
    if (found === 0) {
      return issue(
        'user_ordinary_id',
        'exists',
        'The selected user ordinary id is invalid.',
      );
    }
    // A reception booking is for a customer in the lessor's own list.
    const own =
      reception && caller.actor === 'business'
        ? await this.prisma.businessTenant.count({
            where: { userId: caller.id, userOrdinaryId: id, deletedAt: null },
          })
        : 1;
    return own
      ? []
      : issue(
          'user_ordinary_id',
          'customer_not_belongs_to_business',
          'you cannot make this action about customer not in your customers',
        );
  }

  private receivedAmountIssues(
    dto: AddReservationDto,
    plan: BookingPlan,
    first: BookedUnit | undefined,
  ): ValidationIssue[] {
    if (plan.source !== 'with_u') {
      return [];
    }
    const value = dto.received_amount_tenant;
    const path = 'received_amount_tenant';
    if (value === undefined) {
      return issue(
        path,
        'required_if',
        'The received amount tenant field is required when reservation source is with_u.',
        {
          other: 'reservation source',
          value: 'with_u',
        },
      );
    }
    if (![0, 1, 2].includes(value)) {
      return custom(
        path,
        'The value must be one of the following: 0 for reservation request, 1 for deposit payment, or 2 for full payment.',
      );
    }
    if (first?.reservationType === 'auto') {
      if (value === 0) {
        return custom(
          path,
          'For auto reservation type, the value must be 1 for deposit payment or 2 for full payment.',
        );
      }
      if (value === 1 && plan.deposit.isZero()) {
        return custom(
          path,
          'A deposit payment is not allowed; the total amount must be paid.',
        );
      }
    } else if (first?.reservationType === 'request' && value !== 0) {
      return custom(
        path,
        'For request-based reservations, the value must be 0.',
      );
    }
    return [];
  }

  private async paymentLineIssues(
    caller: BookingCaller,
    lines: NonNullable<AddReservationDto['payment_method']>,
  ): Promise<ValidationIssue[]> {
    const issues: ValidationIssue[] = [];
    for (const [index, line] of lines.entries()) {
      const method = isUuid(line.id)
        ? await this.prisma.paymentMethod.count({ where: { id: line.id } })
        : 0;
      if (method === 0) {
        issues.push(
          ...issue(
            `payment_method.${index}.id`,
            'exists',
            'The selected payment method is invalid.',
          ),
        );
      }
      if (line.bank_id) {
        const bank = isUuid(line.bank_id)
          ? await this.prisma.bankAccount.findUnique({
              where: { id: line.bank_id },
            })
          : null;
        const path = `payment_method.${index}.bank_id`;
        if (!bank) {
          issues.push(
            ...issue(path, 'exists', 'The selected bank is invalid.'),
          );
        } else if (bank.userId !== caller.id) {
          issues.push(
            ...issue(
              path,
              'not_owned',
              'The attribute does not belong to the authenticated user',
            ),
          );
        }
      }
    }
    return issues;
  }

  /** A lessor books only units of their own properties. */
  private unitIssues(
    caller: BookingCaller,
    plan: BookingPlan,
    units: BookedUnit[],
  ): ValidationIssue[] {
    const known = new Set(units.map((unit) => unit.id));
    const missing = plan.unitIds.findIndex((id) => !known.has(id));
    if (missing >= 0) {
      return issue(
        `unit_ids.${missing}`,
        'exists',
        'The selected unit ids is invalid.',
      );
    }
    const foreign =
      caller.actor === 'business' &&
      units.some((unit) => unit.lessorId !== caller.id);
    return foreign
      ? issue(
          'unit_ids',
          'not_owned',
          'The attribute does not belong to the authenticated user',
        )
      : [];
  }
}
