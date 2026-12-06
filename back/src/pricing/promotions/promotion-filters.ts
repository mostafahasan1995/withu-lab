import { dateColumn } from '../../catalog/common/app-days';
import { filterText } from '../../catalog/common/http';
import { PrismaService } from '../../prisma/prisma.service';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Text of a query filter; PHP `array_filter` drops "" and "0". */
export const textFilter = (query: Record<string, unknown>, key: string) =>
  filterText(query[key]);

export const intFilter = (
  query: Record<string, unknown>,
  key: string,
): number | undefined => {
  const text = textFilter(query, key);
  return text !== undefined && /^-?\d+$/.test(text) ? Number(text) : undefined;
};

/** `sort=oldest` lists the oldest first; anything else keeps the newest first. */
export const createdOrder = (query: Record<string, unknown>): 'asc' | 'desc' =>
  textFilter(query, 'sort') === 'oldest' ? 'asc' : 'desc';

/** `from` and `to` filters as date column bounds (invalid dates are ignored). */
export const dateFilter = (
  query: Record<string, unknown>,
  key: string,
): Date | undefined => {
  const text = textFilter(query, key);
  return text && DATE.test(text) ? dateColumn(text) : undefined;
};

/** Ids of the rows whose given columns contain `search` (SQL LIKE, like the old `orWhere ... like`). */
export async function searchIds(
  prisma: PrismaService,
  table: 'coupons' | 'offers',
  scope: { column: string; value: string } | null,
  columns: string[],
  search: string,
): Promise<string[]> {
  // Table and column names are literals of the calling service, never user input.
  const matches = columns.map((c) => `${c}::text ILIKE $1`).join(' OR ');
  const where = scope ? `${scope.column} = $2::uuid AND (${matches})` : matches;
  const params = scope ? [`%${search}%`, scope.value] : [`%${search}%`];
  const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
    `SELECT id FROM ${table} WHERE ${where}`,
    ...params,
  );
  return rows.map((row) => row.id);
}
