/** Laravel's `LengthAwarePaginator::toArray()`, the body of every old list endpoint. */
export interface PageLink {
  url: string | null;
  label: string;
  active: boolean;
}

export interface Paginated<T> {
  current_page: number;
  data: T[];
  first_page_url: string;
  from: number | null;
  last_page: number;
  last_page_url: string;
  links: PageLink[];
  next_page_url: string | null;
  path: string;
  per_page: number;
  prev_page_url: string | null;
  to: number | null;
  total: number;
}

export interface PageRequest {
  page: number;
  /** 0 or less means "no pagination" on routes that allow it. */
  perPage: number;
  /** Request URL without the query string. */
  path: string;
  lang: string;
}

export type FindPage<T> = (skip: number, take?: number) => Promise<T[]>;

/** No list answers more than this many rows at once. */
export const MAX_PER_PAGE = 100;
/** Keeps `skip` far below the database integer limit. */
export const MAX_PAGE = 1_000_000;

const LABELS: Record<string, { previous: string; next: string }> = {
  en: { previous: '&laquo; Previous', next: 'Next &raquo;' },
  ar: { previous: '&laquo; السابق', next: 'التالي &raquo;' },
};
// Laravel's default window: pages shown on each side of the current one.
const ON_EACH_SIDE = 3;

/** Builds the Laravel paginator body from a Prisma `findMany` and `count`. */
export async function paginate<T>(
  findMany: FindPage<T>,
  count: () => Promise<number>,
  request: PageRequest,
): Promise<Paginated<T>> {
  const { path } = request;
  const perPage = Math.min(MAX_PER_PAGE, Math.max(1, request.perPage));
  const page = Math.min(MAX_PAGE, Math.max(1, request.page));
  const [total, data] = await Promise.all([
    count(),
    findMany((page - 1) * perPage, perPage),
  ]);
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  const url = (n: number) => `${path}?page=${n}`;
  const labels = LABELS[request.lang] ?? LABELS.en;

  return {
    current_page: page,
    data,
    first_page_url: url(1),
    from: data.length ? (page - 1) * perPage + 1 : null,
    last_page: lastPage,
    last_page_url: url(lastPage),
    links: [
      {
        url: page > 1 ? url(page - 1) : null,
        label: labels.previous,
        active: false,
      },
      ...pageNumbers(page, lastPage).map((n): PageLink =>
        n === null
          ? { url: null, label: '...', active: false }
          : { url: url(n), label: String(n), active: n === page },
      ),
      {
        url: page < lastPage ? url(page + 1) : null,
        label: labels.next,
        active: false,
      },
    ],
    next_page_url: page < lastPage ? url(page + 1) : null,
    path,
    per_page: perPage,
    prev_page_url: page > 1 ? url(page - 1) : null,
    to: data.length ? (page - 1) * perPage + data.length : null,
    total,
  };
}

/** Like `paginate`, but `per_page` 0 returns a plain array of at most `MAX_PER_PAGE` rows (old `CoreRepository::index` returned all). */
export async function paginateOrAll<T>(
  findMany: FindPage<T>,
  count: () => Promise<number>,
  request: PageRequest,
): Promise<Paginated<T> | T[]> {
  return request.perPage > 0
    ? paginate(findMany, count, request)
    : findMany(0, MAX_PER_PAGE);
}

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

// Port of Laravel's UrlWindow: page numbers with `null` where "..." goes.
function pageNumbers(current: number, last: number): (number | null)[] {
  if (last < ON_EACH_SIDE * 2 + 8) {
    return range(1, last);
  }
  const window = ON_EACH_SIDE + 4;
  if (current <= window) {
    return [...range(1, window + ON_EACH_SIDE), null, ...range(last - 1, last)];
  }
  if (current > last - window) {
    return [
      ...range(1, 2),
      null,
      ...range(last - (window + ON_EACH_SIDE - 1), last),
    ];
  }
  return [
    ...range(1, 2),
    null,
    ...range(current - ON_EACH_SIDE, current + ON_EACH_SIDE),
    null,
    ...range(last - 1, last),
  ];
}
