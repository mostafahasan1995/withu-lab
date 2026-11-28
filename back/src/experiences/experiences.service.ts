import { asText } from '../cms/support/text';
import { Inject, Injectable } from '@nestjs/common';
import { decimalCast } from '../cms/support/decimal-cast';
import { type PageRequest, paginate } from '../common/pagination/paginate';
import { toApiRow } from '../common/serialization/to-api-row';
import type {
  ExcitingExperience,
  ExperiencePackagePrice,
  Prisma,
  ReservationMode,
} from '../generated/prisma/client';
import { isId, notFoundData } from '../infra/http/problems';
import {
  FILE_STORAGE,
  type StorageAdapter,
} from '../infra/storage/storage.types';
import { PrismaService } from '../prisma/prisma.service';
import { EXPERIENCE_MORPH_TYPE } from './experience-morph-type';
import type { ExperienceInput } from './experience-input';

export const EXPERIENCE_FOLDER = 'images/ExperienceSection/Experience';
// The old list route called `paginate()` without a size: Laravel's default of 15.
const LIST_PER_PAGE = 15;

type Columns = ExperienceInput['columns'];
const text = (value: unknown) => (value == null ? undefined : asText(value));
const int = (value: unknown) => (value == null ? undefined : Number(value));
const flag = (value: unknown) => (value == null ? undefined : Boolean(value));

/** The old model's casts: flags as 0/1, prices as trimmed decimal text. */
export function experienceJson(row: ExcitingExperience) {
  return {
    ...toApiRow(row),
    special: Number(row.special),
    closed: Number(row.closed),
    discount: Number(row.discount),
    status: Number(row.status),
    main_price: decimalCast(row.mainPrice),
    child_price: decimalCast(row.childPrice),
    infant_price: decimalCast(row.infantPrice),
  };
}

@Injectable()
export class ExperiencesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: StorageAdapter,
  ) {}

  /** Creates an experience with its languages, exceptions, features, children, location and images. */
  async create(ownerId: string, input: ExperienceInput) {
    const saved: string[] = [];
    const upload = async (file: ExperienceInput['images'][number]) => {
      const path = await this.storage.save(file, EXPERIENCE_FOLDER);
      saved.push(path);
      return path;
    };
    try {
      const mainImage = input.mainImage && (await upload(input.mainImage));
      const imagePaths = await Promise.all(input.images.map(upload));
      const experience = await this.prisma.$transaction((tx) =>
        this.insert(tx, ownerId, input, mainImage, imagePaths),
      );
      return experienceJson(experience);
    } catch (error) {
      await Promise.all(saved.map((path) => this.storage.delete(path)));
      throw error;
    }
  }

  /** Any experience by id (the old route did not check the owner). */
  async show(id: string) {
    return experienceJson(await this.find(id));
  }

  /** All experiences, or a page of 15 with `with_paginate=yes`. */
  async list(page: PageRequest, withPaginate: string | undefined) {
    const query = (skip?: number, take?: number) =>
      this.prisma.excitingExperience.findMany({
        select: {
          id: true,
          title: true,
          status: true,
          special: true,
          mainPrice: true,
          experiencesCategoryId: true,
          category: { select: { id: true, name: true, image: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      });
    const present = (rows: Awaited<ReturnType<typeof query>>) =>
      rows.map((row) => ({
        id: row.id,
        title: row.title,
        status: Number(row.status),
        special: Number(row.special),
        main_price: decimalCast(row.mainPrice),
        experiences_category_id: row.experiencesCategoryId,
        category: toApiRow(row.category),
      }));
    if (withPaginate !== 'yes') {
      return present(await query());
    }
    return paginate(
      async (skip, take) => present(await query(skip, take)),
      () => this.prisma.excitingExperience.count(),
      { ...page, perPage: LIST_PER_PAGE },
    );
  }

  /** Changes the status of one of the lessor's own experiences. */
  async setStatus(ownerId: string, id: string, status: boolean): Promise<true> {
    const experience = await this.findOwn(ownerId, id);
    await this.prisma.excitingExperience.update({
      where: { id: experience.id },
      data: { status },
    });
    return true;
  }

  /** Deletes one of the lessor's own experiences with its images. */
  async remove(ownerId: string, id: string): Promise<true> {
    const experience = await this.findOwn(ownerId, id);
    const images = await this.prisma.image.findMany({
      where: { imageableType: EXPERIENCE_MORPH_TYPE, imageableId: id },
    });
    await this.prisma.$transaction([
      this.prisma.image.deleteMany({
        where: { imageableType: EXPERIENCE_MORPH_TYPE, imageableId: id },
      }),
      this.prisma.excitingExperience.delete({ where: { id } }),
    ]);
    const paths = [
      experience.mainImage,
      ...images.map((image) => image.url),
    ].filter((path): path is string => Boolean(path));
    await Promise.all(paths.map((path) => this.storage.delete(path)));
    return true;
  }

  private async insert(
    tx: Prisma.TransactionClient,
    ownerId: string,
    input: ExperienceInput,
    mainImage: string | undefined,
    imagePaths: string[],
  ) {
    const experience = await tx.excitingExperience.create({
      data: {
        ...toData(input.columns),
        userId: ownerId,
        mainImage: mainImage ?? null,
      } as Prisma.ExcitingExperienceUncheckedCreateInput,
    });
    const experienceId = experience.id;

    // Like the old repositories, a link to an unknown id stops that list.
    for (const languageId of input.languageIds) {
      if (!(await tx.language.count({ where: { id: languageId } }))) break;
      await tx.languageExperiencesPivot.create({
        data: { excitingExperienceId: experienceId, languageId },
      });
    }
    for (const id of input.exceptionIds) {
      if (!(await tx.experiencesException.count({ where: { id } }))) break;
      await tx.experiencesExceptionPivot.create({
        data: {
          excitingExperienceId: experienceId,
          experiencesExceptionId: id,
        },
      });
    }
    for (const feature of input.features) {
      await tx.experiencesFeaturePivot.create({
        data: {
          excitingExperienceId: experienceId,
          experiencesFeatureId: feature.id,
          title: feature.title,
        },
      });
    }
    for (const child of input.categoryChildren) {
      if (!(await tx.categoryChild.count({ where: { id: child.id } }))) break;
      await tx.categoryChildPivot.create({
        data: {
          excitingExperienceId: experienceId,
          categoryChildId: child.id,
          count: child.count,
        },
      });
    }
    if (input.location) {
      await tx.experienceLocation.create({
        data: {
          excitingExperienceId: experienceId,
          lng: text(input.location.lng) ?? null,
          lat: text(input.location.lat) ?? null,
          building: text(input.location.building) ?? null,
          city: text(input.location.city) ?? null,
          street: text(input.location.street) ?? null,
          zipCode: text(input.location.zip_code) ?? null,
          neighborhood: text(input.location.neighborhood) ?? null,
        },
      });
    }
    await tx.image.createMany({
      data: imagePaths.map((url) => ({
        url,
        imageableId: experienceId,
        imageableType: EXPERIENCE_MORPH_TYPE,
      })),
    });
    return experience;
  }

  private async find(id: string): Promise<ExcitingExperience> {
    const experience = isId(id)
      ? await this.prisma.excitingExperience.findUnique({ where: { id } })
      : null;
    if (!experience) {
      throw notFoundData();
    }
    return experience;
  }

  private async findOwn(ownerId: string, id: string) {
    const experience = await this.find(id);
    if (experience.userId !== ownerId) {
      throw notFoundData();
    }
    return experience;
  }
}

function toData(columns: Columns) {
  return {
    title: text(columns.title),
    link: text(columns.link),
    description: text(columns.description),
    special: flag(columns.special),
    period: int(columns.period),
    maxNumPerson: int(columns.max_num_person),
    closed: flag(columns.closed),
    discount: flag(columns.discount),
    priceDiscount: int(columns.price_discount),
    experiencesCategoryId: text(columns.experiences_category_id),
    packagePrice: text(columns.package_price) as ExperiencePackagePrice,
    // The old model did not fill this column; its database default was the first value.
    reservationType: (text(columns.reservation_type) ??
      'auto') as ReservationMode,
    cancelDescription: text(columns.cancel_description),
    infantPrice: text(columns.infant_price),
    childPrice: text(columns.child_price),
    mainPrice: text(columns.main_price),
    status: flag(columns.status),
  };
}
