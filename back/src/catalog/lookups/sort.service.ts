import { Injectable } from '@nestjs/common';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { PrismaService } from '../../prisma/prisma.service';
import { ruleKeyFailure } from '../common/failures';

/** `sort_number` text from a form: an integer or nothing. */
export function toOptionalInt(value: unknown): number | undefined {
  const parsed = Number(value);
  return value !== undefined && value !== null && Number.isInteger(parsed)
    ? parsed
    : undefined;
}

/** Old `SortRequest` + `updateSort` of categories and types. */
@Injectable()
export class SortService {
  constructor(private readonly prisma: PrismaService) {}

  async apply(
    table: 'unit_categories' | 'unit_types',
    ids: string[],
    sortNumbers: number[],
  ): Promise<void> {
    const { prisma } = this;
    const count = (list: string[]) =>
      table === 'unit_categories'
        ? prisma.unitCategory.count({ where: { id: { in: list } } })
        : prisma.unitType.count({ where: { id: { in: list } } });
    const update = (id: string, sortNumber: number) =>
      table === 'unit_categories'
        ? prisma.unitCategory.update({ where: { id }, data: { sortNumber } })
        : prisma.unitType.update({ where: { id }, data: { sortNumber } });

    const allValid = ids.every((id) => typeof id === 'string' && isUuid(id));
    if (!allValid || (await count(ids)) !== new Set(ids).size) {
      throw ruleFailure('ids', 'exists');
    }
    if (sortNumbers.length !== ids.length) {
      throw ruleKeyFailure(
        'sort_number',
        'size_array',
        `The sort number must contain ${ids.length} items.`,
        { size: ids.length },
      );
    }
    await prisma.$transaction(ids.map((id, i) => update(id, sortNumbers[i])));
  }
}
