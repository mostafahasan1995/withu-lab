import { Injectable } from '@nestjs/common';
import { paginate, type PageRequest } from '../common/pagination/paginate';
import { isUuid } from '../common/validation/is-uuid';
import { ValidationFailedException } from '../common/validation/validation-failed.exception';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  StoreBankAccountDto,
  UpdateBankAccountDto,
} from './dto/bank-account.dto';
import { presentBankAccount } from './e-invoice-presenter';

const failure = (path: string, rule: string, fallback: string) =>
  new ValidationFailedException([{ path, rule, args: {}, fallback }]);

/** ERP bank accounts of a business (used as bank and network accounts on invoices). */
@Injectable()
export class BankAccountsService {
  constructor(private readonly prisma: PrismaService) {}

  /** `search`: part of the bank name, account name, account number, IBAN or readable number. */
  async index(userId: string, page: PageRequest, search?: string) {
    const text = search?.trim().replace(/^#/, '').trim();
    const where: Prisma.BankAccountWhereInput = {
      userId,
      deletedAt: null,
      ...(text && {
        OR: (
          [
            'bankName',
            'accountName',
            'accountNumber',
            'ibanNumber',
            'uniqueId',
          ] as const
        ).map((field) => ({
          [field]: { contains: text, mode: 'insensitive' as const },
        })),
      }),
    };
    const result = await paginate(
      (skip, take) =>
        this.prisma.bankAccount.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        }),
      () => this.prisma.bankAccount.count({ where }),
      page,
    );
    return { ...result, data: result.data.map(presentBankAccount) };
  }

  /** One of the business' own accounts; `null` for an unknown, deleted or foreign id. */
  async show(userId: string, id: string) {
    const account = isUuid(id)
      ? await this.prisma.bankAccount.findFirst({
          where: { id, userId, deletedAt: null },
        })
      : null;
    return account ? presentBankAccount(account) : null;
  }

  async store(userId: string, dto: StoreBankAccountDto) {
    await this.assertAccounts(userId, dto);
    const created = await this.prisma.bankAccount.create({
      data: {
        bankName: dto.bank_name,
        accountName: dto.account_name,
        accountNumber: dto.account_number,
        ibanNumber: dto.iban_number,
        accountTreeBank: dto.account_tree_bank || null,
        accountTreeNetwork: dto.account_tree_network || null,
        userId,
      },
    });
    return presentBankAccount(created);
  }

  async update(userId: string, id: string, dto: UpdateBankAccountDto) {
    const account = isUuid(id)
      ? await this.prisma.bankAccount.findFirst({
          where: { id, deletedAt: null },
        })
      : null;
    if (!account) throw failure('id', 'exists', 'The selected id is invalid.');
    if (account.userId !== userId) {
      throw failure(
        'id',
        'custom',
        'The selected record does not belong to the authenticated user.',
      );
    }
    await this.assertAccounts(userId, dto);
    const data: Prisma.BankAccountUncheckedUpdateInput = {};
    if (dto.bank_name !== undefined) data.bankName = dto.bank_name || null;
    if (dto.account_name !== undefined) {
      data.accountName = dto.account_name || null;
    }
    if (dto.account_number !== undefined)
      data.accountNumber = dto.account_number;
    if (dto.iban_number !== undefined) data.ibanNumber = dto.iban_number;
    if (dto.account_tree_bank !== undefined) {
      data.accountTreeBank = dto.account_tree_bank || null;
    }
    if (dto.account_tree_network !== undefined) {
      data.accountTreeNetwork = dto.account_tree_network || null;
    }
    return presentBankAccount(
      await this.prisma.bankAccount.update({ where: { id }, data }),
    );
  }

  /** Deleting an id that is not yours (or does not exist) does nothing, as in the old code. */
  async remove(userId: string, id: string): Promise<void> {
    if (!isUuid(id)) return;
    await this.prisma.bankAccount.updateMany({
      where: { id, userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  }

  /**
   * Old rule `exists:account_trees,id` on both account fields, plus ownership: the account must be
   * one of the business' own chart or of the shared one (no owner), never another business'.
   */
  private async assertAccounts(
    userId: string,
    dto: {
      account_tree_bank?: string | null;
      account_tree_network?: string | null;
    },
  ) {
    for (const field of [
      'account_tree_bank',
      'account_tree_network',
    ] as const) {
      const id = dto[field];
      if (!id) continue;
      const found = await this.prisma.accountTree.findFirst({
        where: { id, deletedAt: null },
        select: { userId: true },
      });
      if (!found || (found.userId !== null && found.userId !== userId)) {
        throw failure(field, 'exists', `The selected ${field} is invalid.`);
      }
    }
  }
}
