import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { FILE_STORAGE } from '../../common/storage/file-storage';
import type {
  FileStorage,
  UploadedFile,
} from '../../common/storage/file-storage';
import { PageRequest } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountLookup } from '../common/account-lookup';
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

const toLines = (dto: StoreJournalDto | UpdateJournalDto): JournalLineInput[] =>
  (dto.lines ?? []).map((line) => ({
    accountTreeId: line.account_tree_id,
    debit: line.debit,
    credit: line.credit,
    comment: line.comment,
  }));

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

  async show(userId: string, id: string, lang: string) {
    if (!isUuid(id)) throw ruleFailure('id', 'exists');
    const journal = await this.prisma.journal.findFirst({
      where: { id, userId, deletedAt: null },
      include: {
        lines: {
          include: { accountTree: true },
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

  private assertAccounts(
    userId: string,
    dto: StoreJournalDto | UpdateJournalDto,
  ) {
    return this.accounts.assertUsable(
      userId,
      (dto.lines ?? []).map((line, index) => ({
        id: line.account_tree_id,
        path: `lines.${index}.account_tree_id`,
      })),
    );
  }
}
