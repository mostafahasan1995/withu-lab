import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface GeoCondition {
  column: 'lat' | 'lng';
  op: '<=' | '>=';
  value: number;
}

/** MySQL compared the text columns with numbers numerically; a non-numeric value counted as 0. */
export const toCoordinate = (value: unknown): number => {
  const parsed = Number.parseFloat(String(value));
  return Number.isNaN(parsed) ? 0 : parsed;
};

const COLUMN = {
  lat: Prisma.sql`lat`,
  lng: Prisma.sql`lng`,
} as const;

const OPERATOR = { '<=': Prisma.sql`<=`, '>=': Prisma.sql`>=` } as const;

/**
 * Ids of the properties whose location satisfies every condition.
 * `lat` and `lng` are text columns, so they are cast to numbers here (raw SQL, values are parameters).
 */
export async function propertyIdsInArea(
  prisma: PrismaService,
  conditions: GeoCondition[],
): Promise<string[]> {
  const checks = conditions.map(
    ({ column, op, value }) =>
      Prisma.sql`(CASE WHEN ${COLUMN[column]} ~ '^-?[0-9]+(\\.[0-9]+)?$' THEN ${COLUMN[column]}::numeric END) ${OPERATOR[op]} ${value}`,
  );
  const rows = await prisma.$queryRaw<{ property_id: string }[]>`
    SELECT property_id FROM property_locations WHERE ${Prisma.join(checks, ' AND ')}`;
  return rows.map((row) => row.property_id);
}
