import { Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import type { Prisma } from '../../generated/prisma/client';
import { assertImage } from '../../infra/http/upload-rules';
import type { UploadedFile } from '../../infra/storage/storage.types';
import { PrismaService } from '../../prisma/prisma.service';
import { CatalogTranslation } from '../common/catalog-translation';
import { ruleKeyFailure } from '../common/failures';
import { MEDIA_FOLDERS, MediaService } from '../common/media.service';
import { presentMainInfo } from '../common/row-presenters';
import { MainInfoAddDto, MainInfoUpdateDto } from './lookup.dto';

@Injectable()
export class MainInfoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly translation: CatalogTranslation,
  ) {}

  list(page: PageRequest, search?: string) {
    const where: Prisma.UnitMainInfoWhereInput = search
      ? { name: { contains: search, mode: 'insensitive' } }
      : {};
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.unitMainInfo.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map(presentMainInfo),
      () => this.prisma.unitMainInfo.count({ where }),
      page,
    );
  }

  /** The image is required and must be an image (`required|image`). */
  async add(dto: MainInfoAddDto, image?: UploadedFile) {
    if (!image) {
      throw ruleKeyFailure('image', 'required', 'The image field is required.');
    }
    assertImage(image, 'image');
    const path = await this.media.save(image, MEDIA_FOLDERS.mainInfo);
    const row = await this.prisma.unitMainInfo.create({
      data: { name: dto.name, image: path },
    });
    await this.translation.lookupChanged('mainInfos');
    return presentMainInfo(row);
  }

  /** Only `name` is updated (the old model ignored `count` and the image). */
  async update(id: string, dto: MainInfoUpdateDto) {
    if (!(await this.find(id))) {
      return null;
    }
    const row = await this.prisma.unitMainInfo.update({
      where: { id },
      data: { name: dto.name },
    });
    await this.translation.lookupChanged('mainInfos');
    return presentMainInfo(row);
  }

  async remove(id: string) {
    const current = await this.find(id);
    if (!current) {
      return null;
    }
    await this.prisma.unitMainInfo.delete({ where: { id } });
    await this.translation.lookupChanged('mainInfos');
    return presentMainInfo(current);
  }

  private find(id: string) {
    return isUuid(id)
      ? this.prisma.unitMainInfo.findUnique({ where: { id } })
      : Promise.resolve(null);
  }
}
