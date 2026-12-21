import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { money, round2 } from '../../common/money';
import { assertImageUpload } from '../../common/validation/uploaded-image';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import {
  apiRow,
  idOrNull,
  missing,
  notOwned,
  toDateOnly,
} from '../../hr/hr-support';
import {
  FILE_STORAGE,
  type StorageAdapter,
  type UploadedFile,
} from '../../infra/storage/storage.types';
import { JournalPostingService } from '../../accounting/posting/journal-posting.service';
import { JOURNAL_SOURCE } from '../../accounting/posting/source-types';
import { Db } from '../../accounting/common/db';
import { PrismaService } from '../../prisma/prisma.service';
import type { Stocking } from '../../generated/prisma/client';
import { StockingDto } from './stocking.dto';
import { stockDifference, stockingAmounts } from './stocking.math';

const FILE_FOLDER = 'images/ERP/Warehouse/Stocking';
const FORMAT = { dates: ['date'] };

/** A counted line as stored in `stockings.products`. */
interface StoredLine {
  product_id: string;
  current_quantity: number;
  actual_quantity: number;
  difference: number;
  price: string;
}

const isTruthy = (value: unknown): boolean =>
  [true, 'true', 1, '1'].includes(value as never);

@Injectable()
export class StockingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posting: JournalPostingService,
    @Inject(FILE_STORAGE) private readonly storage: StorageAdapter,
  ) {}

  list(userId: string, page: PageRequest) {
    const where = { userId };
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.stocking.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip,
            take,
            include: { wareHouse: { select: { name: true } } },
          })
        ).map(({ wareHouse, ...row }) => ({
          ...apiRow(row, FORMAT),
          ware_house_name: wareHouse?.name ?? null,
        })),
      () => this.prisma.stocking.count({ where }),
      page,
    );
  }

  /** The detail view also carries each line's product name, so it renders on its own. */
  async show(userId: string, id: string) {
    const row = idOrNull(id)
      ? await this.prisma.stocking.findFirst({
          where: { id, userId },
          include: { wareHouse: { select: { name: true } } },
        })
      : null;
    if (!row) return null;
    const { wareHouse, ...rest } = row;
    const result = apiRow(rest, FORMAT);
    result.ware_house_name = wareHouse?.name ?? null;
    const lines = this.linesOf(rest);
    const names = new Map(
      (
        await this.prisma.product.findMany({
          where: { id: { in: lines.map((line) => line.product_id) } },
          select: { id: true, name: true },
        })
      ).map((product) => [product.id, product.name]),
    );
    result.products = lines.map((line) => ({
      ...line,
      name: names.get(line.product_id) ?? null,
    }));
    return result;
  }

  /**
   * Saves a stock count. The price of every line is the product's purchase price and the
   * difference is counted minus system quantity; both ignore what the client sent. A count
   * saved as a draft waits for approval; otherwise it is approved at once (stock adjusted and
   * the journal posted).
   */
  async create(userId: string, dto: StockingDto, file?: UploadedFile) {
    await this.checkReferences(userId, dto);
    if (!file) {
      throw new ValidationFailedException([
        {
          path: 'file',
          rule: 'required',
          args: {},
          fallback: 'The file field is required.',
        },
      ]);
    }
    assertImageUpload(file, 'file');

    const draft = isTruthy(dto.is_draft);
    const prices = new Map(
      (
        await this.prisma.product.findMany({
          where: { id: { in: dto.products.map((p) => p.product_id) } },
          select: { id: true, purchasePrice: true },
        })
      ).map((product) => [product.id, product.purchasePrice]),
    );
    const lines = dto.products.map((line) => {
      const price = money(prices.get(line.product_id));
      return {
        product_id: line.product_id,
        current_quantity: line.current_quantity,
        actual_quantity: line.actual_quantity,
        difference: stockDifference({
          currentQuantity: line.current_quantity,
          actualQuantity: line.actual_quantity,
          price,
        }),
        price,
      };
    });
    const { excess, missing: shortage } = stockingAmounts(lines);
    const path = await this.storage.save(file, FILE_FOLDER);

    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.stocking.create({
          data: {
            userId,
            wareHouseId: dto.ware_house_id,
            date: dto.date ? toDateOnly(dto.date) : undefined,
            revenueExcessQuantities: dto.revenue_excess_quantities,
            costMissingQuantities: dto.cost_missing_quantities,
            description: dto.description,
            file: path,
            products: lines.map((line) => ({
              ...line,
              difference: line.difference.toNumber(),
              price: round2(line.price).toFixed(2),
            })),
            isDraft: draft,
            excessQuantityAmount: excess.toFixed(2),
            missingQuantityAmount: shortage.toFixed(2),
          },
        });
        if (!draft) {
          await this.applyApproval(tx, created);
        }
        return created;
      });
      return apiRow(row, FORMAT);
    } catch (error) {
      await this.storage.delete(path);
      throw error;
    }
  }

  /**
   * Approves a draft stock count: the counted quantities become the stock on hand and a
   * journal entry is posted. Only a draft can be approved, so stock is never adjusted twice.
   */
  async approve(userId: string, id: string) {
    const row = idOrNull(id)
      ? await this.prisma.stocking.findFirst({ where: { id, userId } })
      : null;
    if (!row) {
      throw missing('id');
    }
    if (!row.isDraft) {
      throw new BadRequestException('warehouse.stocking_already_approved');
    }
    const approved = await this.prisma.$transaction(async (tx) => {
      await this.applyApproval(tx, row);
      return tx.stocking.update({
        where: { id: row.id },
        data: { isDraft: false },
      });
    });
    return apiRow(approved, FORMAT);
  }

  async remove(userId: string, id: string) {
    const row = idOrNull(id)
      ? await this.prisma.stocking.findFirst({ where: { id, userId } })
      : null;
    if (row) {
      await this.prisma.$transaction(async (tx) => {
        // keeps the books straight when an approved count is deleted
        await this.posting.removeEntry(JOURNAL_SOURCE.STOCKING, row.id, tx);
        await tx.stocking.delete({ where: { id } });
      });
      if (row.file) {
        await this.storage.delete(row.file);
      }
    }
    return null;
  }

  /** Sets stock to the counted quantities and posts the surplus/shortage journal entry. */
  private async applyApproval(tx: Db, row: Stocking) {
    for (const line of this.linesOf(row)) {
      await tx.product.update({
        where: { id: line.product_id },
        data: { count: Math.round(Number(line.actual_quantity)) },
      });
    }
    await this.posting.postStocking(
      {
        userId: row.userId!,
        sourceId: row.id,
        date: row.date ?? row.createdAt,
        description: row.description ?? 'Stock count',
        revenueAccount: row.revenueExcessQuantities!,
        costAccount: row.costMissingQuantities!,
        excess: money(row.excessQuantityAmount),
        shortage: money(row.missingQuantityAmount).abs(),
      },
      tx,
    );
  }

  private linesOf(row: Stocking): StoredLine[] {
    return Array.isArray(row.products)
      ? (row.products as unknown as StoredLine[])
      : [];
  }

  /** `exists` and ownership rules of the request. */
  private async checkReferences(userId: string, dto: StockingDto) {
    const warehouse = idOrNull(dto.ware_house_id)
      ? await this.prisma.wareHouse.findUnique({
          where: { id: dto.ware_house_id },
        })
      : null;
    if (!warehouse) {
      throw missing('ware_house_id');
    }
    if (warehouse.userId !== userId) {
      throw notOwned('ware_house_id');
    }
    for (const path of [
      'revenue_excess_quantities',
      'cost_missing_quantities',
    ] as const) {
      const id = dto[path];
      if (
        !idOrNull(id) ||
        !(await this.prisma.accountTree.findUnique({ where: { id } }))
      ) {
        throw missing(path);
      }
    }
    const ids = [...new Set(dto.products.map((p) => p.product_id))];
    const found = await this.prisma.product.count({
      where: { id: { in: ids } },
    });
    if (found !== ids.length) {
      const known = new Set(
        (
          await this.prisma.product.findMany({
            where: { id: { in: ids } },
            select: { id: true },
          })
        ).map((p) => p.id),
      );
      const index = dto.products.findIndex((p) => !known.has(p.product_id));
      throw missing(`products.${index}.product_id`);
    }
  }
}
