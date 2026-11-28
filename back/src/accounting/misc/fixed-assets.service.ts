import { Inject, Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { FILE_STORAGE } from '../../common/storage/file-storage';
import type {
  FileStorage,
  UploadedFile,
} from '../../common/storage/file-storage';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { PrismaService } from '../../prisma/prisma.service';
import { customFailure } from '../common/failures';
import { presentRow } from '../common/present';
import {
  AddFixedAssetDto,
  FixedAssetsCategoryDto,
  UpdateFixedAssetDto,
} from './dto/misc.dto';

const NOT_YOURS =
  'The selected record does not belong to the authenticated user.';
const IMAGE_FOLDER = 'images/ERP/FixedAssets';

/** Fixed asset categories and fixed assets (old `FixedAssetsCategoryService`, `FixedAssetsService`). */
@Injectable()
export class FixedAssetsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  // ---- categories --------------------------------------------------------

  async categories(userId: string, page: PageRequest) {
    const where = { userId };
    const result = await paginateOrAll(
      (skip, take) =>
        this.prisma.fixedAssetsCategory.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        }),
      () => this.prisma.fixedAssetsCategory.count({ where }),
      page,
    );
    return this.presentAll(result);
  }

  async addCategory(userId: string, dto: FixedAssetsCategoryDto) {
    await this.assertOwnAccount(userId, dto.account_tree_id);
    const row = await this.prisma.fixedAssetsCategory.create({
      data: {
        userId,
        arName: dto.ar_name,
        enName: dto.en_name,
        accountTreeId: dto.account_tree_id,
      },
    });
    return presentRow(row);
  }

  async updateCategory(
    userId: string,
    id: string,
    dto: FixedAssetsCategoryDto,
  ) {
    await this.assertOwned('fixedAssetsCategory', userId, id);
    await this.assertOwnAccount(userId, dto.account_tree_id);
    const row = await this.prisma.fixedAssetsCategory.update({
      where: { id },
      data: {
        arName: dto.ar_name,
        enName: dto.en_name,
        accountTreeId: dto.account_tree_id,
      },
    });
    return presentRow(row);
  }

  // ---- assets ------------------------------------------------------------

  async assets(userId: string, page: PageRequest) {
    const where = { userId };
    const result = await paginateOrAll(
      (skip, take) =>
        this.prisma.fixedAsset.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        }),
      () => this.prisma.fixedAsset.count({ where }),
      page,
    );
    return this.presentAll(result);
  }

  async addAsset(userId: string, dto: AddFixedAssetDto, image?: UploadedFile) {
    await this.assertReferences(userId, dto);
    const path = image && (await this.storage.save(image, IMAGE_FOLDER));
    const row = await this.prisma.fixedAsset.create({
      data: {
        userId,
        arName: dto.ar_name,
        enName: dto.en_name,
        value: dto.value.toString(),
        description: dto.description,
        fixedAssetsCategoryId: dto.fixed_assets_category_id,
        unitId: dto.unit_id,
        taxId: dto.tax_id,
        image: path ?? null,
      },
    });
    return presentRow(row);
  }

  async updateAsset(
    userId: string,
    id: string,
    dto: UpdateFixedAssetDto,
    image?: UploadedFile,
  ) {
    const current = await this.assertOwned('fixedAsset', userId, id);
    await this.assertReferences(userId, dto);
    const path = image && (await this.storage.save(image, IMAGE_FOLDER));
    const row = await this.prisma.fixedAsset.update({
      where: { id },
      data: {
        arName: dto.ar_name,
        enName: dto.en_name,
        value: dto.value?.toString(),
        description: dto.description,
        fixedAssetsCategoryId: dto.fixed_assets_category_id,
        unitId: dto.unit_id,
        ...(path && { image: path }),
      },
    });
    if (path && current.image) await this.storage.delete(current.image);
    return presentRow(row);
  }

  // ---- checks ------------------------------------------------------------

  /** Old `UserOwnsModel(AccountTree)`: only the business' own accounts, not the shared ones. */
  private async assertOwnAccount(userId: string, id: string) {
    const account = isUuid(id)
      ? await this.prisma.accountTree.findFirst({
          where: { id, deletedAt: null },
        })
      : null;
    if (!account) throw ruleFailure('account_tree_id', 'exists');
    if (account.userId !== userId)
      throw customFailure('account_tree_id', NOT_YOURS);
  }

  private async assertReferences(
    userId: string,
    dto: Partial<AddFixedAssetDto>,
  ) {
    if (dto.fixed_assets_category_id) {
      await this.assertOwned(
        'fixedAssetsCategory',
        userId,
        dto.fixed_assets_category_id,
        'fixed_assets_category_id',
      );
    }
    if (dto.unit_id) {
      const unit = isUuid(dto.unit_id)
        ? await this.prisma.productUnit.findFirst({
            where: { id: dto.unit_id, deletedAt: null },
          })
        : null;
      if (!unit) throw ruleFailure('unit_id', 'exists');
      if (unit.userId !== userId) throw customFailure('unit_id', NOT_YOURS);
    }
    if (dto.tax_id) {
      const tax = isUuid(dto.tax_id)
        ? await this.prisma.tax.count({ where: { id: dto.tax_id } })
        : 0;
      if (!tax) throw ruleFailure('tax_id', 'exists');
    }
  }

  private async assertOwned(
    model: 'fixedAssetsCategory' | 'fixedAsset',
    userId: string,
    id: string,
    path = 'id',
  ) {
    const row = isUuid(id)
      ? await (this.prisma[model] as typeof this.prisma.fixedAsset).findFirst({
          where: { id },
        })
      : null;
    if (!row) throw ruleFailure(path, 'exists');
    if (row.userId !== userId) throw customFailure(path, NOT_YOURS);
    return row;
  }

  private presentAll<T extends object>(result: T[] | { data: T[] }): unknown {
    return Array.isArray(result)
      ? result.map((row) => presentRow(row))
      : { ...result, data: result.data.map((row) => presentRow(row)) };
  }
}
