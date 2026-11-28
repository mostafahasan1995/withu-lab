import { userFilterWhere, userListFilters } from './user-list-filters';

const COLUMNS = {
  types: ['business', 'company'],
  typeField: 'typeAccount',
  statusField: 'statusAccount',
};

describe('userListFilters', () => {
  it('reads the filters and drops empty values', () => {
    expect(
      userListFilters({ search: 'ali', type: '', status: 'active', x: 1 }),
    ).toEqual({
      search: 'ali',
      type: undefined,
      status: 'active',
      from_date: undefined,
      to_date: undefined,
    });
  });
});

describe('userFilterWhere', () => {
  it('adds nothing without filters', () => {
    expect(userFilterWhere({}, COLUMNS)).toEqual({});
  });

  it('filters by type, status and creation date', () => {
    const where = userFilterWhere<Record<string, unknown>>(
      {
        type: 'company',
        status: 'inactive',
        from_date: '2031-05-01',
        to_date: '2031-05-31 23:59',
      },
      COLUMNS,
    );

    expect(where).toEqual({
      typeAccount: 'company',
      statusAccount: 'inactive',
      createdAt: {
        gte: new Date('2031-04-30T21:00:00Z'),
        lte: new Date('2031-05-31T20:59:00Z'),
      },
    });
  });

  it.each([{ type: 'admin' }, { status: 'banned' }, { from_date: 'soon' }])(
    'matches nothing for %j',
    (filters) => {
      expect(userFilterWhere(filters, COLUMNS)).toEqual({ id: { in: [] } });
    },
  );
});
