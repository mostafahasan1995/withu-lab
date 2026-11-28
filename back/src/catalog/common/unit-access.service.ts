import { Injectable } from '@nestjs/common';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { PrismaService } from '../../prisma/prisma.service';
import type { Caller } from './caller';
import { ruleKeyFailure } from './failures';

/** The old `exists:units,id` + `UnitBelongsToUser` rules of the unit requests. */
@Injectable()
export class UnitAccess {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Fails like the request classes: an unknown unit is "The selected id is invalid.",
   * a business user that does not own the unit gets the "unit not your" message.
   * Admins skip the owner check.
   */
  async require(unitId: string, caller: Caller, path = 'id'): Promise<void> {
    const unit = isUuid(unitId)
      ? await this.prisma.unit.findUnique({
          where: { id: unitId },
          select: { deletedAt: true, property: { select: { userId: true } } },
        })
      : null;
    if (!unit) {
      throw ruleFailure(path, 'exists');
    }
    if (
      caller.kind === 'business' &&
      (unit.deletedAt || unit.property?.userId !== caller.userId)
    ) {
      throw ruleKeyFailure(
        path,
        'unit_belongs_to_user',
        'cant execute this operation unit not your',
      );
    }
  }

  /** True when a business caller owns the unit (admins always do). */
  async owns(unitId: string, caller: Caller): Promise<boolean> {
    if (caller.kind === 'admin') {
      return true;
    }
    if (!isUuid(unitId)) {
      return false;
    }
    const unit = await this.prisma.unit.findFirst({
      where: {
        id: unitId,
        deletedAt: null,
        property: { userId: caller.userId },
      },
      select: { id: true },
    });
    return unit !== null;
  }
}
