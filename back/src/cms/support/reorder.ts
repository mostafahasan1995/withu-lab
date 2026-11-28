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
