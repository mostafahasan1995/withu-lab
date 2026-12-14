import { toApiRow } from '../../common/serialization/to-api-row';
import type {
  SitePage,
  SitePageItem,
  SitePageKey,
} from '../../generated/prisma/client';
import type { UpdateSitePageDto } from './site-page.dto';

export const SITE_PAGE_KEYS: readonly SitePageKey[] = [
  'terms',
  'privacy',
  'contact',
];

export const isSitePageKey = (value: string): value is SitePageKey =>
  (SITE_PAGE_KEYS as readonly string[]).includes(value);

/** The design's hero gradient, used until the admin picks colours (same as the column defaults). */
export const DEFAULT_HERO_COLORS = {
  heroColorFrom: '#281D3C',
  heroColorTo: '#644896',
} as const;

/** The latest change of the page or one of its items (the website's «آخر تحديث»); null if never saved. */
export function lastUpdatedAt(
  page: Pick<SitePage, 'updatedAt'> | null,
  items: readonly Pick<SitePageItem, 'updatedAt'>[],
): Date | null {
  const times = [page, ...items].flatMap((row) =>
    row ? [row.updatedAt.getTime()] : [],
  );
  return times.length ? new Date(Math.max(...times)) : null;
}

/**
 * The API shape of a page: the row's columns in snake_case, `last_updated_at` (the latest
 * `updated_at` of the page and its items) and its items in order. A page that was never saved
 * has `id: null`, empty texts, the default colours and no items.
 */
export function presentSitePage(
  key: SitePageKey,
  page: SitePage | null,
  items: readonly SitePageItem[],
): Record<string, unknown> & { items: Record<string, unknown>[] } {
  const row = page ?? {
    id: null,
    key,
    heroTitle: null,
    heroDescription: null,
    heroBadge: null,
    ...DEFAULT_HERO_COLORS,
    email: null,
    phone: null,
    workingHours: null,
    createdAt: null,
    updatedAt: null,
  };
  return {
    ...toApiRow(row),
    ...toApiRow({ lastUpdatedAt: lastUpdatedAt(page, items) }),
    items: [...items]
      .sort((a, b) => a.position - b.position)
      .map((item) => toApiRow(item)),
  };
}

/** `undefined` leaves a column as it is; `null` or `''` empties it. */
const clearable = (value: string | null | undefined) =>
  value === undefined ? undefined : value || null;

export interface SitePageColumns {
  heroTitle?: string | null;
  heroDescription?: string | null;
  heroBadge?: string | null;
  heroColorFrom?: string;
  heroColorTo?: string;
  email?: string | null;
  phone?: string | null;
  workingHours?: string | null;
}

/** The columns a `PUT` changes (only the fields that were sent). */
export function sitePageColumns(dto: UpdateSitePageDto): SitePageColumns {
  const columns: SitePageColumns = {
    heroTitle: clearable(dto.hero_title),
    heroDescription: clearable(dto.hero_description),
    heroBadge: clearable(dto.hero_badge),
    heroColorFrom: dto.hero_color_from?.toUpperCase(),
    heroColorTo: dto.hero_color_to?.toUpperCase(),
    email: clearable(dto.email),
    phone: clearable(dto.phone),
    workingHours: clearable(dto.working_hours),
  };
  for (const key of Object.keys(columns) as (keyof SitePageColumns)[]) {
    if (columns[key] === undefined) {
      delete columns[key];
    }
  }
  return columns;
}

/** True when `sent` holds every id of `current` exactly once, in any order. */
export function isSameIdSet(
  current: readonly string[],
  sent: readonly string[],
): boolean {
  if (current.length !== sent.length) {
    return false;
  }
  const remaining = new Set(current);
  for (const id of sent) {
    if (!remaining.delete(id)) {
      return false;
    }
  }
  return remaining.size === 0;
}
