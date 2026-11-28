import { buildMenuTree } from './menu-tree';

const row = (id: string, parentId: string | null, position: number) => ({
  id,
  text: id,
  url: null,
  position,
  parentId,
  page: id === 'p',
  target: 'self',
});

describe('buildMenuTree', () => {
  it('orders roots and children by position and nests them', () => {
    const tree = buildMenuTree([
      row('b', null, 2),
      row('a2', 'a', 2),
      row('a', null, 1),
      row('a1', 'a', 1),
      row('a1x', 'a1', 1),
    ]);
    expect(tree.map((node) => node.id)).toEqual(['a', 'b']);
    expect(tree[0].children.map((node) => node.id)).toEqual(['a1', 'a2']);
    expect(tree[0].children[0].children[0].id).toBe('a1x');
    expect(tree[1].children).toEqual([]);
  });

  it('shows the page flag as 1 or 0 like the old column', () => {
    const [page, other] = buildMenuTree([row('p', null, 1), row('o', null, 2)]);
    expect([page.page, other.page]).toEqual([1, 0]);
  });
});
