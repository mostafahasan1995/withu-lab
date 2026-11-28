import { Inject, Injectable } from '@nestjs/common';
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
import { PrismaService } from '../../prisma/prisma.service';
import { StockingDto } from './stocking.dto';
import { stockDifference, stockingAmounts } from './stocking.math';

const FILE_FOLDER = 'images/ERP/Warehouse/Stocking';
const FORMAT = { dates: ['date'] };

@Injectable()
export class StockingService {
  constructor(
    private readonly prisma: PrismaService,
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
          })
        ).map((row) => apiRow(row, FORMAT)),
      () => this.prisma.stocking.count({ where }),
      page,
    );
  }

  async show(userId: string, id: string) {
    const row = idOrNull(id)
      ? await this.prisma.stocking.findFirst({ where: { id, userId } })
      : null;
    return row && apiRow(row, FORMAT);
  }

  /**
   * Saves a stock count. The price of every line is the product's purchase price and the
   * difference is counted minus system quantity; both ignore what the client sent.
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

    const row = await this.prisma.stocking.create({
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
        isDraft:
          dto.is_draft === undefined
            ? undefined
            : [true, 'true', 1, '1'].includes(dto.is_draft as never),
        excessQuantityAmount: excess.toFixed(2),
        missingQuantityAmount: shortage.toFixed(2),
      },
    });
    return apiRow(row, FORMAT);
  }

  async remove(userId: string, id: string) {
    const row = idOrNull(id)
      ? await this.prisma.stocking.findFirst({ where: { id, userId } })
      : null;
    if (row) {
      await this.prisma.stocking.delete({ where: { id } });
      if (row.file) {
        await this.storage.delete(row.file);
      }
    }
    return null;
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
