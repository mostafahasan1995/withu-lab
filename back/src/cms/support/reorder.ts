import type { Prisma } from '../../generated/prisma/client';

/**
 * Closes the gap a removed menu leaves among its siblings: every sibling after
 * it moves up one position (old `Menu::reorderRootMenus`).
 */
export async function closeMenuGap(
  tx: Prisma.TransactionClient,
  menu: { parentId: string | null; position: number },
): Promise<void> {
  await tx.menu.updateMany({
    where: { parentId: menu.parentId, position: { gt: menu.position } },
    data: { position: { decrement: 1 } },
  });
}

/** Same for footer items inside their group (old `Item::reorderRootItems`). */
export async function closeItemGap(
  tx: Prisma.TransactionClient,
  item: { groupId: string; sort: number },
): Promise<void> {
  await tx.item.updateMany({
    where: { groupId: item.groupId, sort: { gt: item.sort } },
    data: { sort: { decrement: 1 } },
  });
}

/** Same for banners in the display order the admin sets by drag and drop. */
export async function closeBannerGap(
  tx: Prisma.TransactionClient,
  banner: { sort: number },
): Promise<void> {
  await tx.banner.updateMany({
    where: { sort: { gt: banner.sort } },
    data: { sort: { decrement: 1 } },
  });
}

/**
 * The full order after a drag and drop: the `requested` ids first, in that order, then every
 * other id of `current` (already in display order) keeping its place relative to the others.
 * So a list that missed a row added meanwhile still saves without losing that row.
 */
export function rankedIds(
  current: readonly string[],
  requested: readonly string[],
): string[] {
  const moved = new Set(requested);
  return [...requested, ...current.filter((id) => !moved.has(id))];
}
