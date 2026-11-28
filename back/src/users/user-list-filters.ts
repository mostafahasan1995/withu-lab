import { filterText } from '../catalog/common/http';
import { fromAppDateTime } from '../common/serialization/app-time';

const STATUSES = ['active', 'inactive'];
const NO_MATCH = { id: { in: [] } };

/** What the admin user lists accept in the query string. */
export interface UserListFilters {
  search?: string;
  type?: string;
  status?: string;
  /** Created on or after this date. */
  from_date?: string;
  /** Created on or before this date. */
  to_date?: string;
}

export const userListFilters = (
  query: Record<string, unknown>,
): UserListFilters => ({
  search: filterText(query.search),
  type: filterText(query.type),
  status: filterText(query.status),
  from_date: filterText(query.from_date),
  to_date: filterText(query.to_date),
});

interface UserColumns {
  /** Allowed account types for this kind of user. */
  types: readonly string[];
  typeField: string;
  statusField: string;
}

/** Prisma `where` pieces for type, status and creation date; a value that cannot match gives no rows. */
export function userFilterWhere<W>(
  filters: UserListFilters,
  { types, typeField, statusField }: UserColumns,
): W {
  const from = filters.from_date && fromAppDateTime(filters.from_date);
  const to = filters.to_date && fromAppDateTime(filters.to_date);
  const invalid =
    (filters.type && !types.includes(filters.type)) ||
    (filters.status && !STATUSES.includes(filters.status)) ||
    (filters.from_date && !from) ||
    (filters.to_date && !to);
  if (invalid) {
    return NO_MATCH as W;
  }
  return {
    ...(filters.type && { [typeField]: filters.type }),
    ...(filters.status && { [statusField]: filters.status }),
    ...((from || to) && {
      createdAt: { ...(from && { gte: from }), ...(to && { lte: to }) },
    }),
  } as W;
}
