import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { FILE_STORAGE } from '../../common/storage/file-storage';
import type {
  FileStorage,
  UploadedFile,
} from '../../common/storage/file-storage';
import { PageRequest, paginate } from '../../common/pagination/paginate';
import { Prisma } from '../../generated/prisma/client';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountLookup } from '../common/account-lookup';
import { customFailures } from '../common/failures';
import { trimmedMoney } from '../common/decimal-format';
import { assertUpload } from '../common/uploads';
import { formatDateOnly, toDateOnly } from '../common/validators';
import { StoreJournalDto, UpdateJournalDto } from './dto/journal.dto';
import { JournalLineInput } from './journal-balance';
import { JournalLedger } from './journal-ledger';

const FILE_FOLDER = 'files/Journal';
const FILE_RULES = {
  mimes: [
    'jpeg',
    'png',
    'jpg',
    'gif',
    'webp',
    'pdf',
    'doc',
    'docx',
    'xls',
    'xlsx',
  ],
  maxKb: 2048,
};
export const DEFAULT_JOURNAL_PAGE_SIZE = 50;
export const PARENT_ACCOUNT =
  'The selected account has sub-accounts; choose one of its sub-accounts.';

const toLines = (dto: StoreJournalDto | UpdateJournalDto): JournalLineInput[] =>
  (dto.lines ?? []).map((line) => ({
    accountTreeId: line.account_tree_id,
    debit: line.debit,
    credit: line.credit,
    comment: line.comment,
    costCenterId: line.cost_center_id || null,
  }));

/** Manual entries typed by the owner: not the automatic entries of documents. */
const MANUAL = { type: 'manual', sourceType: null, deletedAt: null } as const;

const contains = (value: string) => ({
  contains: value,
  mode: 'insensitive' as const,
});

/** Search of the manual entries list: the number (`#12` or `12`), the description or a day. */
function searchWhere(search?: string): Prisma.JournalWhereInput {
  if (search === undefined) return {};
  const day = /^\d{4}-\d{2}-\d{2}$/.test(search) ? toDateOnly(search) : null;
  return {
    OR: [
      { uniqueId: contains(search.replace(/^#/, '')) },
      { description: contains(search) },
      ...(day && !Number.isNaN(day.getTime()) ? [{ date: day }] : []),
    ],
  };
}

@Injectable()
export class JournalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: JournalLedger,
    private readonly accounts: AccountLookup,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  /** The old list lost its pagination meta, so only the page's items are returned. */
  async index(userId: string, page: PageRequest, type?: 'manual' | 'easy') {
    const rows = await this.prisma.journal.findMany({
      where: { userId, deletedAt: null, ...(type && { type }) },
      select: {
        id: true,
        uniqueId: true,
        description: true,
        date: true,
        amount: true,
        _count: { select: { lines: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip: (page.page - 1) * page.perPage,
      take: page.perPage,
    });
    return rows.map((row) => ({
      id: row.id,
      unique_id: row.uniqueId,
      description: row.description,
      date: formatDateOnly(row.date),
      amount: trimmedMoney(row.amount),
      lines_count: String(row._count.lines),
    }));
  }

  /**
   * The owner's manual entries (newest first), with the paginator meta and an optional search.
   * Automatic entries of documents (invoices, vouchers) are not listed.
   */
  manualPage(userId: string, page: PageRequest, search?: string) {
    const where: Prisma.JournalWhereInput = {
      userId,
      ...MANUAL,
      ...searchWhere(search),
    };
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.journal.findMany({
            where,
            select: {
              id: true,
              uniqueId: true,
              description: true,
              date: true,
              amount: true,
              file: true,
              _count: { select: { lines: true } },
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            skip,
            take,
          })
        ).map((row) => ({
          id: row.id,
          unique_id: row.uniqueId,
          description: row.description,
          date: formatDateOnly(row.date),
          amount: row.amount.toFixed(2),
          lines_count: row._count.lines,
          file: row.file,
        })),
      () => this.prisma.journal.count({ where }),
      page,
    );
  }

  /** Archives one of the owner's manual entries (the row stays, like a cancelled document entry). */
  async archiveManual(userId: string, id: string): Promise<void> {
    const { count } = isUuid(id)
      ? await this.prisma.journal.updateMany({
          where: { id, userId, ...MANUAL },
          data: { deletedAt: new Date() },
        })
      : { count: 0 };
    if (!count) throw new NotFoundException('accounting.journal_not_found');
  }

  async show(userId: string, id: string, lang: string) {
    if (!isUuid(id)) throw ruleFailure('id', 'exists');
    const journal = await this.prisma.journal.findFirst({
      where: { id, userId, deletedAt: null },
      include: {
        lines: {
          include: { accountTree: true, costCenter: true },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (!journal) throw ruleFailure('id', 'exists');
    const name = lang === 'en' ? 'nameEn' : 'nameAr';
    return {
      id: journal.id,
      unique_id: journal.uniqueId,
      date: formatDateOnly(journal.date),
      amount: trimmedMoney(journal.amount),
      description: journal.description,
      file: journal.file,
      lines: journal.lines.map((line) => ({
        account: { name: line.accountTree[name], code: line.accountTree.code },
        debit: line.debit.toFixed(2),
        credit: line.credit.toFixed(2),
        comment: line.comment,
        cost_center: line.costCenter && {
          id: line.costCenter.id,
          name: line.costCenter.name,
          code: line.costCenter.code,
        },
      })),
    };
  }

  async store(userId: string, dto: StoreJournalDto, file?: UploadedFile) {
    assertUpload(file, 'file', FILE_RULES);
    await this.assertAccounts(userId, dto);
    const path = file && (await this.storage.save(file, FILE_FOLDER));
    try {
      await this.ledger.create({
        userId,
        type: dto.type,
        date: toDateOnly(dto.date),
        description: dto.description,
        file: path,
        lines: toLines(dto),
      });
    } catch (error) {
      if (path) await this.storage.delete(path);
      throw error;
    }
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateJournalDto,
    file?: UploadedFile,
  ) {
    const journal = isUuid(id)
      ? await this.prisma.journal.findFirst({
          where: { id, userId, deletedAt: null },
        })
      : null;
    if (!journal) throw new NotFoundException('accounting.journal_not_found');
    assertUpload(file, 'file', FILE_RULES);
    await this.assertAccounts(userId, dto);
    const path = file && (await this.storage.save(file, FILE_FOLDER));
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.journal.update({
          where: { id },
          data: {
            ...(dto.date && { date: toDateOnly(dto.date) }),
            ...(dto.description !== undefined && {
              description: dto.description,
            }),
            ...(path && { file: path }),
          },
        });
        if (dto.lines?.length) {
          await this.ledger.replaceLines(id, toLines(dto), tx);
        }
      });
    } catch (error) {
      if (path) await this.storage.delete(path);
      throw error;
    }
    if (path && journal.file) await this.storage.delete(journal.file);
  }

  private async assertAccounts(
    userId: string,
    dto: StoreJournalDto | UpdateJournalDto,
  ) {
    await this.accounts.assertUsable(
      userId,
      (dto.lines ?? []).map((line, index) => ({
        id: line.account_tree_id,
        path: `lines.${index}.account_tree_id`,
      })),
    );
    await this.assertLeafAccounts(dto);
    await this.assertCostCenters(userId, dto);
  }

  /** A line posts to a sub (leaf) account only, never to an account that has sub-accounts. */
  private async assertLeafAccounts(dto: StoreJournalDto | UpdateJournalDto) {
    const lines = dto.lines ?? [];
    if (!lines.length) return;
    const parents = await this.prisma.accountTree.findMany({
      where: {
        parentId: { in: lines.map((line) => line.account_tree_id) },
        deletedAt: null,
      },
      select: { parentId: true },
      distinct: ['parentId'],
    });
    const withChildren = new Set(parents.map((row) => row.parentId));
    const bad = lines.flatMap((line, index) =>
      withChildren.has(line.account_tree_id)
        ? [`lines.${index}.account_tree_id`]
        : [],
    );
    if (bad.length) {
      throw customFailures(
        Object.fromEntries(bad.map((path) => [path, PARENT_ACCOUNT])),
      );
    }
  }

  /** A line's cost center must be one of the business' own (not deleted). */
  private async assertCostCenters(
    userId: string,
    dto: StoreJournalDto | UpdateJournalDto,
  ) {
    const refs = (dto.lines ?? []).flatMap((line, index) =>
      line.cost_center_id
        ? [
            {
              id: line.cost_center_id,
              path: `lines.${index}.cost_center_id`,
            },
          ]
        : [],
    );
    if (!refs.length) return;
    const found = await this.prisma.costCenter.findMany({
      where: {
        id: { in: refs.map((ref) => ref.id).filter(isUuid) },
        userId,
        deletedAt: null,
      },
      select: { id: true },
    });
    const ok = new Set(found.map((row) => row.id));
    const bad = refs.filter((ref) => !ok.has(ref.id));
    if (bad.length) {
      throw ruleFailure(
        bad.map((ref) => ref.path),
        'exists',
      );
    }
  }
}
