import { searchWhere } from './search-where';

describe('searchWhere', () => {
  it('matches the readable number exactly after a #', () => {
    expect(searchWhere('  #BN10 ', ['bankName'])).toEqual({
      OR: [{ uniqueId: { equals: 'BN10', mode: 'insensitive' } }],
    });
  });

  it('looks for a part of any field (and the number) otherwise', () => {
    expect(searchWhere('riyad', ['bankName', 'ibanNumber'])).toEqual({
      OR: [
        { bankName: { contains: 'riyad', mode: 'insensitive' } },
        { ibanNumber: { contains: 'riyad', mode: 'insensitive' } },
        { uniqueId: { contains: 'riyad', mode: 'insensitive' } },
      ],
    });
  });

  it('adds nothing for an empty search or a lone #', () => {
    expect(searchWhere(undefined, ['bankName'])).toEqual({});
    expect(searchWhere('  ', ['bankName'])).toEqual({});
    expect(searchWhere('#', ['bankName'])).toEqual({});
  });
});
