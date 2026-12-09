import { Prisma } from '../generated/prisma/client';
import {
  toLaravelTimestamp,
  toSnakeCase,
} from '../common/serialization/to-api-row';
import { isUuid } from '../common/validation/is-uuid';
import { ValidationFailedException } from '../common/validation/validation-failed.exception';

export interface RowFormat {
  hidden?: readonly string[];
  /** `@db.Date` columns, shown as `Y-m-d`. */
  dates?: readonly string[];
  /** `@db.Time` columns, shown as `H:i:s`. */
  times?: readonly string[];
}

/**
 * Prisma row to the JSON Laravel produced: snake_case keys, `Y-m-d` / `H:i:s` for
 * date and time columns, Laravel timestamps, money as fixed 2-decimal text.
 */
export function apiRow(
  row: object,
  { hidden = [], dates = [], times = [] }: RowFormat = {},
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (hidden.includes(key)) {
      continue;
    }
    result[toSnakeCase(key)] = apiValue(value, {
      date: dates.includes(key),
      time: times.includes(key),
    });
  }
  return result;
}

function apiValue(value: unknown, kind: { date: boolean; time: boolean }) {
  if (value instanceof Date) {
    if (kind.date) return value.toISOString().slice(0, 10);
    if (kind.time) return value.toISOString().slice(11, 19);
    return toLaravelTimestamp(value);
  }
  if (value instanceof Prisma.Decimal) {
    return value.toFixed(2);
  }
  return value;
}

/** `Y-m-d` (or a longer ISO date) as the Date a `@db.Date` column stores. */
export const toDateOnly = (value: string): Date =>
  new Date(`${value.slice(0, 10)}T00:00:00.000Z`);

/** `H:i` as the Date a `@db.Time` column stores. */
export const toTimeOnly = (value: string): Date =>
  new Date(`1970-01-01T${value}:00.000Z`);

export const idOrNull = (id: string): string | null => (isUuid(id) ? id : null);

const failure = (path: string, rule: string, fallback: string) =>
  new ValidationFailedException([{ path, rule, args: {}, fallback }]);

/**
 * Laravel `UserOwnsModel` rule message. Its own key: `not_owned` is the other rule's
 * text ("The attribute does not belong..."), which would replace this one.
 */
export const notOwned = (path: string) =>
  failure(
    path,
    'record_not_owned',
    'The selected record does not belong to the authenticated user.',
  );

/** Laravel `VerifyOwnershipRule` rule message. */
export const notOwnedId = () =>
  failure(
    'id',
    'not_owned_id',
    'The attribute does not belong to the authenticated user',
  );

export const missing = (path: string) =>
  failure(path, 'exists', `The selected ${path} is invalid.`);

type Clause = Record<string, unknown> | null;

/** `where` part for a search text: any clause matches (no search text, no filter). */
export const searchOr = (
  search: string | undefined,
  clauses: Clause[],
): { OR?: never[] } =>
  search === undefined
    ? {}
    : { OR: clauses.filter((clause) => clause) as never[] };

/** Case-insensitive `like %search%` on a text column, like the old `CoreRepository::index`. */
export const likeText = (column: string, search?: string): Clause => ({
  [column]: { contains: search, mode: 'insensitive' },
});

/**
 * Case-insensitive `like` on the row's employee: name (login, first or last), job title or
 * mobile number. For the business HR lists, where the owner searches by employee.
 */
export const likeEmployee = (search?: string): Clause => ({
  employee: {
    is: {
      OR: [
        'employeeName',
        'firstName',
        'lastName',
        'jobTitle',
        'mobileNumber',
      ].map((column) => likeText(column, search)),
    },
  },
});

/** `like` on an enum column: the values that contain the text. */
export const likeEnum = (
  column: string,
  values: readonly string[],
  search = '',
): Clause => ({
  [column]: { in: values.filter((v) => v.includes(search.toLowerCase())) },
});

/** A date column matches only a full `Y-m-d` search text. */
export const likeDate = (column: string, search = ''): Clause =>
  /^\d{4}-\d{2}-\d{2}$/.test(search) ? { [column]: toDateOnly(search) } : null;
