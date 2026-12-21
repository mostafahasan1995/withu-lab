import { hostUnitFilters } from './host-unit-filters';

const ID = '0b9d7f0e-7f3e-4d54-8c1e-6a9f1b2c3d4e';
const NONE = { id: { in: [] } };

describe('hostUnitFilters', () => {
  it('adds nothing when no filter is given', () => {
    expect(hostUnitFilters({})).toEqual([]);
  });

  it("filters by the owner of the unit's property", () => {
    expect(hostUnitFilters({ owner_id: ID })).toEqual([
      { property: { is: { userId: ID } } },
    ]);
  });

  it('matches nothing for an owner id that is not a UUID', () => {
    expect(hostUnitFilters({ owner_id: 'x' })).toEqual([NONE]);
    expect(hostUnitFilters({ owner_id: [ID] })).toEqual([NONE]);
  });

  it('searches the title without caring about case, trimmed', () => {
    expect(hostUnitFilters({ owner_id: ID, search: '  Sea View ' })).toEqual([
      { property: { is: { userId: ID } } },
      { title: { contains: 'Sea View', mode: 'insensitive' } },
    ]);
  });

  it('ignores a blank search and matches nothing for one that is not text', () => {
    expect(hostUnitFilters({ search: '   ' })).toEqual([]);
    expect(hostUnitFilters({ search: ['a', 'b'] })).toEqual([NONE]);
  });
});
