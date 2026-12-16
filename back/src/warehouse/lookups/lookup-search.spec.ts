import { lookupSearch, supplierSearch } from './lookups.service';

describe('inventory lookup list search', () => {
  it('ignores an empty or non-text search', () => {
    expect(lookupSearch(undefined, ['name'])).toEqual({});
    expect(lookupSearch('   ', ['name'])).toEqual({});
    expect(lookupSearch(['a', 'b'], ['name'])).toEqual({});
    expect(lookupSearch({ a: 1 }, ['name'])).toEqual({});
  });

  it('matches any of the text fields (case-insensitive) or the exact readable id', () => {
    const contains = { contains: '#12', mode: 'insensitive' };
    expect(lookupSearch(' #12 ', ['name', 'symbol'])).toEqual({
      OR: [{ name: contains }, { symbol: contains }, { uniqueId: '12' }],
    });
    expect(lookupSearch('Box', ['name']).OR).toEqual([
      { name: { contains: 'Box', mode: 'insensitive' } },
      { uniqueId: 'Box' },
    ]);
  });

  it('uses the first 100 characters only', () => {
    expect(lookupSearch('x'.repeat(150), ['name']).OR?.[0]).toEqual({
      name: { contains: 'x'.repeat(100), mode: 'insensitive' },
    });
  });

  it('keeps the supplier search fields', () => {
    const where = supplierSearch('gulf');
    expect(where.OR).toHaveLength(6);
    expect(where.OR).toContainEqual({ uniqueId: 'gulf' });
    expect(where.OR).toContainEqual({
      companyName: { contains: 'gulf', mode: 'insensitive' },
    });
  });
});
