import { isUuid } from '../../common/validation/is-uuid';
import {
  ValidationFailedException,
  type ValidationIssue,
} from '../../common/validation/validation-failed.exception';
import type { PrismaService } from '../../prisma/prisma.service';
import { isOne } from '../common/values';

/**
 * Owner-approved rules of the property and unit forms (QA 2026-12-13), shared by the wizard,
 * `updatePropertyUnit`, `unit/update/{id}` and `property/update/{id}`:
 * - names, the city and the street need at least one Arabic or Latin letter (".." is refused);
 * - the unit number is unique within its property;
 * - a complete unit has its check-in and check-out times.
 * Each rule only looks at what is sent, so the app's step-by-step wizard keeps working.
 */

/** One Arabic or Latin letter. */
const LETTER = /(?=\p{L})[\p{Script=Arabic}\p{Script=Latin}]/u;

export const hasLetter = (text: string): boolean => LETTER.test(text);

const textOf = (value: unknown): string =>
  typeof value === 'string'
    ? value.trim()
    : typeof value === 'number'
      ? String(value)
      : '';

/** 422/400 `needs_letter` for each filled field without a letter. */
export function assertLetters(fields: [path: string, value: unknown][]): void {
  const issues: ValidationIssue[] = fields.flatMap(([path, value]) => {
    const text = textOf(value);
    return text !== '' && !hasLetter(text)
      ? [
          {
            path,
            rule: 'needs_letter',
            args: {},
            fallback: `The ${path} must contain at least one letter.`,
          },
        ]
      : [];
  });
  if (issues.length > 0) {
    throw new ValidationFailedException(issues);
  }
}

/** The city and street of a sent `location`, for `assertLetters`. */
export function locationTexts(location: unknown): [string, unknown][] {
  if (typeof location !== 'object' || location === null) {
    return [];
  }
  const { city, street } = location as Record<string, unknown>;
  return [
    ['location.city', city],
    ['location.street', street],
  ];
}

/** The unit number as it is saved: trimmed text, or null when none is sent. */
export function unitNumberOf(value: unknown): string | null {
  const text = textOf(value);
  return text === '' ? null : text;
}

/** `num_unit` already used by another unit of the property (case ignored): `unit_number_taken`. */
export async function assertUnitNumberFree(
  prisma: PrismaService,
  propertyId: string,
  value: unknown,
  exceptUnitId?: string,
): Promise<void> {
  const number = unitNumberOf(value);
  if (!number || !isUuid(propertyId)) {
    return;
  }
  const taken = await prisma.unit.count({
    where: {
      propertyId,
      deletedAt: null,
      numUnit: { equals: number, mode: 'insensitive' },
      ...(exceptUnitId && { id: { not: exceptUnitId } }),
    },
  });
  if (taken > 0) {
    throw new ValidationFailedException([
      {
        path: 'num_unit',
        rule: 'unit_number_taken',
        args: {},
        fallback:
          'The unit number is already used by another unit of this property.',
      },
    ]);
  }
}

const TIME = /^\d{2}:\d{2}$/;
const TIMES = [
  ['access_time', 'accessTime'],
  ['leaving_time', 'leavingTime'],
] as const;

/**
 * A unit marked complete (`is_complete_unit: 1`) needs `access_time` and `leaving_time`: sent
 * now (`H:i`) or already saved on the unit.
 */
export function assertCompleteTimes(
  source: object,
  saved?: { accessTime: Date | null; leavingTime: Date | null } | null,
): void {
  const body = source as Record<string, unknown>;
  if (!isOne(body.is_complete_unit)) {
    return;
  }
  const issues: ValidationIssue[] = TIMES.flatMap(([path, column]) => {
    const sent = body[path];
    return (typeof sent === 'string' && TIME.test(sent)) || saved?.[column]
      ? []
      : [
          {
            path,
            rule: 'required',
            args: {},
            fallback: `The ${path.replace('_', ' ')} field is required.`,
          },
        ];
  });
  if (issues.length > 0) {
    throw new ValidationFailedException(issues);
  }
}

/**
 * The rules of a sent change of an existing unit (`unit_id` of `updatePropertyUnit`, or
 * `unit/update/{id}`): title letters, a free unit number, the times of a complete unit.
 * Run after the ownership check and before anything is written.
 */
export async function assertUnitChange(
  prisma: PrismaService,
  unitId: string,
  source: object,
): Promise<void> {
  const body = source as Record<string, unknown>;
  assertLetters([['title', body.title]]);
  const unit = isUuid(unitId)
    ? await prisma.unit.findFirst({
        where: { id: unitId, deletedAt: null },
        select: {
          id: true,
          propertyId: true,
          accessTime: true,
          leavingTime: true,
        },
      })
    : null;
  if (!unit) {
    return;
  }
  assertCompleteTimes(body, unit);
  if (unit.propertyId) {
    await assertUnitNumberFree(prisma, unit.propertyId, body.num_unit, unit.id);
  }
}
