import { Injectable } from '@nestjs/common';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { UploadedFile } from '../../infra/storage/storage.types';
import { PrismaService } from '../../prisma/prisma.service';
import { CatalogTranslation } from '../common/catalog-translation';
import { customFailure, ruleKeyFailure } from '../common/failures';
import { MEDIA_FOLDERS, MediaService } from '../common/media.service';
import { presentCategory } from '../common/row-presenters';
import { CategoryAddDto, CategoryUpdateDto } from './lookup.dto';
import { SortService, toOptionalInt } from './sort.service';

@Injectable()
export class CategoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly translation: CatalogTranslation,
    private readonly sorting: SortService,
  ) {}

  async list(search?: string) {
    const rows = await this.prisma.unitCategory.findMany({
      where: search
        ? { name: { contains: search, mode: 'insensitive' } }
        : undefined,
      orderBy: { sortNumber: 'asc' },
    });
    return rows.map(presentCategory);
  }

  async add(dto: CategoryAddDto, image?: UploadedFile) {
    if (image) {
      this.media.assertLookupImage(image);
    }
    const path = image
      ? await this.media.save(image, MEDIA_FOLDERS.category)
      : null;
    const row = await this.prisma.unitCategory.create({
      data: {
        name: dto.name,
        description: dto.description,
        address: dto.address,
        sortNumber: toOptionalInt(dto.sort_number),
        image: path,
      },
    });
    await this.translation.lookupChanged('categories');
    return presentCategory(row);
  }

  /** `null` when the category does not exist (404). */
  async update(id: string, dto: CategoryUpdateDto, image?: UploadedFile) {
    const current = await this.find(id);
    if (!current) {
      return null;
    }
    if (image) {
      this.media.assertLookupImage(image);
      await this.media.delete(current.image);
    }
    const path = image
      ? await this.media.save(image, MEDIA_FOLDERS.category)
      : undefined;
    const row = await this.prisma.unitCategory.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        address: dto.address,
        sortNumber: toOptionalInt(dto.sort_number),
        image: path,
      },
    });
    await this.translation.lookupChanged('categories');
    return presentCategory(row);
  }

  /**
   * Old `DeleteRequest`: `{status}` of the path skips the "has units" check when it is true.
   * Deleting a category with units removes its units too (foreign key cascade, as before).
   */
  async remove(id: string, status: string) {
    const current = await this.find(id);
    if (!current) {
      throw ruleFailure('id', 'exists');
    }
    if (status !== '0' && status !== '1') {
      throw ruleKeyFailure(
        'status',
        'boolean',
        'The status field must be true or false.',
      );
    }
    if (status === '0') {
      const units = await this.prisma.unit.count({
        where: { unitCategoryId: id, deletedAt: null },
      });
      if (units > 0) {
        throw customFailure(
          'id',
          `Relation 'units' has ${units} related records.`,
        );
      }
    }
    await this.media.delete(current.image);
    await this.prisma.unitCategory.delete({ where: { id } });
    await this.translation.lookupChanged('categories');
    return presentCategory(current);
  }

  async updateSort(ids: string[], sortNumbers: number[]): Promise<void> {
    await this.sorting.apply('unit_categories', ids, sortNumbers);
  }

  private find(id: string) {
    return isUuid(id)
      ? this.prisma.unitCategory.findUnique({ where: { id } })
      : Promise.resolve(null);
  }
}
