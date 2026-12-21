import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { toApiRow } from '../../common/serialization/to-api-row';
import {
  type PageRequest,
  paginateOrAll,
} from '../../common/pagination/paginate';
import type { Banner, Prisma } from '../../generated/prisma/client';
import { ruleFailure } from '../../common/validation/rule-failure';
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
import { closeBannerGap, rankedIds } from '../support/reorder';
import { translatedData } from '../support/translated-data';
import { AddBannerDto, BannerRankingDto, UpdateBannerDto } from './banner.dto';
import { bannerTitleText } from './banner-title';

export const BANNER_FOLDER = 'images/Banner';
const KEY = 'Banners';
const IMAGE = {
  extensions: ['jpeg', 'png', 'jpg', 'gif', 'webp'],
  // The admin design allows images of up to 10 MB (the upload limit of the route).
  maxKb: 10 * 1024,
};
/** Display order: the admin's drag and drop (`sort`), then the old order (oldest first). */
const DISPLAY_ORDER: Prisma.BannerOrderByWithRelationInput[] = [
  { sort: 'asc' },
  { createdAt: 'asc' },
  { id: 'asc' },
];
/** Not part of the public list: its shape stays as the site and the app know it. */
const PUBLIC_HIDDEN = ['createdAt', 'updatedAt', 'sort'];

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

  async list(page: PageRequest, search?: string) {
    const where = await this.titleSearch(search);
    return paginateOrAll(
      async (skip, take) =>
        this.present(
          await this.prisma.banner.findMany({
            where,
            orderBy: DISPLAY_ORDER,
            skip,
            take,
          }),
        ),
      () => this.prisma.banner.count({ where }),
      page,
    );
  }

  /** Public list of the site and the app, in the display order the admin set. */
  async active() {
    const banners = await this.prisma.banner.findMany({
      where: { status: 'active' },
      orderBy: DISPLAY_ORDER,
    });
    return Promise.all(
      banners.map((banner) => this.presentRow(banner, PUBLIC_HIDDEN)),
    );
  }

  async add(dto: AddBannerDto, image?: UploadedFile) {
    checkImage(image, 'image', { ...IMAGE, required: true });
    const path = await this.storage.save(image as UploadedFile, BANNER_FOLDER);
    // A new banner goes last in the display order.
    const last = await this.prisma.banner.aggregate({ _max: { sort: true } });
    const banner = await this.prisma.banner.create({
      data: {
        title: dto.title,
        description: dto.description,
        nameButton: dto.name_button,
        link: dto.link,
        numSlider: dto.num_slider,
        image: path,
        sort: (last._max.sort ?? 0) + 1,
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
    await this.prisma.$transaction(async (tx) => {
      await tx.banner.delete({ where: { id } });
      await closeBannerGap(tx, banner);
    });
    await this.storage.delete(banner.image);
    return this.presentRow(banner);
  }

  /**
   * Saves the display order of a drag and drop: `ids` get positions 1, 2, … in that order and
   * any banner the list did not have (added meanwhile) follows them. Answers the whole list in
   * the new order.
   */
  async rank(dto: BannerRankingDto) {
    if (new Set(dto.ids).size !== dto.ids.length) {
      throw ruleFailure('ids', 'in');
    }
    const ids = dto.ids.filter(isId);
    const found = await this.prisma.banner.count({
      where: { id: { in: ids } },
    });
    if (ids.length !== dto.ids.length || found !== ids.length) {
      throw ruleFailure('ids', 'exists');
    }
    const current = await this.prisma.banner.findMany({
      orderBy: DISPLAY_ORDER,
      select: { id: true },
    });
    const order = rankedIds(
      current.map((row) => row.id),
      ids,
    );
    await this.prisma.$transaction(
      order.map((id, index) =>
        this.prisma.banner.update({
          where: { id },
          data: { sort: index + 1 },
        }),
      ),
    );
    return this.present(
      await this.prisma.banner.findMany({ orderBy: DISPLAY_ORDER }),
    );
  }

  /**
   * Title search of the admin list, on the title as the site shows it (`bannerTitleText`): the
   * stars around the orange words do not count and a line break is a space, so «يكون أقرب»
   * finds `قد يكون *أقرب مما تتخيل.*`. Case-insensitive; a search of only stars or spaces lists
   * every banner.
   */
  private async titleSearch(
    search?: unknown,
  ): Promise<Prisma.BannerWhereInput> {
    const term = typeof search === 'string' ? bannerTitleText(search) : '';
    if (!term) {
      return {};
    }
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM banners
      WHERE strpos(
        lower(regexp_replace(replace(title, '*', ''), '[[:space:]]+', ' ', 'g')),
        lower(${term})
      ) > 0`;
    return { id: { in: rows.map((row) => row.id) } };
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

  private async presentRow(
    banner: Banner,
    hidden: string[] = ['createdAt', 'updatedAt'],
  ) {
    return {
      ...toApiRow(banner, hidden),
      translated_data: await translatedData(
        this.files,
        banner.translateFilePath,
        banner.id,
      ),
    };
  }
}
