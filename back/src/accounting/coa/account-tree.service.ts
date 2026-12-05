import { Injectable } from '@nestjs/common';
import { money, sum } from '../../common/money';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { Db } from '../common/db';
import { customFailure, requiredFailure } from '../common/failures';
import { presentRow } from '../common/present';
import { ChartSeeder } from '../seed/chart-seeder.service';
import type { AccountOptions } from '../seed/account-seed.types';
import {
  codeSortKey,
  invalidCodeMessage,
  isValidNewCode,
  nextChildCode,
  nextRootCode,
  sortByCode,
} from './account-codes';
import {
  AddAccountDto,
  MoveAccountDto,
  UpdateAccountDto,
} from './dto/account-tree.dto';

export type Lang = 'ar' | 'en';
const MAX_CHILDREN = 99;
const ROOT_NATURE: Record<string, 'debit' | 'credit'> = {
  Assets: 'debit',
  Liabilities: 'credit',
  'Owner’s Equity': 'credit',
  Revenues: 'credit',
  Expenses: 'debit',
};

const WITH_TYPES = {
  types: {
    include: { accountTypeTree: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.AccountTreeInclude;
type Account = Prisma.AccountTreeGetPayload<{ include: typeof WITH_TYPES }>;
type Mode = 'info' | 'show' | 'details' | 'delete' | 'move';

const optionsOf = (account: { options: Prisma.JsonValue }) =>
  (account.options ?? {}) as Partial<AccountOptions>;
const nameOf = (row: { nameAr: string; nameEn: string }, lang: Lang): string =>
  lang === 'ar' ? row.nameAr : row.nameEn;
const descriptionOf = (
  row: { descriptionAr: string | null; descriptionEn: string | null },
  lang: Lang,
) => (lang === 'ar' ? row.descriptionAr : row.descriptionEn);
const flag = (value: boolean) => (value ? 1 : 0);

/** Chart of accounts: the default tree plus each business' own accounts (old `AccountTreeService`). */
/** `available-accounts?context=` -> the account type its postable accounts must have. */
const LEAF_CONTEXTS: Record<string, string> = {
  bank_account: 'Bank Account',
  network_account: 'Payment Processing & Settlement Accounts',
};

@Injectable()
export class AccountTreeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seeder: ChartSeeder,
  ) {}

  // ---- reading -----------------------------------------------------------

  /** Shared accounts and the business' own, without archived ones. */
  private visible(userId: string): Prisma.AccountTreeWhereInput {
    return { OR: [{ userId }, { userId: null }], deletedAt: null };
  }

  /** The whole tree. A business without accounts gets the default chart first. */
  async index(userId: string, lang: Lang) {
    if (!(await this.seeder.hasAccounts(userId))) {
      await this.seeder.seedBusiness(userId);
    }
    const accounts = await this.prisma.accountTree.findMany({
      where: this.visible(userId),
      include: WITH_TYPES,
    });
    const byParent = new Map<string | null, Account[]>();
    for (const account of accounts) {
      byParent.set(account.parentId, [
        ...(byParent.get(account.parentId) ?? []),
        account,
      ]);
    }
    const build = (account: Account): unknown => ({
      id: account.id,
      name: nameOf(account, lang),
      type: this.mainType(account, lang),
      description: descriptionOf(account, lang),
      code: account.code,
      can_receive_and_pay: flag(account.canReceiveAndPay),
      options: account.options,
      position: account.position,
      children: this.byCodeKey(byParent.get(account.id) ?? []).map(build),
    });
    return this.byCodeKey(byParent.get(null) ?? []).map(build);
  }

  private byCodeKey(accounts: Account[]): Account[] {
    return [...accounts].sort((a, b) => {
      const diff = codeSortKey(a.code) - codeSortKey(b.code);
      return diff < 0n ? -1 : diff > 0n ? 1 : 0;
    });
  }

  private mainType(account: Account, lang: Lang): string | null {
    const main = account.types.find((link) => link.mainType)?.accountTypeTree;
    return main ? nameOf(main, lang) : null;
  }

  async availableAccounts(
    userId: string,
    lang: Lang,
    search?: string,
    context?: string,
  ) {
    // `bank_account`: bank accounts; `network_account`: card / mada / merchant settlement
    // accounts (the "شبكة" account of a bank account). Both: postable accounts only.
    const typeName = LEAF_CONTEXTS[context ?? ''];
    const bank = typeName !== undefined;
    const rows = await this.prisma.accountTree.findMany({
      where: {
        AND: [
          this.visible(userId),
          bank
            ? {
                options: { path: ['add'], equals: false },
                canReceiveAndPay: true,
                types: {
                  some: { accountTypeTree: { nameEn: typeName } },
                },
              }
            : { options: { path: ['add'], equals: true } },
          search
            ? {
                OR: ['nameAr', 'nameEn', 'code'].map((field) => ({
                  [field]: { contains: search, mode: 'insensitive' },
                })),
              }
            : {},
        ],
      },
      select: {
        id: true,
        nameAr: true,
        nameEn: true,
        code: true,
        position: true,
      },
    });
    return sortByCode(rows).map((row) => ({
      id: row.id,
      code: row.code,
      name: nameOf(row, lang),
      position: row.position,
    }));
  }

  /** Types and next code for a child of `accountId` (or of the root when null). */
  async accountInfo(userId: string, accountId: string | undefined, lang: Lang) {
    const account = await this.guard(userId, accountId, 'info');
    const types = await this.typesFor(account?.id ?? null);
    return {
      types: types.map((type) => ({ id: type.id, name: nameOf(type, lang) })),
      code: await this.generateCode(userId, account),
    };
  }

  async show(userId: string, accountId: string | undefined, lang: Lang) {
    const account = (await this.guard(userId, accountId, 'show'))!;
    const [balance, graph] = await Promise.all([
      this.balanceFor(account, userId),
      this.graph(account, userId, lang),
    ]);
    const main = account.types.find((link) => link.mainType)?.accountTypeTree;
    return {
      accountTree: {
        id: account.id,
        name: nameOf(account, lang),
        description: descriptionOf(account, lang),
        code: account.code,
        can_receive_and_pay: flag(account.canReceiveAndPay),
        balance: balance.toFixed(2),
        main_type: { name: main ? nameOf(main, lang) : null },
      },
      list: graph.list,
      color: graph.color,
    };
  }

  /** Levels 1 and 2 show the sum of the business' level 3 accounts below them. */
  private async balanceFor(account: Account, userId: string) {
    if (account.position === 1) {
      const level2 = await this.prisma.accountTree.findMany({
        where: { parentId: account.id, position: 2, deletedAt: null },
        select: { id: true },
      });
      return this.sumBalances({
        parentId: { in: level2.map((row) => row.id) },
        userId,
        position: 3,
      });
    }
    if (account.position === 2) {
      return this.sumBalances({ parentId: account.id, userId, position: 3 });
    }
    return money(account.balance);
  }

  private async sumBalances(where: Prisma.AccountTreeWhereInput) {
    const rows = await this.prisma.accountTree.findMany({
      where: { ...where, deletedAt: null },
      select: { balance: true },
    });
    return sum(rows.map((row) => row.balance));
  }

  /** Nodes for the diagram: the path up to the root, then the account and everything below it. */
  private async graph(account: Account, userId: string, lang: Lang) {
    const node = (row: Account, childId?: string) => ({
      id: row.id,
      name: nameOf(row, lang),
      size: { width: nameOf(row, lang).length * 10, height: 20 },
      next: childId ? [{ outcome: childId }] : [],
      position: row.position,
    });
    const color = (row: Account, isBlue = false) => ({
      [row.id]: { name: nameOf(row, lang), isBlue },
    });
    const list: ReturnType<typeof node>[] = [];
    const colors: ReturnType<typeof color>[] = [];

    let current = account;
    while (current.parentId) {
      const parent = await this.findAccount(current.parentId);
      if (!parent) break;
      list.push(node(parent, current.id));
      colors.push(color(parent));
      current = parent;
    }

    const all = await this.prisma.accountTree.findMany({
      where: this.visible(userId),
      include: WITH_TYPES,
    });
    const walk = (row: Account, first: boolean) => {
      const entry = node(row);
      const children = all
        .filter((child) => child.parentId === row.id)
        .sort((a, b) => a.code.localeCompare(b.code));
      for (const child of children) {
        entry.next.push({ outcome: child.id });
        walk(child, false);
      }
      list.push(entry);
      colors.push(color(row, first));
    };
    walk(account, true);
    return {
      list: list.sort((a, b) => a.position - b.position),
      color: colors,
    };
  }

  /** Data for the edit form: the account and the types it may take. */
  async details(userId: string, accountId: string | undefined, lang: Lang) {
    const account = (await this.guard(userId, accountId, 'details'))!;
    const parentTypes = await this.typesFor(account.parentId);
    const own = account.types
      .filter((link) => link.mainType)
      .flatMap((link) => (link.accountTypeTree ? [link.accountTypeTree] : []));
    const merged = [...own];
    for (const type of parentTypes) {
      if (!merged.some((known) => known.id === type.id)) merged.push(type);
    }
    return {
      id: account.id,
      name_ar: account.nameAr,
      name_en: account.nameEn,
      description_ar: account.descriptionAr,
      description_en: account.descriptionEn,
      code: account.code,
      can_receive_and_pay: flag(account.canReceiveAndPay),
      account_type_trees: merged.map((type) => ({
        id: type.id,
        name: nameOf(type, lang),
        main_type: own.some((known) => known.id === type.id),
      })),
    };
  }

  async archived(userId: string) {
    const rows = await this.prisma.accountTree.findMany({
      where: { userId, deletedAt: { not: null } },
      orderBy: { deletedAt: 'desc' },
    });
    return rows.map((row) =>
      presentRow(row, {
        hidden: ['createdAt', 'updatedAt', 'deletedAt'],
      }),
    );
  }

  // ---- writing -----------------------------------------------------------

  async add(userId: string, dto: AddAccountDto, lang: Lang) {
    const parent = await this.checkNewAccount(userId, dto);
    const nature = parent
      ? parent.accountNature
      : await this.rootNature(dto.account_type_id);
    await this.prisma.$transaction(async (tx) => {
      await tx.accountTree.create({
        data: {
          userId,
          parentId: parent?.id ?? null,
          position: parent ? parent.position + 1 : 1,
          accountNature: nature,
          nameEn: dto.name_en,
          nameAr: dto.name_ar,
          code: dto.code,
          descriptionEn: dto.description_en ?? null,
          descriptionAr: dto.description_ar ?? null,
          canReceiveAndPay: dto.can_receive_and_pay,
          options: {
            add: !dto.can_receive_and_pay,
            edit: true,
            view: true,
            move: true,
            delete: true,
          },
          types: {
            create: { accountTypeTreeId: dto.account_type_id, mainType: true },
          },
        },
      });
      if (parent?.userId) await this.lockParent(tx, parent.id);
    });
    return this.index(userId, lang);
  }

  /** The old `AccountTree::created` hook, for the business' own parents only. */
  private async lockParent(tx: Db, parentId: string) {
    const parent = await tx.accountTree.findUniqueOrThrow({
      where: { id: parentId },
    });
    const children = await tx.accountTree.count({
      where: { parentId, deletedAt: null },
    });
    const options = { ...optionsOf(parent), delete: false };
    if (children >= MAX_CHILDREN) options.add = false;
    await tx.accountTree.update({ where: { id: parentId }, data: { options } });
  }

  /** The old `AddRequest` rules that need the tree; returns the parent account. */
  private async checkNewAccount(userId: string, dto: AddAccountDto) {
    const issues: Record<string, string> = {};
    let parent: Account | null = null;

    if (dto.main_account_id) {
      parent = await this.findVisible(userId, dto.main_account_id);
      if (!parent) {
        issues.main_account_id = 'The selected main account ID is invalid.';
      } else {
        const reasons: string[] = [];
        if (optionsOf(parent).add === false) {
          reasons.push('the addition option is disabled for this account');
        }
        if ((await this.ownChildren(parent.id, userId)) >= MAX_CHILDREN) {
          reasons.push('it has exceeded the maximum limit of 99 branches');
        }
        if (reasons.length) {
          issues.main_account_id = `Cannot create a new branch for this account because ${reasons.join(' and ')}.`;
        }
      }
    }
    if (!(await this.typeAllowed(dto.account_type_id, dto.main_account_id))) {
      issues.account_type_id = 'The selected account type ID is invalid.';
    }
    const codeProblem = await this.codeProblem(
      userId,
      dto.code,
      dto.main_account_id ?? null,
      null,
    );
    if (codeProblem) issues.code = codeProblem;

    if (Object.keys(issues).length) {
      const [first] = Object.entries(issues);
      throw Object.keys(issues).length === 1
        ? customFailure(first[0], first[1])
        : this.manyFailures(issues);
    }
    return parent;
  }

  private manyFailures(issues: Record<string, string>) {
    const [first, ...rest] = Object.entries(issues);
    const error = customFailure(first[0], first[1]);
    error.issues.push(
      ...rest.map(([path, fallback]) => ({
        path,
        rule: 'custom',
        args: {},
        fallback,
      })),
    );
    return error;
  }

  private async typeAllowed(typeId: string, parentId?: string | null) {
    if (!isUuid(typeId)) return false;
    if (parentId && isUuid(parentId)) {
      const parent = await this.findAccount(parentId);
      if (parent) {
        return (
          (await this.prisma.accountTreeType.count({
            where: { accountTreeId: parent.id, accountTypeTreeId: typeId },
          })) > 0
        );
      }
    }
    return (
      (await this.prisma.accountTypeTree.count({ where: { id: typeId } })) > 0
    );
  }

  private async rootNature(typeId: string): Promise<'debit' | 'credit'> {
    const type = await this.prisma.accountTypeTree.findUnique({
      where: { id: typeId },
    });
    return (type && ROOT_NATURE[type.nameEn]) || 'debit';
  }

  /** Reason a code cannot be used (old `ValidCodeFormat`), or null. */
  private async codeProblem(
    userId: string,
    code: string,
    parentId: string | null,
    selfId: string | null,
  ): Promise<string | null> {
    const parent =
      parentId && isUuid(parentId) ? await this.findAccount(parentId) : null;
    const taken = await this.prisma.accountTree.findMany({
      where: {
        AND: [this.visible(userId), selfId ? { id: { not: selfId } } : {}],
      },
      select: { code: true, parentId: true },
    });
    const siblings = taken.filter(
      (row) => row.parentId === (parent?.id ?? null),
    );
    const parentCode = parent?.code ?? null;
    if (
      isValidNewCode(
        code,
        parentCode,
        taken.map((row) => row.code),
      )
    ) {
      return null;
    }
    return invalidCodeMessage(
      parent?.code ?? null,
      siblings.map((row) => row.code),
    );
  }

  async update(
    userId: string,
    accountId: string,
    dto: UpdateAccountDto,
    lang: Lang,
  ) {
    const account = await this.ownedForUpdate(userId, accountId);
    if (dto.account_type_id) await this.assertTypeExists(dto.account_type_id);
    if (dto.code !== undefined)
      await this.assertCode(userId, account, dto.code);
    await this.prisma.$transaction(async (tx) => {
      await tx.accountTree.update({
        where: { id: account.id },
        data: {
          ...(dto.name_ar !== undefined && { nameAr: dto.name_ar }),
          ...(dto.name_en !== undefined && { nameEn: dto.name_en }),
          ...(dto.code !== undefined && { code: dto.code }),
          ...(dto.description_ar !== undefined && {
            descriptionAr: dto.description_ar,
          }),
          ...(dto.description_en !== undefined && {
            descriptionEn: dto.description_en,
          }),
          ...(dto.can_receive_and_pay !== undefined && {
            canReceiveAndPay: dto.can_receive_and_pay,
          }),
        },
      });
      if (dto.account_type_id) {
        await this.setMainType(tx, account.id, dto.account_type_id);
      }
    });
    return this.index(userId, lang);
  }

  /** The old `UpdateRequest` account checks. */
  private async ownedForUpdate(userId: string, accountId: string) {
    const account = isUuid(accountId)
      ? await this.findAccount(accountId)
      : null;
    if (!account) {
      throw customFailure('account_id', 'The selected account ID is invalid.');
    }
    if (account.userId !== userId) {
      throw customFailure(
        'account_id',
        'The selected account does not belong to the authenticated user.',
      );
    }
    if (optionsOf(account).edit === false) {
      throw customFailure(
        'account_id',
        'Cannot modify the account because the update option is disabled for this account.',
      );
    }
    return account;
  }

  private async assertCode(userId: string, account: Account, code: string) {
    const problem = await this.codeProblem(
      userId,
      code,
      account.parentId,
      account.id,
    );
    if (problem) throw customFailure('code', problem);
  }

  private async assertTypeExists(typeId: string) {
    const found = isUuid(typeId)
      ? await this.prisma.accountTypeTree.count({ where: { id: typeId } })
      : 0;
    if (!found) throw ruleFailure('account_type_id', 'exists');
  }

  /** Eloquent `sync`: the account ends with this one type, marked main. */
  private async setMainType(tx: Db, accountId: string, typeId: string) {
    await tx.accountTreeType.deleteMany({
      where: { accountTreeId: accountId },
    });
    await tx.accountTreeType.create({
      data: {
        accountTreeId: accountId,
        accountTypeTreeId: typeId,
        mainType: true,
      },
    });
  }

  async delete(userId: string, accountId: string | undefined, lang: Lang) {
    const account = (await this.guard(userId, accountId, 'delete'))!;
    await this.prisma.$transaction(async (tx) => {
      await tx.accountTree.update({
        where: { id: account.id },
        data: { deletedAt: new Date() },
      });
      // Old `deleted` hook: a business parent without own children can be deleted again.
      const parent = account.parentId
        ? await tx.accountTree.findFirst({
            where: { id: account.parentId, deletedAt: null },
          })
        : null;
      if (parent?.userId) {
        const left = await tx.accountTree.count({
          where: { parentId: parent.id, userId, deletedAt: null },
        });
        if (left === 0) {
          await tx.accountTree.update({
            where: { id: parent.id },
            data: { options: { ...optionsOf(parent), delete: true } },
          });
        }
      }
    });
    return this.index(userId, lang);
  }

  // ---- moving ------------------------------------------------------------

  async moveRequiredData(
    userId: string,
    accountId: string | undefined,
    lang: Lang,
  ) {
    const account = (await this.guard(userId, accountId, 'move'))!;
    const rows = await this.prisma.accountTree.findMany({
      where: {
        AND: [this.visible(userId), { id: { not: account.id } }],
        parentId: { not: null },
      },
      include: WITH_TYPES,
    });
    return sortByCode(rows).map((row) => {
      const types = row.types.map((link) => link);
      const shown =
        types.length > 1 ? types.filter((link) => !link.mainType) : types;
      return {
        id: row.id,
        name: nameOf(row, lang),
        position: row.position,
        code: row.code,
        account_type_trees: shown.flatMap((link) =>
          link.accountTypeTree
            ? [
                {
                  id: link.accountTypeTree.id,
                  name: nameOf(link.accountTypeTree, lang),
                },
              ]
            : [],
        ),
      };
    });
  }

  async move(userId: string, dto: MoveAccountDto, lang: Lang) {
    const { account, parent } = await this.checkMove(userId, dto);
    const all = await this.prisma.accountTree.findMany({
      where: this.visible(userId),
      select: {
        id: true,
        parentId: true,
        code: true,
        position: true,
        balance: true,
        userId: true,
      },
    });
    const branch = this.branchOf(account.id, all);
    if (branch.some((row) => row.id === parent.id)) {
      // An account cannot be moved under itself or one of its own children.
      throw customFailure(
        'account_parent_id',
        'The selected account parent ID is invalid.',
      );
    }
    const newCode = await this.nextCodeUnder(userId, parent);
    const levelShift = parent.position + 1 - account.position;

    await this.prisma.$transaction(async (tx) => {
      for (const row of branch) {
        await tx.accountTree.update({
          where: { id: row.id },
          data: {
            code: row.code.replace(account.code, newCode),
            position: row.position + levelShift,
            accountNature: parent.accountNature,
            ...(row.id === account.id && { parentId: parent.id }),
          },
        });
        await this.setMainType(tx, row.id, dto.account_type_id);
      }
      await this.shiftBalances(
        tx,
        parent.id,
        account.parentId,
        account.balance,
        all,
      );
    });
    return this.index(userId, lang);
  }

  /** The old `MoveRequest` rules. */
  private async checkMove(userId: string, dto: MoveAccountDto) {
    const parent = isUuid(dto.account_parent_id)
      ? await this.findVisible(userId, dto.account_parent_id)
      : null;
    if (!parent) {
      throw customFailure(
        'account_parent_id',
        'The selected account parent ID is invalid.',
      );
    }
    if ((await this.ownChildren(parent.id, userId)) >= MAX_CHILDREN) {
      throw customFailure(
        'account_parent_id',
        'The account cannot have more than 99 sub-accounts.',
      );
    }
    const account = isUuid(dto.account_id)
      ? await this.findVisible(userId, dto.account_id)
      : null;
    if (!account) {
      throw customFailure('account_id', 'The selected account ID is invalid.');
    }
    if (optionsOf(account).move === false) {
      throw customFailure(
        'account_id',
        'Cannot move the account because the move option is disabled for this account.',
      );
    }
    await this.assertTypeExists(dto.account_type_id);
    const typeOk = await this.prisma.accountTreeType.count({
      where: {
        accountTreeId: parent.id,
        accountTypeTreeId: dto.account_type_id,
      },
    });
    if (!typeOk) {
      throw customFailure(
        'account_type_id',
        'The specified account type does not belong to the account.',
      );
    }
    return { account, parent };
  }

  private branchOf<T extends { id: string; parentId: string | null }>(
    rootId: string,
    all: readonly (T & { code: string; position: number })[],
  ) {
    const result: (T & { code: string; position: number })[] = [];
    const visit = (id: string) => {
      const row = all.find((candidate) => candidate.id === id);
      if (!row) return;
      result.push(row);
      all.filter((child) => child.parentId === id).forEach((c) => visit(c.id));
    };
    visit(rootId);
    return result;
  }

  private async nextCodeUnder(userId: string, parent: Account) {
    const children = await this.prisma.accountTree.findMany({
      where: { AND: [this.visible(userId), { parentId: parent.id }] },
      select: { code: true },
    });
    return nextChildCode(
      parent.code,
      children.map((child) => child.code),
    );
  }

  /** The moved balance leaves the old parent chain and joins the new one (business accounts only). */
  private async shiftBalances(
    tx: Db,
    newParentId: string,
    oldParentId: string | null,
    amount: Prisma.Decimal,
    all: readonly {
      id: string;
      parentId: string | null;
      userId: string | null;
      balance: Prisma.Decimal;
    }[],
  ) {
    const walk = async (startId: string | null, sign: 1 | -1) => {
      let current = all.find((row) => row.id === startId);
      while (current?.userId) {
        await tx.accountTree.update({
          where: { id: current.id },
          data: {
            balance: money(current.balance).plus(money(amount).times(sign)),
          },
        });
        current = all.find((row) => row.id === current?.parentId);
      }
    };
    await walk(newParentId, 1);
    await walk(oldParentId, -1);
  }

  // ---- quick edits -------------------------------------------------------

  async updateSpeedName(
    userId: string,
    accountId: string,
    data: { name?: string; code?: string },
    lang: Lang,
  ) {
    const account = await this.ownAccount(userId, accountId);
    if (data.name !== undefined) assertLanguage('name', data.name, lang);
    if (data.code !== undefined)
      await this.assertCode(userId, account, data.code);
    await this.prisma.accountTree.update({
      where: { id: account.id },
      data: {
        ...(data.name !== undefined &&
          (lang === 'ar' ? { nameAr: data.name } : { nameEn: data.name })),
        ...(data.code !== undefined && { code: data.code }),
      },
    });
    return this.index(userId, lang);
  }

  async speedType(userId: string, accountId: string, lang: Lang) {
    const account = await this.ownAccount(userId, accountId);
    const types = await this.typesFor(account.parentId, true);
    return types.map((type) => ({ id: type.id, name: nameOf(type, lang) }));
  }

  async updateSpeedType(
    userId: string,
    accountId: string,
    typeId: string | undefined,
    lang: Lang,
  ) {
    const account = await this.ownAccount(userId, accountId);
    if (typeId) {
      await this.assertTypeExists(typeId);
      await this.prisma.$transaction((tx) =>
        this.setMainType(tx, account.id, typeId),
      );
    }
    return this.index(userId, lang);
  }

  async updateSpeedDescription(
    userId: string,
    accountId: string,
    description: string | undefined,
    lang: Lang,
  ) {
    const account = await this.ownAccount(userId, accountId);
    if (description !== undefined)
      assertLanguage('description', description, lang);
    await this.prisma.accountTree.update({
      where: { id: account.id },
      data:
        description === undefined
          ? {}
          : lang === 'ar'
            ? { descriptionAr: description }
            : { descriptionEn: description },
    });
    return this.index(userId, lang);
  }

  /** Old `UpdateSpeedRequest`: the account exists and belongs to the business. */
  private async ownAccount(userId: string, accountId: string) {
    const account = isUuid(accountId)
      ? await this.prisma.accountTree.findFirst({
          where: { id: accountId, deletedAt: null },
          include: WITH_TYPES,
        })
      : null;
    if (!account) throw ruleFailure('account_id', 'exists');
    if (account.userId !== userId) {
      throw customFailure(
        'account_id',
        'The account does not belong to the authenticated user.',
      );
    }
    return account;
  }

  // ---- shared lookups ----------------------------------------------------

  private findAccount(id: string): Promise<Account | null> {
    return this.prisma.accountTree.findFirst({
      where: { id, deletedAt: null },
      include: WITH_TYPES,
    });
  }

  private findVisible(userId: string, id: string): Promise<Account | null> {
    return isUuid(id)
      ? this.prisma.accountTree.findFirst({
          where: { AND: [{ id }, this.visible(userId)] },
          include: WITH_TYPES,
        })
      : Promise.resolve(null);
  }

  private ownChildren(parentId: string, userId: string): Promise<number> {
    return this.prisma.accountTree.count({
      where: { parentId, userId, deletedAt: null },
    });
  }

  /**
   * Types a child of `accountId` may have: the main type, or the other types when the account has some
   * (`speed` picks the opposite rule: used by the quick type edit). Root: main types of shared roots.
   */
  private async typesFor(accountId: string | null, speed = false) {
    const links = await this.prisma.accountTreeType.findMany({
      where: accountId
        ? { accountTreeId: accountId }
        : { accountTree: { parentId: null, userId: null }, mainType: true },
      include: { accountTypeTree: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    let wanted = links;
    if (accountId) {
      const hasOther = links.some((link) => !link.mainType);
      const main = speed ? (links.length > 1 ? false : true) : !hasOther;
      wanted = links.filter((link) => link.mainType === main);
    }
    const seen = new Set<string>();
    return wanted
      .flatMap((link) => (link.accountTypeTree ? [link.accountTypeTree] : []))
      .filter((type) => !seen.has(type.id) && seen.add(type.id));
  }

  private async generateCode(userId: string, account: Account | null) {
    const rows = await this.prisma.accountTree.findMany({
      where: {
        AND: [
          this.visible(userId),
          account ? { parentId: account.id } : { parentId: null },
        ],
      },
      select: { code: true },
    });
    const codes = rows.map((row) => row.code);
    return account ? nextChildCode(account.code, codes) : nextRootCode(codes);
  }

  /** The old `HaveAccountRequest`: route checks for the account id, in the old order. */
  private async guard(
    userId: string,
    accountId: string | undefined,
    mode: Mode,
  ): Promise<Account | null> {
    if (!accountId) {
      if (mode === 'info') return null;
      throw requiredFailure('account_id');
    }
    const account = isUuid(accountId)
      ? await this.findAccount(accountId)
      : null;
    if (account) {
      const options = optionsOf(account);
      const refusal = await this.refusal(account, options, userId, mode);
      if (refusal) throw customFailure('account_id', refusal);
    }
    if (!account) throw ruleFailure('account_id', 'exists');
    if (account.userId !== null && account.userId !== userId) {
      throw customFailure(
        'account_id',
        'The attribute does not belong to the authenticated user',
      );
    }
    return account;
  }

  private async refusal(
    account: Account,
    options: Partial<AccountOptions>,
    userId: string,
    mode: Mode,
  ): Promise<string | null> {
    switch (mode) {
      case 'info':
        if (options.add === false) {
          return 'Cannot add a new child account because the add option is not available for this account.';
        }
        return (await this.ownChildren(account.id, userId)) >= MAX_CHILDREN
          ? 'Cannot add a new child account because the maximum limit of 99 child accounts has been reached.'
          : null;
      case 'show':
        return options.view === false
          ? 'Cannot display the account information because the view option is not available for this account.'
          : null;
      case 'details':
        return options.edit === false
          ? 'Cannot update the account because the edit option is disabled for this account.'
          : null;
      case 'delete':
        if (
          (await this.prisma.accountTree.count({
            where: { parentId: account.id, deletedAt: null },
          })) > 0
        ) {
          return 'Cannot delete the account because it has child accounts.';
        }
        return options.delete === false
          ? 'Cannot delete the account because the delete option is not available for this account.'
          : null;
      case 'move':
        if (account.position <= 2) {
          return `Cannot move the account because it belongs to level ${account.position}. Accounts at level 1 and 2 cannot be moved.`;
        }
        return options.move === false
          ? 'Cannot move the account because the move option is disabled for this account.'
          : null;
    }
  }
}

const ARABIC = /\p{Script=Arabic}/u;

/** Old `LanguageSpecificString`: Arabic text for `ar`, no Arabic letters for `en`. */
function assertLanguage(field: string, value: string, lang: Lang): void {
  const ok = lang === 'ar' ? !/[A-Za-z]/.test(value) : !ARABIC.test(value);
  if (!ok) {
    throw customFailure(
      field,
      `The ${field} must contain only letters ${lang === 'ar' ? 'in Arabic' : 'in English'}, along with allowed symbols.`,
    );
  }
}
