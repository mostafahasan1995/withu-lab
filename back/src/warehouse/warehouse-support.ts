import { missing, notOwned } from '../hr/hr-support';

/** Laravel `exists` + `UserOwnsModel` for a soft-deletable row addressed by the route `{id}`. */
export function assertOwned<
  T extends { userId: string | null; deletedAt: Date | null },
>(row: T | null, userId: string, path = 'id'): T {
  if (!row || row.deletedAt) {
    throw missing(path);
  }
  if (row.userId !== userId) {
    throw notOwned(path);
  }
  return row;
}
