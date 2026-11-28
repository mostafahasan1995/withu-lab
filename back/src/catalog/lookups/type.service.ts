import { Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import type { UploadedFile } from '../../infra/storage/storage.types';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CatalogTranslation } from '../common/catalog-translation';
import { ruleKeyFailure } from '../common/failures';
import { MEDIA_FOLDERS, MediaService } from '../common/media.service';
import { pivot, presentMainInfo, presentType } from '../common/row-presenters';
import { TypeAddDto, TypeUpdateDto } from './lookup.dto';
import { SortService, toOptionalInt } from './sort.service';

const WITH_MAIN_INFOS = {
  allowedMainInfos: {
    include: { unitMainInfo: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.UnitTypeInclude;

type TypeWithMainInfos = Prisma.UnitTypeGetPayload<{
  include: typeof WITH_MAIN_INFOS;
}>;

/** The type with `main_infos` (belongs-to-many with its pivot), as Eloquent serialised it. */
export const presentTypeWithMainInfos = (row: TypeWithMainInfos) => {
  const { allowedMainInfos, ...type } = row;
  return {
    ...presentType(type),
    main_infos: allowedMainInfos.map((link) => ({
      ...presentMainInfo(link.unitMainInfo),
      ...pivot({
        unit_type_id: link.unitTypeId,
        unit_main_info_id: link.unitMainInfoId,
      }),
    })),
  };
};

@Injectable()
export class TypeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly translation: CatalogTranslation,
    private readonly sorting: SortService,
  ) {}

  list(page: PageRequest, search?: string) {
    const where: Prisma.UnitTypeWhereInput = search
      ? { name: { contains: search, mode: 'insensitive' } }
      : {};
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.unitType.findMany({
            where,
            orderBy: { sortNumber: 'asc' },
            skip,
            take,
          })
        ).map(presentType),
      () => this.prisma.unitType.count({ where }),
      page,
    );
  }

  async add(dto: TypeAddDto, image?: UploadedFile) {
    if (image) {
      this.media.assertLookupImage(image);
    }
    const path = image
      ? await this.media.save(image, MEDIA_FOLDERS.type)
      : null;
    const row = await this.prisma.unitType.create({
      data: {
        name: dto.name,
        description: dto.description,
        sortNumber: toOptionalInt(dto.sort_number),
        image: path,
      },
    });
    await this.translation.lookupChanged('types');
    return presentType(row);
  }

  async update(id: string, dto: TypeUpdateDto, image?: UploadedFile) {
    const current = await this.find(id);
    if (!current) {
      return null;
    }
    if (image) {
      this.media.assertLookupImage(image);
      await this.media.delete(current.image);
    }
    const path = image
      ? await this.media.save(image, MEDIA_FOLDERS.type)
      : undefined;
    const row = await this.prisma.unitType.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        sortNumber: toOptionalInt(dto.sort_number),
        image: path,
      },
    });
    await this.translation.lookupChanged('types');
    return presentType(row);
  }

  /** Old `BaseRequest` check for DELETE: an unknown id is "Type not found.". */
  async remove(id: string) {
    const current = await this.find(id);
    if (!current) {
      throw ruleKeyFailure('id', 'item_not_found', 'Type not found.', {
        ItemName: 'Type',
      });
    }
    await this.media.delete(current.image);
    await this.prisma.unitType.delete({ where: { id } });
    await this.translation.lookupChanged('types');
    return presentType(current);
  }

  async withMainInfos(id: string) {
    const type = await this.findWithMainInfos(id);
    if (!type) {
      return null;
    }
    return {
      name: type.name,
      description: type.description,
      image: type.image,
      main_infos: type.allowedMainInfos.map(({ unitMainInfo }) => ({
        id: unitMainInfo.id,
        name: unitMainInfo.name,
        image: unitMainInfo.image,
      })),
    };
  }

  async updateSort(ids: string[], sortNumbers: number[]): Promise<void> {
    await this.sorting.apply('unit_types', ids, sortNumbers);
  }

  /** `MainInfoForType` index: the type with its allowed main infos. */
  async mainInfosOf(id: string) {
    const type = await this.findWithMainInfos(id);
    return type && presentTypeWithMainInfos(type);
  }

  /** Allows main infos for a type. Unknown type: `null` (the old route answers 201 with no data). */
  async allowMainInfos(typeId: string, mainInfoIds: string[]) {
    const type = await this.find(typeId);
    if (!type) {
      return null;
    }
    await this.prisma.unitTypeUnitMainInfoPivot.createMany({
      data: mainInfoIds.map((unitMainInfoId) => ({
        unitTypeId: typeId,
        unitMainInfoId,
      })),
    });
    return this.mainInfosOf(typeId);
  }

  /** Number of removed links; `null` when the main info does not exist. */
  async disallowMainInfo(mainInfoId: string, typeId: string) {
    const exists = isUuid(mainInfoId)
      ? await this.prisma.unitMainInfo.findUnique({ where: { id: mainInfoId } })
      : null;
    if (!exists || !isUuid(typeId)) {
      return exists ? 0 : null;
    }
    const { count } = await this.prisma.unitTypeUnitMainInfoPivot.deleteMany({
      where: { unitMainInfoId: mainInfoId, unitTypeId: typeId },
    });
    return count;
  }

  private find(id: string) {
    return isUuid(id)
      ? this.prisma.unitType.findUnique({ where: { id } })
      : Promise.resolve(null);
  }

  private findWithMainInfos(id: string) {
    return isUuid(id)
      ? this.prisma.unitType.findUnique({
          where: { id },
          include: WITH_MAIN_INFOS,
        })
      : Promise.resolve(null);
  }
}
