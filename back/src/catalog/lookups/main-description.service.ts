import { Injectable } from '@nestjs/common';
import { isUuid } from '../../common/validation/is-uuid';
import type { UploadedFile } from '../../infra/storage/storage.types';
import { PrismaService } from '../../prisma/prisma.service';
import { MEDIA_FOLDERS, MediaService } from '../common/media.service';
import { presentMainDescription } from '../common/row-presenters';
import { MainDescriptionAddDto, MainDescriptionUpdateDto } from './lookup.dto';

@Injectable()
export class MainDescriptionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  async list() {
    const rows = await this.prisma.unitMainDescription.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(presentMainDescription);
  }

  async add(dto: MainDescriptionAddDto, image?: UploadedFile) {
    if (image) {
      this.media.assertLookupImage(image);
    }
    const path = image
      ? await this.media.save(image, MEDIA_FOLDERS.mainDescription)
      : null;
    const row = await this.prisma.unitMainDescription.create({
      data: { name: dto.name, description: dto.description, image: path },
    });
    return presentMainDescription(row);
  }

  async update(
    id: string,
    dto: MainDescriptionUpdateDto,
    image?: UploadedFile,
  ) {
    const current = await this.find(id);
    if (!current) {
      return null;
    }
    if (image) {
      this.media.assertLookupImage(image);
      await this.media.delete(current.image);
    }
    const path = image
      ? await this.media.save(image, MEDIA_FOLDERS.mainDescription)
      : undefined;
    const row = await this.prisma.unitMainDescription.update({
      where: { id },
      data: { name: dto.name, description: dto.description, image: path },
    });
    return presentMainDescription(row);
  }

  async remove(id: string) {
    const current = await this.find(id);
    if (!current) {
      return null;
    }
    await this.media.delete(current.image);
    await this.prisma.unitMainDescription.delete({ where: { id } });
    return presentMainDescription(current);
  }

  private find(id: string) {
    return isUuid(id)
      ? this.prisma.unitMainDescription.findUnique({ where: { id } })
      : Promise.resolve(null);
  }
}
