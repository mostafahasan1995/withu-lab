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

  async index(userId: string, page: PageRequest) {
    const where = { userId, deletedAt: null };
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

  async store(userId: string, dto: StoreBankAccountDto) {
    await this.assertAccounts(dto);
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
    await this.assertAccounts(dto);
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

  /** Old rule `exists:account_trees,id` on both account fields. */
  private async assertAccounts(dto: {
    account_tree_bank?: string | null;
    account_tree_network?: string | null;
  }) {
    for (const field of [
      'account_tree_bank',
      'account_tree_network',
    ] as const) {
      const id = dto[field];
      if (!id) continue;
      const found = await this.prisma.accountTree.findUnique({ where: { id } });
      if (!found) {
        throw failure(field, 'exists', `The selected ${field} is invalid.`);
      }
    }
  }
}
