import { toApiRow } from '../common/serialization/to-api-row';
import { PrismaService } from '../prisma/prisma.service';

/** Old PHP class names kept in the `commentable_type` and `imageable_type` columns. */
export const UNIT_MORPH_TYPE = 'App\\Models\\PropertySection\\Unit\\Unit';

export const TIMESTAMPS = ['createdAt', 'updatedAt'];

/** Same check as the old `array_filter(request()->only([...]))`: empty and "0" count as absent. */
export const filled = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' && value !== '0'
    ? value
    : undefined;

/** Loose PHP truth of a query value (`$conditions['asc'] == true`). */
export const isTruthy = (value: unknown): boolean =>
  filled(value) !== undefined;

/** Ids of the live units in the live properties of a business owner. */
export async function ownedUnitIds(
  prisma: PrismaService,
  ownerId: string,
): Promise<string[]> {
  const units = await prisma.unit.findMany({
    where: { deletedAt: null, property: { userId: ownerId, deletedAt: null } },
    select: { id: true },
  });
  return units.map((unit) => unit.id);
}

/** The `user_ordinary` relation of reviews and complaints. */
export const tenantSelect = {
  id: true,
  username: true,
  companyName: true,
  city: true,
  country: true,
  image: true,
} as const;

/** `Y-m-d` of today in the app time zone (UTC+3), as a date at midnight UTC. */
export function today(now = new Date()): Date {
  const local = new Date(now.getTime() + 3 * 3_600_000);
  return new Date(local.toISOString().slice(0, 10));
}

/** Plain relation row (`unit`, `user_ordinary`) in snake_case. */
export const relation = (row: object | null, hidden: string[] = []) =>
  row ? toApiRow(row, hidden) : null;
