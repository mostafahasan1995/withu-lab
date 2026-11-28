import { unitExtraFilters } from './unit-extra-filters';

const ID = '0b9d7f0e-7f3e-4d54-8c1e-6a9f1b2c3d4e';

describe('unitExtraFilters', () => {
  it('adds nothing when no filter is given', () => {
    expect(unitExtraFilters({})).toEqual([]);
  });

  it('filters by category and unit type', () => {
    expect(unitExtraFilters({ category_id: ID, unit_type_id: ID })).toEqual([
      { unitCategoryId: ID },
      { unitTypeId: ID },
    ]);
  });

  it('matches nothing for an id that is not a UUID', () => {
    const none = { id: { in: [] } };

    expect(unitExtraFilters({ category_id: 'x', unit_type_id: ['a'] })).toEqual(
      [none, none],
    );
  });

  it('matches the city without caring about case', () => {
    expect(unitExtraFilters({ city: 'Riyadh' })).toEqual([
      {
        property: {
          is: {
            location: {
              is: { city: { equals: 'Riyadh', mode: 'insensitive' } },
            },
          },
        },
      },
    ]);
  });

  it('matches nothing for a city that is not text', () => {
    expect(unitExtraFilters({ city: { gt: 'a' } })).toEqual([
      { id: { in: [] } },
    ]);
  });
});
