import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { amountToWords } from '../../common/words';
import { FILE_STORAGE } from '../../common/storage/file-storage';
import type {
  FileStorage,
  UploadedFile,
} from '../../common/storage/file-storage';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import Decimal from 'decimal.js';
import { money } from '../../common/money';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountLookup } from '../common/account-lookup';
import { Db, inTransaction } from '../common/db';
import { customFailure } from '../common/failures';
import { presentRow } from '../common/present';
import { toDateOnly } from '../common/validators';
import { StoreBondDto, UpdateBondDto } from './dto/bond.dto';
import { JournalPostingService } from '../posting/journal-posting.service';
import { JOURNAL_SOURCE } from '../posting/source-types';
import { BUSINESS_TENANT_TYPE, SUPPLIER_TYPE } from './bond-destinations';

const FILE_FOLDER = 'files/ERP/FinancialBond';
const BOND_DATES = { dates: ['date'] } as const;
const DESTINATION_BY_MODEL: Record<string, string> = {
  suppliers: SUPPLIER_TYPE,
  clients: BUSINESS_TENANT_TYPE,
};

export interface BondOptions {
  /** Bill payments post their own entry; their voucher must not add a second one. */
  post?: boolean;
}

/** Receipt (`catch`) and payment (`exchange`) vouchers. */
@Injectable()
export class FinancialBondsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountLookup,
    private readonly posting: JournalPostingService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  /** `bondModel` is the old `bond_model` filter (suppliers or clients); the old query failed on it. */
  async index(userId: string, page: PageRequest, bondModel?: string) {
    const destinationType = DESTINATION_BY_MODEL[bondModel ?? ''];
    const where: Prisma.FinancialBondWhereInput = {
      userId,
      deletedAt: null,
      ...(destinationType && { destinationType }),
    };
    const result = await paginateOrAll(
      (skip, take) =>
        this.prisma.financialBond.findMany({
          where,
          include: { accountTree: true },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        }),
      () => this.prisma.financialBond.count({ where }),
      page,
    );
    return Array.isArray(result)
      ? result.map((row) => this.withAccount(row))
      : { ...result, data: result.data.map((row) => this.withAccount(row)) };
  }

  /** The old show returned an empty `data` for an unknown id. */
  async show(userId: string, id: string) {
    const bond = isUuid(id)
      ? await this.prisma.financialBond.findFirst({
          where: { id, userId, deletedAt: null },
        })
      : null;
    return bond && presentRow(bond, BOND_DATES);
  }

  async store(
    userId: string,
    dto: StoreBondDto,
    file?: UploadedFile,
    options: BondOptions = {},
    tx?: Db,
  ) {
    await this.accounts.assertUsable(userId, [
      { id: dto.account_tree_id, path: 'account_tree_id' },
    ]);
    const destination = await this.destinationOf(userId, dto);
    const path = file && (await this.storage.save(file, FILE_FOLDER));
    try {
      const bond = await inTransaction(this.prisma, tx, async (db) => {
        const created = await db.financialBond.create({
          data: {
            userId,
            accountTreeId: dto.account_tree_id,
            bondType: dto.bond_type,
            description: dto.description ?? null,
            transferReference: dto.transfer_reference ?? null,
            date: toDateOnly(dto.date),
            amount: dto.amount.toString(),
            amountWord: amountToWords(dto.amount),
            file: path ?? null,
            ...destination,
          },
        });
        if (options.post !== false) await this.post(created, db);
        return created;
      });
      return presentRow(bond, BOND_DATES);
    } catch (error) {
      if (path) await this.storage.delete(path);
      throw error;
    }
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateBondDto,
    file?: UploadedFile,
  ) {
    const current = await this.owned(userId, id, () =>
      ruleFailure('id', 'exists'),
    );
    if (dto.account_tree_id) {
      await this.accounts.assertUsable(userId, [
        { id: dto.account_tree_id, path: 'account_tree_id' },
      ]);
    }
    const path = file && (await this.storage.save(file, FILE_FOLDER));
    try {
      const bond = await this.prisma.$transaction(async (tx) => {
        if (dto.amount != null) {
          await this.moveInvoicePayment(
            tx,
            current,
            money(dto.amount).minus(money(current.amount)),
          );
        }
        const updated = await tx.financialBond.update({
          where: { id },
          data: {
            ...(dto.account_tree_id && { accountTreeId: dto.account_tree_id }),
            ...(dto.description !== undefined && {
              description: dto.description,
            }),
            ...(dto.transfer_reference !== undefined && {
              transferReference: dto.transfer_reference,
            }),
            ...(dto.date && { date: toDateOnly(dto.date) }),
            ...(dto.amount != null && {
              amount: dto.amount.toString(),
              amountWord: amountToWords(dto.amount),
            }),
            ...(path && { file: path }),
          },
        });
        await this.post(updated, tx);
        return updated;
      });
      if (path && current.file) await this.storage.delete(current.file);
      return presentRow(bond, BOND_DATES);
    } catch (error) {
      if (path) await this.storage.delete(path);
      throw error;
    }
  }

  async delete(userId: string, id: string): Promise<void> {
    const bond = await this.owned(
      userId,
      id,
      () => new NotFoundException('accounting.not_found'),
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.financialBond.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      await this.posting.removeEntry(JOURNAL_SOURCE.FINANCIAL_BOND, id, tx);
      // A receipt voucher of a sales invoice payment gives its amount back to the invoice.
      await this.moveInvoicePayment(tx, bond, money(bond.amount).negated());
    });
    if (bond.file) await this.storage.delete(bond.file);
  }

  /**
   * Keeps a sales invoice in step with the receipt voucher that paid it (the e-invoice "record a
   * payment"): `delta` more paid (a negative one gives the amount back). The balance can never
   * go below 0; the status follows the paid part.
   */
  private async moveInvoicePayment(
    db: Db,
    bond: Prisma.FinancialBondGetPayload<object>,
    delta: Decimal,
  ): Promise<void> {
    const invoiceId = bond.electronicInvoiceId;
    if (!invoiceId || bond.bondType !== 'catch' || delta.isZero()) return;
    await db.$queryRaw`SELECT id FROM electronic_invoices WHERE id = ${invoiceId}::uuid FOR UPDATE`;
    const invoice = await db.electronicInvoice.findUnique({
      where: { id: invoiceId },
    });
    if (!invoice) return;
    const remaining = invoice.remainingBalance.minus(delta);
    if (remaining.lt(0)) {
      throw new ValidationFailedException([
        {
          path: 'amount',
          rule: 'custom',
          args: {},
          fallback:
            'The amount cannot exceed the remaining balance of the invoice.',
        },
      ]);
    }
    const paid = Decimal.max(invoice.partialPayment.plus(delta), 0);
    await db.electronicInvoice.update({
      where: { id: invoiceId },
      data: {
        partialPayment: paid,
        remainingBalance: remaining,
        status: remaining.isZero()
          ? 'paid'
          : paid.gt(0)
            ? 'partiallyPaid'
            : 'unpaid',
      },
    });
  }

  private post(bond: Prisma.FinancialBondGetPayload<object>, db: Db) {
    return this.posting.postFinancialBond(
      {
        userId: bond.userId!,
        sourceId: bond.id,
        date: bond.date ?? new Date(),
        description: bond.description,
        bondType: bond.bondType ?? 'catch',
        accountTreeId: bond.accountTreeId,
        amount: bond.amount,
      },
      db,
    );
  }

  /** Old `UserOwnsModel` rules of the update. */
  private async owned(userId: string, id: string, missing: () => Error) {
    const bond = isUuid(id)
      ? await this.prisma.financialBond.findFirst({
          where: { id, deletedAt: null },
        })
      : null;
    if (!bond) throw missing();
    if (bond.userId !== userId) {
      throw customFailure(
        'id',
        'The selected record does not belong to the authenticated user.',
      );
    }
    return bond;
  }

  /** The customer (receipt) or supplier (payment) the voucher is for, and whose it must be. */
  private async destinationOf(userId: string, dto: StoreBondDto) {
    if (!dto.destination_id) {
      return { destinationName: dto.destination_name ?? null };
    }
    const id = isUuid(dto.destination_id) ? dto.destination_id : null;
    if (dto.bond_type === 'catch') {
      const client =
        id &&
        (await this.prisma.businessTenant.findFirst({ where: { id, userId } }));
      if (!client)
        throw new BadRequestException('accounting.client_not_for_you');
      return {
        destinationId: client.id,
        destinationType: BUSINESS_TENANT_TYPE,
        destinationName: client.username,
      };
    }
    const supplier =
      id && (await this.prisma.supplier.findFirst({ where: { id, userId } }));
    if (!supplier)
      throw new BadRequestException('accounting.supplier_not_for_you');
    return {
      destinationId: supplier.id,
      destinationType: SUPPLIER_TYPE,
      destinationName: supplier.name,
    };
  }

  private withAccount(
    row: Prisma.FinancialBondGetPayload<{ include: { accountTree: true } }>,
  ) {
    const { accountTree, ...bond } = row;
    return {
      ...presentRow(bond, BOND_DATES),
      account_tree:
        accountTree &&
        presentRow(accountTree, {
          hidden: ['createdAt', 'updatedAt', 'deletedAt'],
        }),
    };
  }
}
