import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { toApiRow } from '../../common/serialization/to-api-row';
import {
  type PageRequest,
  paginateOrAll,
} from '../../common/pagination/paginate';
import type { Banner, Prisma } from '../../generated/prisma/client';
import { isId, notFoundData } from '../../infra/http/problems';
import {
  FILE_STORAGE,
  type StorageAdapter,
  type UploadedFile,
} from '../../infra/storage/storage.types';
import { TranslationDispatcher } from '../../infra/translation/translation-dispatcher';
import {
  TRANSLATION_FILES,
  type TranslationFiles,
} from '../../infra/translation';
import { TranslationSources } from '../../infra/translation/translation-sources';
import { PrismaService } from '../../prisma/prisma.service';
import { checkImage } from '../support/image-upload';
import { translatedData } from '../support/translated-data';
import { AddBannerDto, UpdateBannerDto } from './banner.dto';

export const BANNER_FOLDER = 'images/Banner';
const KEY = 'Banners';
const IMAGE = {
  extensions: ['jpeg', 'png', 'jpg', 'gif', 'webp'],
  maxKb: 2048,
};

@Injectable()
export class BannersService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: StorageAdapter,
    @Inject(TRANSLATION_FILES) private readonly files: TranslationFiles,
    private readonly sources: TranslationSources,
    private readonly translation: TranslationDispatcher,
  ) {}

  /** Banner title and description are translated per row (old `BannerObserver`). */
  onModuleInit(): void {
    this.sources.register({
      key: KEY,
      attributes: ['title', 'description'],
      loadAll: async () =>
        (await this.prisma.banner.findMany()).map((row) => toApiRow(row)),
      loadOne: async (id) => {
        const row = await this.prisma.banner.findUnique({ where: { id } });
        return (
          row && {
            id: row.id,
            translateFilePath: row.translateFilePath,
            values: { title: row.title, description: row.description },
          }
        );
      },
      saveFilePath: async (id, path) => {
        await this.prisma.banner.update({
          where: { id },
          data: { translateFilePath: path },
        });
      },
    });
  }

  list(page: PageRequest, search?: string) {
    const where: Prisma.BannerWhereInput = search
      ? { title: { contains: search, mode: 'insensitive' } }
      : {};
    return paginateOrAll(
      async (skip, take) =>
        this.present(
          await this.prisma.banner.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip,
            take,
          }),
        ),
      () => this.prisma.banner.count({ where }),
      page,
    );
  }

  async active() {
    return this.present(
      await this.prisma.banner.findMany({
        where: { status: 'active' },
        orderBy: { createdAt: 'asc' },
      }),
    );
  }

  async add(dto: AddBannerDto, image?: UploadedFile) {
    checkImage(image, 'image', { ...IMAGE, required: true });
    const path = await this.storage.save(image as UploadedFile, BANNER_FOLDER);
    const banner = await this.prisma.banner.create({
      data: {
        title: dto.title,
        description: dto.description,
        nameButton: dto.name_button,
        link: dto.link,
        numSlider: dto.num_slider,
        image: path,
      },
    });
    await this.translation.content(KEY, banner.id);
    return this.presentRow(banner);
  }

  async update(id: string, dto: UpdateBannerDto, image?: UploadedFile) {
    checkImage(image, 'image', IMAGE);
    const current = await this.find(id);
    const path = image ? await this.storage.save(image, BANNER_FOLDER) : null;
    const banner = await this.prisma.banner.update({
      where: { id },
      data: {
        title: dto.title,
        description: dto.description,
        nameButton: dto.name_button,
        link: dto.link,
        status: dto.status,
        numSlider: dto.num_slider,
        ...(path ? { image: path } : {}),
      },
    });
    if (path) {
      await this.storage.delete(current.image);
    }
    await this.translation.content(KEY, banner.id);
    return this.presentRow(banner);
  }

  async remove(id: string) {
    const banner = await this.find(id);
    await this.prisma.banner.delete({ where: { id } });
    await this.storage.delete(banner.image);
    return this.presentRow(banner);
  }

  private async find(id: string): Promise<Banner> {
    const banner = isId(id)
      ? await this.prisma.banner.findUnique({ where: { id } })
      : null;
    if (!banner) {
      throw notFoundData();
    }
    return banner;
  }

  private present(banners: Banner[]) {
    return Promise.all(banners.map((banner) => this.presentRow(banner)));
  }

  private async presentRow(banner: Banner) {
    return {
      ...toApiRow(banner, ['createdAt', 'updatedAt']),
      translated_data: await translatedData(
        this.files,
        banner.translateFilePath,
        banner.id,
      ),
    };
  }
}
