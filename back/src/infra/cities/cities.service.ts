import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import {
  PageRequest,
  Paginated,
  paginateOrAll,
} from '../../common/pagination/paginate';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { isId, notFoundData } from '../http/problems';
import { assertMimesMax } from '../http/upload-rules';
import {
  FILE_STORAGE,
  type StorageAdapter,
  type UploadedFile,
} from '../storage/storage.types';
import { TranslationDispatcher } from '../translation/translation-dispatcher';
import { TranslationSources } from '../translation/translation-sources';
import { CityDto } from './city.dto';
import { CityResource, toCityResource } from './city.resource';

export const CITY_FOLDER = 'images/City';
const TRANSLATION_KEY = 'Cities';
const IMAGE_MAX_KB = 2048;

@Injectable()
export class CitiesService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: StorageAdapter,
    private readonly sources: TranslationSources,
    private readonly translation: TranslationDispatcher,
  ) {}

  /** City names are translated into the active languages (old `CityObserver`); `name_en` wins for English. */
  onModuleInit(): void {
    this.sources.register({
      key: TRANSLATION_KEY,
      attributes: ['name'],
      loadAll: async () =>
        (await this.prisma.city.findMany({ where: { deletedAt: null } })).map(
          (city) => ({ ...toCityResource(city) }),
        ),
      knownTexts: (row, lang): Record<string, string> =>
        lang === 'en' && typeof row.name_en === 'string' && row.name_en
          ? { name: row.name_en }
          : {},
    });
  }

  list(
    page: PageRequest,
    search?: string,
  ): Promise<Paginated<CityResource> | CityResource[]> {
    const where: Prisma.CityWhereInput = {
      deletedAt: null,
      ...(search && search !== '0'
        ? { name: { contains: search, mode: 'insensitive' } }
        : {}),
    };
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.city.findMany({
            where,
            orderBy: { id: 'desc' },
            skip,
            take,
          })
        ).map(toCityResource),
      () => this.prisma.city.count({ where }),
      page,
    );
  }

  async find(id: string): Promise<CityResource | null> {
    const city = isId(id)
      ? await this.prisma.city.findFirst({ where: { id, deletedAt: null } })
      : null;
    return city ? toCityResource(city) : null;
  }

  async create(dto: CityDto, image?: UploadedFile): Promise<CityResource> {
    const path = await this.saveImage(image);
    const city = await this.prisma.city.create({
      data: { ...toColumns(dto), ...(path ? { image: path } : {}) },
    });
    await this.translation.constants(TRANSLATION_KEY);
    return toCityResource(city);
  }

  async update(
    id: string,
    dto: CityDto,
    image?: UploadedFile,
  ): Promise<CityResource> {
    const current = await this.require(id);
    const path = await this.saveImage(image);
    if (path && current.image) {
      await this.storage.delete(current.image);
    }
    const city = await this.prisma.city.update({
      where: { id },
      data: { ...toColumns(dto), ...(path ? { image: path } : {}) },
    });
    await this.translation.constants(TRANSLATION_KEY);
    return toCityResource(city);
  }

  /** Soft delete, like the old model. */
  async remove(id: string): Promise<void> {
    await this.require(id);
    await this.prisma.city.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await this.translation.constants(TRANSLATION_KEY);
  }

  private async require(id: string) {
    const city = isId(id)
      ? await this.prisma.city.findFirst({ where: { id, deletedAt: null } })
      : null;
    if (!city) {
      throw notFoundData();
    }
    return city;
  }

  private async saveImage(image?: UploadedFile): Promise<string | null> {
    if (!image) {
      return null;
    }
    assertMimesMax(image, 'image', ['jpeg', 'png', 'jpg', 'gif'], IMAGE_MAX_KB);
    return this.storage.save(image, CITY_FOLDER);
  }
}

function toColumns(dto: CityDto) {
  return {
    name: dto.name,
    nameEn: dto.name_en === undefined ? undefined : dto.name_en || null,
    centerLatitude: dto.center_latitude,
    centerLongitude: dto.center_longitude,
    southwestLatitude: dto.southwest_latitude,
    northeastLatitude: dto.northeast_latitude,
    southwestLongitude: dto.southwest_longitude,
    northeastLongitude: dto.northeast_longitude,
  };
}
