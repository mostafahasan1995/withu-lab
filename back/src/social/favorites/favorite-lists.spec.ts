import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { UnitSearchService } from '../../catalog/search/unit-search.service';
import type { PrismaService } from '../../prisma/prisma.service';
import {
  coverOf,
  nameTaken,
  noteOf,
  presentList,
} from './favorite-list-content';
import {
  CreateFavoriteListDto,
  FavoriteListNameDto,
  FavoriteNoteDto,
} from './favorite-lists.dto';
import {
  FavoriteListsService,
  RECENT_VIEWS_KEPT,
} from './favorite-lists.service';

const failed = <T extends object>(type: new () => T, body: object) =>
  validateSync(plainToInstance(type, body))
    .map(
      (error) =>
        `${error.property}:${Object.keys(error.constraints ?? {}).join(',')}`,
    )
    .sort();

describe('favourite list DTOs', () => {
  it('needs a name of 1 to 50 characters (spaces trimmed)', () => {
    expect(failed(FavoriteListNameDto, { name: 'رحلة الصيف' })).toEqual([]);
    expect(
      failed(FavoriteListNameDto, { name: ` ${'ق'.repeat(50)} ` }),
    ).toEqual([]);
    expect(failed(FavoriteListNameDto, {})).toEqual([
      expect.stringMatching(/^name:.*isNotEmpty/),
    ]);
    expect(failed(FavoriteListNameDto, { name: '   ' })).toEqual([
      'name:isNotEmpty',
    ]);
    expect(failed(FavoriteListNameDto, { name: 'ق'.repeat(51) })).toEqual([
      'name:maxLength',
    ]);
  });

  it('takes an optional unit with a new list', () => {
    expect(failed(CreateFavoriteListDto, { name: 'x' })).toEqual([]);
    expect(failed(CreateFavoriteListDto, { name: 'x', unit_id: null })).toEqual(
      [],
    );
    expect(failed(CreateFavoriteListDto, { name: 'x', unit_id: 5 })).toEqual([
      'unit_id:isString',
    ]);
  });

  it('allows an empty note and caps it at 200 characters', () => {
    expect(failed(FavoriteNoteDto, {})).toEqual([]);
    expect(failed(FavoriteNoteDto, { note: '' })).toEqual([]);
    expect(failed(FavoriteNoteDto, { note: 'ن'.repeat(200) })).toEqual([]);
    expect(failed(FavoriteNoteDto, { note: 'ن'.repeat(201) })).toEqual([
      'note:maxLength',
    ]);
  });
});

describe('favourite list content', () => {
  const list = {
    id: 'a8c1d7f0-0000-4000-8000-000000000001',
    groupName: 'رحلة الصيف',
    createdAt: new Date('2026-12-17T09:00:00Z'),
    updatedAt: new Date('2026-12-17T10:30:00Z'),
  };

  it('answers a list with its count, cover and, when asked, whether it has the unit', () => {
    expect(presentList(list, 2, 'images/PropertySection/Unit/a.jpg')).toEqual({
      id: list.id,
      name: 'رحلة الصيف',
      units_count: 2,
      cover_image: 'images/PropertySection/Unit/a.jpg',
      created_at: '2026-12-17T09:00:00.000000Z',
      updated_at: '2026-12-17T10:30:00.000000Z',
    });
    expect(presentList(list, 0, null, false)).toMatchObject({
      units_count: 0,
      cover_image: null,
      has_unit: false,
    });
    expect(presentList(list, 1, null, true)).toHaveProperty('has_unit', true);
  });

  it('takes the main image as the cover, else the first photo', () => {
    expect(coverOf('images/m.jpg', ['images/1.jpg'])).toBe('images/m.jpg');
    expect(coverOf(null, [null, ' ', 'images/1.jpg', 'images/2.jpg'])).toBe(
      'images/1.jpg',
    );
    expect(coverOf('  ', [])).toBeNull();
  });

  it('stores an empty note as null', () => {
    expect(noteOf('  قريب من البحر ')).toBe('قريب من البحر');
    expect(noteOf('   ')).toBeNull();
    expect(noteOf(undefined)).toBeNull();
    expect(noteOf(null)).toBeNull();
  });

  it('reports a taken name on the name field with its own message key', () => {
    expect(nameTaken().issues).toEqual([
      expect.objectContaining({
        path: 'name',
        rule: 'favorite_list_name_taken',
      }),
    ]);
    expect(nameTaken().getStatus()).toBe(422);
  });
});

describe('FavoriteListsService.recordView', () => {
  const tenant = '5b0c0000-0000-4000-8000-000000000001';
  const unit = '5b0c0000-0000-4000-8000-0000000000aa';

  const serviceWith = (older: { id: string }[], units = 1) => {
    const calls: Record<string, unknown[]> = {
      upsert: [],
      findMany: [],
      deleteMany: [],
    };
    const tx = {
      unitView: {
        upsert: (args: unknown) => (
          calls.upsert.push(args),
          Promise.resolve({ unitId: unit, viewedAt: new Date(0) })
        ),
        findMany: (args: unknown) => (
          calls.findMany.push(args),
          Promise.resolve(older)
        ),
        deleteMany: (args: unknown) => (
          calls.deleteMany.push(args),
          Promise.resolve({ count: older.length })
        ),
      },
    };
    const prisma = {
      unit: { count: () => Promise.resolve(units) },
      $transaction: (run: (client: typeof tx) => Promise<unknown>) => run(tx),
    } as unknown as PrismaService;
    return {
      service: new FavoriteListsService(prisma, {} as UnitSearchService),
      calls,
    };
  };

  it('makes the unit the newest view and keeps the newest 20', async () => {
    const { service, calls } = serviceWith([{ id: 'old-1' }, { id: 'old-2' }]);
    await expect(service.recordView(tenant, unit)).resolves.toEqual({
      unit_id: unit,
      viewed_at: '1970-01-01T00:00:00.000Z',
    });
    expect(RECENT_VIEWS_KEPT).toBe(20);
    expect(calls.upsert).toEqual([
      expect.objectContaining({
        where: {
          userOrdinaryId_unitId: { userOrdinaryId: tenant, unitId: unit },
        },
        create: { userOrdinaryId: tenant, unitId: unit },
      }),
    ]);
    expect(calls.findMany).toEqual([
      expect.objectContaining({
        where: { userOrdinaryId: tenant },
        skip: 20,
      }),
    ]);
    expect(calls.deleteMany).toEqual([
      { where: { id: { in: ['old-1', 'old-2'] } } },
    ]);
  });

  it('deletes nothing while the tenant has 20 views or fewer', async () => {
    const { service, calls } = serviceWith([]);
    await service.recordView(tenant, unit);
    expect(calls.deleteMany).toEqual([]);
  });

  it('refuses an unknown unit (422 exists on unit_id) and stores nothing', async () => {
    for (const [id, units] of [
      [unit, 0],
      ['not-an-id', 1],
    ] as const) {
      const { service, calls } = serviceWith([], units);
      await expect(service.recordView(tenant, id)).rejects.toMatchObject({
        issues: [expect.objectContaining({ path: 'unit_id', rule: 'exists' })],
      });
      expect(calls.upsert).toEqual([]);
    }
  });
});
