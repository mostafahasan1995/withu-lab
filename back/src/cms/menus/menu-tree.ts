export interface MenuNode {
  id: string;
  text: string | null;
  url: string | null;
  position: number;
  parent_id: string | null;
  page: number;
  target: string;
  children: MenuNode[];
}

interface MenuRow {
  id: string;
  text: string | null;
  url: string | null;
  position: number;
  parentId: string | null;
  page: boolean;
  target: string;
}

/** The old `Menu::showFullTree`: roots and children ordered by position. */
export function buildMenuTree(
  rows: MenuRow[],
  parentId: string | null = null,
): MenuNode[] {
  return rows
    .filter((row) => row.parentId === parentId)
    .sort((a, b) => a.position - b.position)
    .map((row) => ({
      id: row.id,
      text: row.text,
      url: row.url,
      position: row.position,
      parent_id: row.parentId,
      page: row.page ? 1 : 0,
      target: row.target,
      children: buildMenuTree(rows, row.id),
    }));
}
