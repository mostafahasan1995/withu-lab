import { isUuid } from '../../common/validation/is-uuid';
import type { Prisma } from '../../generated/prisma/client';
import type { Filters } from './filters';

/** Query keys of the public search for one host's page (the web host profile). */
export const HOST_UNIT_KEYS = ['owner_id', 'search'];

const NO_UNITS = { id: { in: [] } } satisfies Prisma.UnitWhereInput;

/**
 * `owner_id`: units of that business user (an id that is not a UUID matches nothing).
 * `search`: units whose title contains the text, case ignored (blank text: no filter).
 */
export function hostUnitFilters(f: Filters): Prisma.UnitWhereInput[] {
  const and: Prisma.UnitWhereInput[] = [];
  if (f.owner_id !== undefined) {
    and.push(
      typeof f.owner_id === 'string' && isUuid(f.owner_id)
        ? { property: { is: { userId: f.owner_id } } }
        : NO_UNITS,
    );
  }
  if (f.search !== undefined) {
    if (typeof f.search !== 'string') {
      and.push(NO_UNITS);
    } else if (f.search.trim()) {
      and.push({
        title: { contains: f.search.trim(), mode: 'insensitive' },
      });
    }
  }
  return and;
}
