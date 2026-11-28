import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Db } from '../common/db';
import { ChartSeeder } from '../seed/chart-seeder.service';
import type { Role, RoleAccounts } from './posting-rules';

/** How a role is found: the key in the business' general settings, else the seeded account key. */
const ROLES: Record<Role, { setting?: string; accountKey: string }> = {
  debtors: { setting: 'debtors', accountKey: 'debtors' },
  salesRevenue: {
    setting: 'sales_service_revenue',
    accountKey: 'sales_service_revenue',
  },
  vatPayable: {
    setting: 'value_added_tax_payable',
    accountKey: 'value_added_tax_payable',
  },
  creditors: { accountKey: 'creditors' },
  inventory: { accountKey: 'inventory' },
};

/** Finds the accounts a business posts automatic entries to. */
@Injectable()
export class PostingAccounts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seeder: ChartSeeder,
  ) {}

  /** The accounts for `roles`; a business without a chart gets the default one first. */
  async resolve<R extends Role>(
    db: Db,
    userId: string,
    roles: readonly R[],
  ): Promise<Pick<RoleAccounts, R>> {
    const owned = await db.accountTree.count({ where: { userId } });
    if (!owned) {
      await this.seeder.seedBusiness(userId);
    }
    const settings = await db.accountingGeneralSetting.findUnique({
      where: { userId },
      select: { accountIds: true },
    });
    const configured = (settings?.accountIds ?? {}) as Record<
      string,
      string | null
    >;

    const result = {} as Pick<RoleAccounts, R>;
    for (const role of roles) {
      const { setting, accountKey } = ROLES[role];
      const configuredId = setting ? configured[setting] : undefined;
      const account = await db.accountTree.findFirst({
        where: configuredId
          ? { id: configuredId, userId, deletedAt: null }
          : { userId, accountKey, deletedAt: null },
        select: { id: true },
      });
      const fallback =
        account ??
        (await db.accountTree.findFirst({
          where: { userId, accountKey, deletedAt: null },
          select: { id: true },
        }));
      if (!fallback) {
        throw new UnprocessableEntityException(
          'accounting.posting_account_missing',
        );
      }
      result[role] = fallback.id;
    }
    return result;
  }
}
