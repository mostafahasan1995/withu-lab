import { Prisma } from '../../generated/prisma/client';
import { toApiRow, toSnakeCase } from './to-api-row';

describe('toApiRow', () => {
  it('snake-cases keys and formats timestamps like Laravel', () => {
    const row = toApiRow({
      id: '1',
      uniqueId: 'U1',
      nationalAddressBuildingNum: '12',
      createdAt: new Date('2024-05-01T09:30:00.000Z'),
      deletedAt: null,
    });

    expect(row).toEqual({
      id: '1',
      unique_id: 'U1',
      national_address_building_num: '12',
      created_at: '2024-05-01T09:30:00.000000Z',
      deleted_at: null,
    });
  });

  it('removes hidden attributes by their model name', () => {
    expect(
      toApiRow({ id: '1', updatedAt: new Date(), code: 'x' }, [
        'updatedAt',
        'code',
      ]),
    ).toEqual({
      id: '1',
    });
  });

  it('serialises decimals as strings', () => {
    expect(toApiRow({ rating: new Prisma.Decimal('4.5') })).toEqual({
      rating: '4.5',
    });
  });

  it('leaves nested JSON untouched', () => {
    const data = { target_id: '1', unitTitle: ['A'] };

    expect(toApiRow({ data }).data).toBe(data);
  });

  it('converts camelCase names', () => {
    expect(toSnakeCase('codeExpiresAt')).toBe('code_expires_at');
  });
});
