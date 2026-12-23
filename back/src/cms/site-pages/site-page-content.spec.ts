import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { SitePage, SitePageItem } from '../../generated/prisma/client';
import {
  DEFAULT_HERO_COLORS,
  isSameIdSet,
  isSitePageKey,
  lastUpdatedAt,
  presentSitePage,
  sitePageColumns,
} from './site-page-content';
import {
  AddSitePageItemDto,
  ReorderSitePageItemsDto,
  UpdateSitePageDto,
} from './site-page.dto';

const at = new Date('2026-12-06T10:00:00.000Z');
const item = (id: string, position: number): SitePageItem => ({
  id,
  sitePageId: 'p',
  title: `Item ${id}`,
  description: null,
  position,
  createdAt: at,
  updatedAt: at,
});
const failed = <T extends object>(cls: new () => T, body: object) =>
  validateSync(plainToInstance(cls, body)).map((error) => error.property);

describe('site page keys', () => {
  it('knows terms, privacy and contact only', () => {
    expect(['terms', 'privacy', 'contact'].every(isSitePageKey)).toBe(true);
    expect(isSitePageKey('about')).toBe(false);
    expect(isSitePageKey('Terms')).toBe(false);
  });
});

describe('presentSitePage', () => {
  it('answers defaults for a page that was never saved', () => {
    expect(presentSitePage('privacy', null, [])).toEqual({
      id: null,
      key: 'privacy',
      hero_title: null,
      hero_description: null,
      hero_badge: null,
      hero_color_from: DEFAULT_HERO_COLORS.heroColorFrom,
      hero_color_to: DEFAULT_HERO_COLORS.heroColorTo,
      email: null,
      phone: null,
      working_hours: null,
      created_at: null,
      updated_at: null,
      last_updated_at: null,
      items: [],
    });
  });

  it('lists the items by position, in snake_case', () => {
    const page: SitePage = {
      id: 'p',
      key: 'terms',
      heroTitle: 'T',
      heroDescription: null,
      heroBadge: null,
      heroColorFrom: '#000000',
      heroColorTo: '#FFFFFF',
      email: null,
      phone: null,
      workingHours: null,
      createdAt: at,
      updatedAt: at,
    };
    const shown = presentSitePage('terms', page, [item('b', 2), item('a', 1)]);
    expect(shown.hero_title).toBe('T');
    expect(shown.updated_at).toBe('2026-12-06T10:00:00.000000Z');
    expect(shown.items.map((row) => [row.id, row.position])).toEqual([
      ['a', 1],
      ['b', 2],
    ]);
    expect(shown.items[0]).toHaveProperty('site_page_id', 'p');
    expect(shown.last_updated_at).toBe('2026-12-06T10:00:00.000000Z');
  });
});

describe('lastUpdatedAt', () => {
  const later = new Date('2026-12-10T08:30:00.000Z');

  it('is the latest change of the page or one of its items', () => {
    expect(
      lastUpdatedAt({ updatedAt: at }, [
        { updatedAt: at },
        { updatedAt: later },
      ]),
    ).toEqual(later);
    expect(lastUpdatedAt({ updatedAt: later }, [{ updatedAt: at }])).toEqual(
      later,
    );
    expect(lastUpdatedAt({ updatedAt: at }, [])).toEqual(at);
  });

  it('is null for a page that was never saved', () => {
    expect(lastUpdatedAt(null, [])).toBeNull();
  });
});

describe('sitePageColumns', () => {
  it('changes only the fields sent; null and empty text clear a column', () => {
    expect(
      sitePageColumns({
        hero_title: 'New',
        hero_badge: '',
        email: null,
        hero_color_to: '#64489a',
      }),
    ).toEqual({
      heroTitle: 'New',
      heroBadge: null,
      email: null,
      heroColorTo: '#64489A',
    });
    expect(sitePageColumns({})).toEqual({});
  });
});

describe('isSameIdSet', () => {
  it('accepts the same ids in another order', () => {
    expect(isSameIdSet(['a', 'b', 'c'], ['c', 'a', 'b'])).toBe(true);
    expect(isSameIdSet([], [])).toBe(true);
  });

  it('refuses missing, extra, repeated or foreign ids', () => {
    expect(isSameIdSet(['a', 'b'], ['a'])).toBe(false);
    expect(isSameIdSet(['a', 'b'], ['a', 'b', 'c'])).toBe(false);
    expect(isSameIdSet(['a', 'b'], ['a', 'a'])).toBe(false);
    expect(isSameIdSet(['a', 'b'], ['a', 'x'])).toBe(false);
  });
});

describe('site page DTOs', () => {
  it('checks colours, e-mail and phone only when they are given', () => {
    expect(failed(UpdateSitePageDto, {})).toEqual([]);
    expect(
      failed(UpdateSitePageDto, { email: '', phone: null, hero_title: '' }),
    ).toEqual([]);
    expect(
      failed(UpdateSitePageDto, {
        hero_color_from: 'purple',
        hero_color_to: '#12345',
        email: 'not-an-email',
        phone: 'call me',
      }).sort(),
    ).toEqual(['email', 'hero_color_from', 'hero_color_to', 'phone']);
    expect(
      failed(UpdateSitePageDto, {
        hero_color_from: '#281d3c',
        email: 'Withu@info.sa',
        phone: '+966 5523598444',
      }),
    ).toEqual([]);
  });

  it('needs an item title and caps the texts', () => {
    expect(failed(AddSitePageItemDto, { description: 'x' })).toEqual(['title']);
    expect(failed(AddSitePageItemDto, { title: '   ' })).toEqual(['title']);
    expect(
      failed(AddSitePageItemDto, {
        title: 'x'.repeat(256),
        description: 'y'.repeat(5001),
      }).sort(),
    ).toEqual(['description', 'title']);
  });

  it('needs a list of uuids to reorder', () => {
    expect(failed(ReorderSitePageItemsDto, {})).toEqual(['ids']);
    expect(failed(ReorderSitePageItemsDto, { ids: ['nope'] })).toEqual(['ids']);
    expect(
      failed(ReorderSitePageItemsDto, {
        ids: ['9d2e313c-0000-4000-8000-000000000000'],
      }),
    ).toEqual([]);
  });
});
