import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { assertImage } from '../http/upload-rules';
import { problem } from '../http/problems';
import {
  FILE_STORAGE,
  type StorageAdapter,
  type UploadedFile,
} from '../storage/storage.types';

export const TEMP_MEDIA_FOLDER = 'images/PropertySection/TempMedia';

@Injectable()
export class TempMediaService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: StorageAdapter,
  ) {}

  /** Stores the image (or else the video) and remembers it until a form uses it. Returns the path. */
  async save(image?: UploadedFile, video?: UploadedFile): Promise<string> {
    const file = image ?? video;
    if (image) {
      assertImage(image, 'image');
    }
    if (!file) {
      throw problem();
    }
    const url = await this.storage.save(file, TEMP_MEDIA_FOLDER);
    await this.prisma.tempMedia.create({ data: { url } });
    return url;
  }

  /** Deletes the files and their `temp_media` rows. */
  async remove(paths: string[]): Promise<void> {
    for (const path of paths) {
      await this.storage.delete(path);
      await this.prisma.tempMedia.deleteMany({ where: { url: path } });
    }
  }
}
