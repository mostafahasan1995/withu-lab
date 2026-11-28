import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { FILE_STORAGE } from '../../common/storage/file-storage';
import type {
  FileStorage,
  UploadedFile,
} from '../../common/storage/file-storage';
import {
  Paginated,
  PageRequest,
  paginateOrAll,
} from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountLookup } from '../common/account-lookup';
import { trimmedMoney } from '../common/decimal-format';
import { ListQuery, listWhere } from '../common/list-query';
import { presentRow } from '../common/present';
import { assertUpload } from '../common/uploads';
import { toDateOnly } from '../common/validators';
import { JournalsEasyDto } from './dto/journals-easy.dto';
import {
  EASY_JOURNAL_ACCOUNT_TYPES,
  EASY_JOURNAL_TYPES,
  EasyJournalType,
} from './easy-journal-types';

const FILE_FOLDER = 'files/ERP/COA/JournalsEasyService';
const FILE_RULES = {
  mimes: [
    'jpg',
    'png',
    'gif',
    'webp',
    'pdf',
    'doc',
    'docx',
    'xls',
    'xlsx',
    'txt',
  ],
  maxKb: 6144,
};

/** Columns a client may filter, search and sort by (API name -> Prisma field). */
const COLUMNS = new Map([
  ['id', 'id'],
  ['unique_id', 'uniqueId'],
  ['type', 'type'],
  ['date', 'date'],
  ['month', 'month'],
  ['day', 'day'],
  ['year', 'year'],
  ['amount', 'amount'],
  ['description', 'description'],
  ['from_account', 'fromAccountId'],
  ['to_account', 'toAccountId'],
  ['created_at', 'createdAt'],
]);

const ACCOUNT_REF = {
  select: { id: true, nameAr: true, nameEn: true, parentId: true },
};
type EasyRow = Prisma.JournalsEasyGetPayload<{
  include: { fromAccount: typeof ACCOUNT_REF; toAccount: typeof ACCOUNT_REF };
}>;
type AccountRef = EasyRow['fromAccount'];

@Injectable()
export class JournalsEasyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountLookup,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  types(): readonly string[] {
    return EASY_JOURNAL_TYPES;
  }

  async index(
    userId: string,
    query: ListQuery,
    page: PageRequest,
    lang: string,
  ): Promise<Paginated<Record<string, unknown>> | Record<string, unknown>[]> {
    const where: Prisma.JournalsEasyWhereInput = {
      ownerId: userId,
      deletedAt: null,
      AND: listWhere(query, COLUMNS) as Prisma.JournalsEasyWhereInput[],
    };
    const orderField = COLUMNS.get(query.orderBy ?? '') ?? 'createdAt';
    const result = await paginateOrAll(
      (skip, take) =>
        this.prisma.journalsEasy.findMany({
          where,
          include: { fromAccount: ACCOUNT_REF, toAccount: ACCOUNT_REF },
          orderBy: [
            { [orderField]: query.orderDirection ?? 'desc' },
            { id: 'asc' },
          ],
          skip,
          take,
        }),
      () => this.prisma.journalsEasy.count({ where }),
      { ...page, perPage: query.per_page ?? page.perPage },
    );
    const present = (row: EasyRow) => this.present(row, lang);
    return Array.isArray(result)
      ? result.map(present)
      : { ...result, data: result.data.map(present) };
  }

  async create(userId: string, dto: JournalsEasyDto, file?: UploadedFile) {
    assertUpload(file, 'file', FILE_RULES);
    await this.assertAccounts(userId, dto);
    const path = file && (await this.storage.save(file, FILE_FOLDER));
    const row = await this.prisma.journalsEasy.create({
      data: { ...this.fields(dto), ownerId: userId, file: path ?? null },
    });
    return this.raw(row);
  }

  async update(
    userId: string,
    id: string,
    dto: JournalsEasyDto,
    file?: UploadedFile,
  ) {
    const current = isUuid(id)
      ? await this.prisma.journalsEasy.findFirst({
          where: { id, ownerId: userId, deletedAt: null },
        })
      : null;
    if (!current) throw new NotFoundException('accounting.not_found');
    assertUpload(file, 'file', FILE_RULES);
    await this.assertAccounts(userId, dto);
    const path = file && (await this.storage.save(file, FILE_FOLDER));
    const row = await this.prisma.journalsEasy.update({
      where: { id },
      data: { ...this.fields(dto), ...(path && { file: path }) },
    });
    if (path && current.file) await this.storage.delete(current.file);
    return this.raw(row);
  }

  /** Accounts that fit the type, each with its children (same list for both sides, as before). */
  async accountsByType(userId: string, type: string, lang: string) {
    const typeIds = EASY_JOURNAL_ACCOUNT_TYPES[type as EasyJournalType];
    if (!typeIds) throw new NotFoundException('accounting.not_found');
    const mine = { OR: [{ userId }, { userId: null }], deletedAt: null };
    const rows = await this.prisma.accountTree.findMany({
      where: {
        ...mine,
        types: { some: { accountTypeTreeId: { in: typeIds } } },
      },
      select: {
        id: true,
        nameAr: true,
        nameEn: true,
        parentId: true,
        children: {
          where: mine,
          select: { id: true, nameAr: true, nameEn: true, parentId: true },
        },
      },
    });
    const list = rows.map((row) => ({
      ...this.ref(row, lang),
      children: row.children.map((child) => this.ref(child, lang)),
    }));
    return { from: list, to: list };
  }

  private fields(dto: JournalsEasyDto) {
    const date = toDateOnly(dto.date);
    const [year, month, day] = date.toISOString().slice(0, 10).split('-');
    return {
      date,
      year,
      month,
      day,
      type: dto.type,
      amount: dto.amount.toString(),
      description: dto.description ?? null,
      fromAccountId: dto.from_account,
      toAccountId: dto.to_account,
    };
  }

  private assertAccounts(userId: string, dto: JournalsEasyDto) {
    return this.accounts.assertUsable(userId, [
      { id: dto.from_account, path: 'from_account' },
      { id: dto.to_account, path: 'to_account' },
    ]);
  }

  private ref(
    account: NonNullable<AccountRef>,
    lang: string,
  ): { id: string; name: string; parent_id: string | null } {
    return {
      id: account.id,
      name: lang === 'en' ? account.nameEn : account.nameAr,
      parent_id: account.parentId,
    };
  }

  private raw(row: Prisma.JournalsEasyGetPayload<object>) {
    return {
      ...presentRow(row, {
        hidden: ['deletedAt'],
        dates: ['date'],
        rename: { fromAccountId: 'from_account', toAccountId: 'to_account' },
      }),
      amount: trimmedMoney(row.amount),
    };
  }

  private present(row: EasyRow, lang: string) {
    const { fromAccount, toAccount, ...own } = row;
    return {
      ...this.raw(own),
      from_account: fromAccount && this.ref(fromAccount, lang),
      to_account: toAccount && this.ref(toAccount, lang),
    };
  }
}
