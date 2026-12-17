import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  RECENT_VIEWS_KEPT,
  UnitExtras,
} from '../../catalog/units/unit-extras.service';
import type { UnitPriceQuoter } from '../../catalog/common/unit-price-quoter';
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

describe('UnitExtras.recordView', () => {
  const tenant = '5b0c0000-0000-4000-8000-000000000001';
  const unit = '5b0c0000-0000-4000-8000-0000000000aa';

  const extrasWith = (older: { id: string }[]) => {
    const calls: Record<string, unknown[]> = {
      upsert: [],
      findMany: [],
      deleteMany: [],
    };
    const tx = {
      unitView: {
        upsert: (args: unknown) => (calls.upsert.push(args), Promise.resolve()),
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
      $transaction: (run: (client: typeof tx) => Promise<unknown>) => run(tx),
    } as unknown as PrismaService;
    return {
      extras: new UnitExtras(prisma, {} as UnitPriceQuoter),
      calls,
    };
  };

  it('makes the unit the newest view and keeps the newest 20', async () => {
    const { extras, calls } = extrasWith([{ id: 'old-1' }, { id: 'old-2' }]);
    await extras.recordView(tenant, unit);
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
    const { extras, calls } = extrasWith([]);
    await extras.recordView(tenant, unit);
    expect(calls.deleteMany).toEqual([]);
  });
});
