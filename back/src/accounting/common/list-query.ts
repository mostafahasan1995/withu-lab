import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  registerDecorator,
} from 'class-validator';
import { Nullable, Sometimes } from './validators';

const isArrayLike = (value: unknown) =>
  typeof value === 'object' && value !== null;

const IsArrayLike = () => (target: object, property: string) =>
  registerDecorator({
    name: 'isArray',
    target: target.constructor,
    propertyName: property,
    validator: { validate: isArrayLike, defaultMessage: () => 'array' },
  });

/**
 * Old `ListRequest`: the client chooses `per_page`, `filters`, `searchInfo`, `orderBy`,
 * `orderDirection` and `ranges`. `columns` and `with` are accepted and ignored.
 */
export class ListQuery {
  @Sometimes()
  @Type(() => Number)
  @Min(0)
  @IsInt()
  per_page?: number;

  @Sometimes()
  @IsArrayLike()
  columns?: unknown;

  @Sometimes()
  @IsArrayLike()
  filters?: Record<string, unknown>;

  @Sometimes()
  @IsArrayLike()
  with?: unknown;

  @Sometimes()
  @IsArrayLike()
  ranges?: Record<string, { min?: string; max?: string }>;

  @IsOptional()
  @IsArrayLike()
  searchInfo?: { search?: string; search_on_columns?: string[] };

  @Sometimes()
  @IsString()
  orderBy?: string;

  @Nullable()
  @IsIn(['asc', 'desc'])
  orderDirection?: 'asc' | 'desc';
}

type Where = Record<string, unknown>;

const OPERATORS: Record<string, string> = {
  '=': 'equals',
  '>': 'gt',
  '>=': 'gte',
  '<': 'lt',
  '<=': 'lte',
  '<>': 'not',
  '!=': 'not',
  like: 'contains',
};

const toArray = <T>(value: T | T[] | Record<string, T> | undefined): T[] =>
  value === undefined
    ? []
    : Array.isArray(value)
      ? value
      : Object.values(value as Record<string, T>);

/** Only plain values are compared; an object or array would make Prisma fail. */
const isScalar = (value: unknown) =>
  value === null || ['string', 'number', 'boolean'].includes(typeof value);

/** Prisma `where` pieces for the old client-driven filters; `columns` are whitelisted API column names. */
export function listWhere(
  query: ListQuery,
  columns: ReadonlyMap<string, string>,
): Where[] {
  const where: Where[] = [];
  for (const [key, value] of Object.entries(query.filters ?? {})) {
    if (Array.isArray(value)) {
      // `[column, value]` or `[column, operator, value]` tuples.
      const [column, op, rest] =
        value.length === 3 ? value : [value[0], '=', value[1]];
      const field = columns.get(String(column));
      const operator = OPERATORS[String(op)];
      if (field && operator && isScalar(rest)) {
        where.push({
          [field]: { [operator]: rest },
        });
      }
    } else if (columns.has(key) && isScalar(value)) {
      where.push({ [columns.get(key)!]: value });
    }
  }
  for (const [key, range] of Object.entries(query.ranges ?? {})) {
    const field = columns.get(key);
    if (field && range) {
      where.push({
        [field]: {
          ...(range.min !== undefined && { gte: range.min }),
          ...(range.max !== undefined && { lte: range.max }),
        },
      });
    }
  }
  const search = query.searchInfo?.search;
  if (search) {
    const fields = toArray(query.searchInfo?.search_on_columns)
      .map((column) => columns.get(String(column)))
      .filter((field): field is string => !!field);
    if (fields.length) {
      where.push({
        OR: fields.map((field) => ({
          [field]: { contains: search, mode: 'insensitive' },
        })),
      });
    }
  }
  return where;
}

/** `?search=` of a business list: trimmed text, or undefined (none, empty or repeated). */
export const searchText = (value: unknown): string | undefined =>
  typeof value === 'string'
    ? value.trim().slice(0, 100) || undefined
    : undefined;
