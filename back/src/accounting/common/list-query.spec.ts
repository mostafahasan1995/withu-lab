import { ListQuery, listWhere } from './list-query';

const COLUMNS = new Map([
  ['status', 'status'],
  ['amount', 'amount'],
]);
const query = (over: Partial<ListQuery>): ListQuery =>
  Object.assign(new ListQuery(), over);

describe('listWhere', () => {
  it('compares whitelisted columns with plain values', () => {
    expect(
      listWhere(
        query({ filters: { status: 'paid', x: [['amount', '>=', 5]] } }),
        COLUMNS,
      ),
    ).toEqual([{ status: 'paid' }]);
    expect(
      listWhere(query({ filters: { a: ['amount', '>=', 5] } }), COLUMNS),
    ).toEqual([{ amount: { gte: 5 } }]);
  });

  it('ignores columns that are not whitelisted', () => {
    expect(listWhere(query({ filters: { password: 'x' } }), COLUMNS)).toEqual(
      [],
    );
  });

  it('ignores object values that Prisma would reject', () => {
    expect(
      listWhere(
        query({
          filters: { status: { contains: 1 }, a: ['amount', '=', { gt: 1 }] },
        }),
        COLUMNS,
      ),
    ).toEqual([]);
  });
});
