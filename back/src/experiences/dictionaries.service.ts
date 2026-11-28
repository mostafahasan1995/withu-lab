import { Inject, Injectable } from '@nestjs/common';
import { toApiRow } from '../common/serialization/to-api-row';
import {
  FILE_STORAGE,
  type StorageAdapter,
} from '../infra/storage/storage.types';
import { checkImage } from '../cms/support/image-upload';
import type { UploadedFile } from '../infra/storage/storage.types';
import { PrismaService } from '../prisma/prisma.service';
import { Dictionary, type NamedDelegate } from './dictionary';

export const CATEGORY_FOLDER =
  'images/ExcitingExperiencesSection/ExperiencesCategory';
const TIMESTAMPS = ['createdAt', 'updatedAt'];
const CATEGORY_IMAGE = {
  extensions: ['jpeg', 'png', 'jpg', 'gif'],
  maxKb: 2048,
};

/** The four admin dictionaries of exciting experiences. */
@Injectable()
export class DictionariesService {
  readonly categories: Dictionary;
  readonly features: Dictionary;
  readonly languages: Dictionary;
  readonly exceptions: Dictionary;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) storage: StorageAdapter,
  ) {
    const named = (delegate: unknown) => delegate as NamedDelegate;
    this.categories = new Dictionary(
      named(prisma.experiencesCategory),
      storage,
      {
        hidden: TIMESTAMPS,
        imageFolder: CATEGORY_FOLDER,
      },
    );
    // The old feature and language models did not hide their timestamps.
    this.features = new Dictionary(named(prisma.experiencesFeature), storage, {
      hidden: [],
    });
    this.languages = new Dictionary(named(prisma.language), storage, {
      hidden: [],
    });
    this.exceptions = new Dictionary(
      named(prisma.experiencesException),
      storage,
      {
        hidden: TIMESTAMPS,
      },
    );
  }

  addCategory(name: string, image?: UploadedFile) {
    checkImage(image, 'image', CATEGORY_IMAGE);
    return this.categories.add(name, image);
  }

  updateCategory(id: string, name?: string, image?: UploadedFile) {
    checkImage(image, 'image', CATEGORY_IMAGE);
    return this.categories.update(id, name, image);
  }

  /** Categories with their sub categories (`child`), for the experience form. */
  async categoriesWithChildren() {
    const categories = await this.prisma.experiencesCategory.findMany({
      include: { children: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'asc' },
    });
    return categories.map(({ children, ...category }) => ({
      ...toApiRow(category, TIMESTAMPS),
      child: children.map((child) => toApiRow(child, TIMESTAMPS)),
    }));
  }
}
