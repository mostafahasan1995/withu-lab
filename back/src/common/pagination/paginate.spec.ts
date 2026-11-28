import { toPageRequest } from './page-request.decorator';
import {
  MAX_PAGE,
  MAX_PER_PAGE,
  paginate,
  paginateOrAll,
  PageRequest,
} from './paginate';

const PATH = 'https://host/api/v1/business/notification';
const request = (over: Partial<PageRequest> = {}): PageRequest => ({
  page: 1,
  perPage: 8,
  path: PATH,
  lang: 'en',
  ...over,
});

// A fake table of `total` rows, shaped like Prisma's findMany/count.
const table = (total: number) => ({
  findMany: (skip: number, take?: number) =>
    Promise.resolve(
      Array.from({ length: total }, (_, i) => i + 1).slice(
        skip,
        take === undefined ? undefined : skip + take,
      ),
    ),
  count: () => Promise.resolve(total),
});

describe('paginate', () => {
  it('returns the Laravel paginator shape for the first page', async () => {
    const { findMany, count } = table(20);

    expect(await paginate(findMany, count, request())).toEqual({
      current_page: 1,
      data: [1, 2, 3, 4, 5, 6, 7, 8],
      first_page_url: `${PATH}?page=1`,
      from: 1,
      last_page: 3,
      last_page_url: `${PATH}?page=3`,
      links: [
        { url: null, label: '&laquo; Previous', active: false },
        { url: `${PATH}?page=1`, label: '1', active: true },
        { url: `${PATH}?page=2`, label: '2', active: false },
        { url: `${PATH}?page=3`, label: '3', active: false },
        { url: `${PATH}?page=2`, label: 'Next &raquo;', active: false },
      ],
      next_page_url: `${PATH}?page=2`,
      path: PATH,
      per_page: 8,
      prev_page_url: null,
      to: 8,
      total: 20,
    });
  });

  it('reports the last partial page', async () => {
    const { findMany, count } = table(20);
    const result = await paginate(findMany, count, request({ page: 3 }));

    expect(result.data).toEqual([17, 18, 19, 20]);
    expect(result.from).toBe(17);
    expect(result.to).toBe(20);
    expect(result.next_page_url).toBeNull();
    expect(result.prev_page_url).toBe(`${PATH}?page=2`);
  });

  it('handles an empty table like Laravel', async () => {
    const { findMany, count } = table(0);
    const result = await paginate(findMany, count, request());

    expect(result).toMatchObject({
      data: [],
      from: null,
      to: null,
      total: 0,
      last_page: 1,
    });
    expect(result.links.map((l) => l.label)).toEqual([
      '&laquo; Previous',
      '1',
      'Next &raquo;',
    ]);
  });

  it('keeps an out-of-range page as asked', async () => {
    const { findMany, count } = table(5);
    const result = await paginate(findMany, count, request({ page: 9 }));

    expect(result).toMatchObject({ current_page: 9, data: [], from: null });
  });

  it('translates the previous and next labels', async () => {
    const { findMany, count } = table(20);
    const { links } = await paginate(findMany, count, request({ lang: 'ar' }));

    expect(links[0].label).toBe('&laquo; السابق');
    expect(links.at(-1)?.label).toBe('التالي &raquo;');
  });

  describe('link window with many pages', () => {
    const labels = async (page: number) => {
      const { findMany, count } = table(40);
      const { links } = await paginate(
        findMany,
        count,
        request({ page, perPage: 1 }),
      );
      return links.slice(1, -1).map((l) => l.label);
    };
    const numbers = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, i) => String(from + i));

    it('near the start', async () => {
      expect(await labels(1)).toEqual([...numbers(1, 10), '...', '39', '40']);
    });

    it('in the middle', async () => {
      expect(await labels(20)).toEqual([
        '1',
        '2',
        '...',
        ...numbers(17, 23),
        '...',
        '39',
        '40',
      ]);
    });

    it('near the end', async () => {
      expect(await labels(40)).toEqual(['1', '2', '...', ...numbers(31, 40)]);
    });

    it('marks only the current page active', async () => {
      const { findMany, count } = table(40);
      const { links } = await paginate(
        findMany,
        count,
        request({ page: 20, perPage: 1 }),
      );

      expect(links.filter((l) => l.active).map((l) => l.label)).toEqual(['20']);
      expect(links.find((l) => l.label === '...')?.url).toBeNull();
    });
  });
});

describe('paginate caps', () => {
  it('clamps an oversized per_page and page', async () => {
    const { findMany, count } = table(5);

    const result = await paginate(
      findMany,
      count,
      request({ perPage: 5000, page: 10 ** 12 }),
    );

    expect(result).toMatchObject({
      per_page: MAX_PER_PAGE,
      current_page: MAX_PAGE,
    });
  });
});

describe('paginateOrAll', () => {
  it('returns a plain array when per_page is 0', async () => {
    const { findMany, count } = table(12);
    const result = await paginateOrAll(
      findMany,
      count,
      request({ perPage: 0 }),
    );

    expect(result).toHaveLength(12);
  });

  it('never returns more than the cap when per_page is 0', async () => {
    const { findMany, count } = table(MAX_PER_PAGE + 50);

    const result = await paginateOrAll(
      findMany,
      count,
      request({ perPage: 0 }),
    );

    expect(result).toHaveLength(MAX_PER_PAGE);
  });

  it('paginates otherwise', async () => {
    const { findMany, count } = table(12);

    expect(await paginateOrAll(findMany, count, request())).toMatchObject({
      total: 12,
    });
  });
});

describe('toPageRequest', () => {
  it('uses the route default and page 1 when the query is empty', () => {
    expect(toPageRequest({}, PATH, 'ar', 8)).toEqual({
      page: 1,
      perPage: 8,
      path: PATH,
      lang: 'ar',
    });
  });

  it('reads per_page and page, ignoring bad values', () => {
    expect(
      toPageRequest({ per_page: '3', page: '2' }, PATH, 'en', 8),
    ).toMatchObject({ page: 2, perPage: 3 });
    expect(
      toPageRequest({ per_page: 'x', page: '-4' }, PATH, 'en', 15),
    ).toMatchObject({ page: 1, perPage: 15 });
    expect(toPageRequest({ per_page: '0' }, PATH, 'en', 8).perPage).toBe(0);
  });

  it('caps per_page and page', () => {
    expect(
      toPageRequest(
        { per_page: '1000000', page: '99999999999' },
        PATH,
        'en',
        8,
      ),
    ).toMatchObject({ page: MAX_PAGE, perPage: MAX_PER_PAGE });
  });
});
