import { randomUUID } from 'node:crypto';
import { USER_ACCOUNTS_NESTED, USER_ACCOUNTS_ROOT } from './account-seed.data';
import type { UserAccountSeed } from './account-seed.types';

export interface PlannedAccount {
  id: string;
  seed: UserAccountSeed;
  parentId: string;
}

/**
 * Default accounts a business still lacks. Accounts are matched by code, so running
 * the plan again (or after the user added their own accounts) never duplicates them.
 * `existing` maps code -> id of the business' accounts.
 */
export function planUserAccounts(
  existing: ReadonlyMap<string, string>,
  newId: () => string = randomUUID,
): PlannedAccount[] {
  const known = new Map(existing);
  const planned: PlannedAccount[] = [];

  for (const seed of [...USER_ACCOUNTS_ROOT, ...USER_ACCOUNTS_NESTED]) {
    if (known.has(seed.code)) {
      continue;
    }
    const parentId =
      seed.parentId ?? (seed.parentCode && known.get(seed.parentCode));
    if (!parentId) {
      continue;
    }
    const id = newId();
    known.set(seed.code, id);
    planned.push({ id, seed, parentId });
  }
  return planned;
}
