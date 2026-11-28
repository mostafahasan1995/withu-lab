import type { Prisma } from '../../generated/prisma/client';
import { problem } from '../http/problems';
import { ExchangeRateQueryDto } from './exchange-rate-query.dto';

type ColumnType = 'string' | 'decimal' | 'boolean' | 'date';

/** API column name to Prisma field and type. Only these can be filtered, searched, sorted or selected. */
const COLUMNS: Record<string, { field: string; type: ColumnType }> = {
  id: { field: 'id', type: 'string' },
  base_currency: { field: 'baseCurrency', type: 'string' },
  target_currency: { field: 'targetCurrency', type: 'string' },
  country_target: { field: 'countryTarget', type: 'string' },
  country_base: { field: 'countryBase', type: 'string' },
  rate: { field: 'rate', type: 'decimal' },
  rate_updated_at: { field: 'rateUpdatedAt', type: 'date' },
  auto_update: { field: 'autoUpdate', type: 'boolean' },
  created_at: { field: 'createdAt', type: 'date' },
  updated_at: { field: 'updatedAt', type: 'date' },
};

const OPERATORS: Record<string, string> = {
  '=': 'equals',
  '!=': 'not',
  '<>': 'not',
  '<': 'lt',
  '>': 'gt',
  '<=': 'lte',
  '>=': 'gte',
  like: 'contains',
};

function column(name: unknown) {
  const spec = typeof name === 'string' ? COLUMNS[name] : undefined;
  if (!spec) {
    throw problem(); // the old query failed on an unknown column
  }
  return spec;
}

function typed(type: ColumnType, value: unknown): unknown {
  if (type === 'boolean') {
    return value === true || value === 1 || value === '1' || value === 'true';
  }
  return type === 'date' ? new Date(String(value)) : value;
}

/** One entry of `filters[]`: `[column, operator, value]`, or `[column, value]` meaning `=`. */
function toCondition(filter: unknown): Prisma.ExchangeRateWhereInput {
  if (!Array.isArray(filter) || filter.length < 2 || filter.length > 3) {
    throw problem();
  }
  const [name, ...rest] = filter as unknown[];
  const spec = column(name);
  const [operator, raw] =
    rest.length === 2
      ? [String(rest[0]).toLowerCase(), rest[1]]
      : ['=', rest[0]];
  const op = OPERATORS[operator];
  if (!op) {
    throw problem();
  }
  if (op === 'contains') {
    return {
      [spec.field]: {
        contains: String(raw).replaceAll('%', ''),
        mode: 'insensitive',
      },
    };
  }
  return { [spec.field]: { [op]: typed(spec.type, raw) } };
}

export function buildWhere(
  query: ExchangeRateQueryDto,
): Prisma.ExchangeRateWhereInput {
  const and = (query.filters ?? []).map(toCondition);
  const search = query.searchInfo?.search;
  const searchColumns = query.searchInfo?.search_on_columns ?? [];
  if (search !== undefined && searchColumns.length > 0) {
    and.push({
      OR: searchColumns.map((name) => ({
        [column(name).field]: { contains: search, mode: 'insensitive' },
      })),
    });
  }
  return and.length ? { AND: and } : {};
}

export function buildOrderBy(
  query: ExchangeRateQueryDto,
): Prisma.ExchangeRateOrderByWithRelationInput {
  return {
    [column(query.orderBy ?? 'id').field]: query.orderDirection ?? 'desc',
  };
}

/** `columns[]` as API names; `*` or nothing means all of them. */
export function selectedColumns(query: ExchangeRateQueryDto): string[] | null {
  const names = query.columns;
  if (!names || names.length === 0 || names.includes('*')) {
    return null;
  }
  names.forEach(column);
  return names;
}
