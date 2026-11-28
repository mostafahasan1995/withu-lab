import { isUuid } from '../../common/validation/is-uuid';
import type { Prisma } from '../../generated/prisma/client';
import type { Filters } from './filters';

/** Query keys every unit list understands in addition to its own. */
export const EXTRA_UNIT_KEYS = ['category_id', 'unit_type_id', 'city'];

const NO_UNITS = { id: { in: [] } } satisfies Prisma.UnitWhereInput;

/** Unit ids that are not UUIDs match nothing, like the other search filters. */
const byId = (
  value: unknown,
  column: 'unitCategoryId' | 'unitTypeId',
): Prisma.UnitWhereInput =>
  typeof value === 'string' && isUuid(value) ? { [column]: value } : NO_UNITS;

/** Filters by category, unit type and the city written on the property location. */
export function unitExtraFilters(f: Filters): Prisma.UnitWhereInput[] {
  const and: Prisma.UnitWhereInput[] = [];
  if (f.category_id !== undefined) {
    and.push(byId(f.category_id, 'unitCategoryId'));
  }
  if (f.unit_type_id !== undefined) {
    and.push(byId(f.unit_type_id, 'unitTypeId'));
  }
  if (f.city !== undefined) {
    and.push(
      typeof f.city === 'string'
        ? {
            property: {
              is: {
                location: {
                  is: { city: { equals: f.city, mode: 'insensitive' } },
                },
              },
            },
          }
        : NO_UNITS,
    );
  }
  return and;
}
