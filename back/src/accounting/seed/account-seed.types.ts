export interface AccountOptions {
  add: boolean;
  edit: boolean;
  view: boolean;
  move: boolean;
  delete: boolean;
}

export type AccountNatureName = 'debit' | 'credit';

interface AccountSeedBase {
  accountKey: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  code: string;
  position: number;
  canReceiveAndPay: boolean;
  options: AccountOptions;
  accountNature: AccountNatureName;
}

/** Shared account (no owner) every business sees; ids are fixed so old data keeps its links. */
export interface TemplateAccount extends AccountSeedBase {
  id: string;
  parentId: string | null;
}

/** Account created for each business: under a shared account (`parentId`) or under one of its own (`parentCode`). */
export interface UserAccountSeed extends Omit<AccountSeedBase, 'accountKey'> {
  key: string;
  parentId?: string;
  parentCode?: string;
  typeId: string;
}
