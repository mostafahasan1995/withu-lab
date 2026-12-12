import { rankedIds } from './reorder';

describe('rankedIds', () => {
  it('puts the requested ids first, in their order', () => {
    expect(rankedIds(['a', 'b', 'c'], ['c', 'a', 'b'])).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('keeps ids missing from the request after them, in their current order', () => {
    expect(rankedIds(['a', 'b', 'c', 'd'], ['d', 'b'])).toEqual([
      'd',
      'b',
      'a',
      'c',
    ]);
  });

  it('leaves the order alone for an empty request', () => {
    expect(rankedIds(['a', 'b'], [])).toEqual(['a', 'b']);
  });
});
