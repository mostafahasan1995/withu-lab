import { Injectable } from '@nestjs/common';
import { toApiRow } from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import { FeatureType } from '../../generated/prisma/client';
import type { Prisma } from '../../generated/prisma/client';
import type { UploadedFile } from '../../infra/storage/storage.types';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CatalogTranslation,
  TRANSLATION_KEYS,
} from '../common/catalog-translation';
import { problem, ruleKeyFailure } from '../common/failures';
import { MEDIA_FOLDERS, MediaService } from '../common/media.service';
import {
  presentCategory,
  presentException,
  presentFeature,
  presentMainDescription,
  presentService,
  presentType,
  presentTypeHosting,
} from '../common/row-presenters';
import { withTranslatedNames } from '../common/translated-names';
import { UnitExtras } from '../units/unit-extras.service';
import { FeatureAddDto, FeatureUpdateDto } from './lookup.dto';

type Row = Record<string, unknown>;

const isFeatureType = (value: string): value is FeatureType =>
  (Object.values(FeatureType) as string[]).includes(value);

@Injectable()
export class FeatureService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly translation: CatalogTranslation,
    private readonly extras: UnitExtras,
  ) {}

  /** Filters `search` (name) and `type`; no pagination. */
  async list(search?: string, type?: string) {
    if (type && !isFeatureType(type)) {
      return [];
    }
    const where: Prisma.AllFeatureWhereInput = {
      ...(search && { name: { contains: search, mode: 'insensitive' } }),
      ...(type && { type: type as FeatureType }),
    };
    const rows = await this.prisma.allFeature.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(presentFeature);
  }

  /** `image` is required (any file); an invalid `type` fails in the database, like before. */
  async add(dto: FeatureAddDto, image?: UploadedFile) {
    if (!image) {
      throw ruleKeyFailure('image', 'required', 'The image field is required.');
    }
    if (!isFeatureType(dto.type)) {
      throw problem();
    }
    const path = await this.media.save(image, MEDIA_FOLDERS.feature);
    const row = await this.prisma.allFeature.create({
      data: {
        name: dto.name,
        description: dto.description,
        type: dto.type,
        imageUrl: path,
      },
    });
    await this.translation.lookupChanged('features');
    return presentFeature(row);
  }

  async update(id: string, dto: FeatureUpdateDto, image?: UploadedFile) {
    const current = await this.find(id);
    if (!current) {
      return null;
    }
    if (dto.type !== undefined && !isFeatureType(dto.type)) {
      throw problem();
    }
    if (image) {
      this.media.assertLookupImage(image);
      await this.media.delete(current.imageUrl);
    }
    const path = image
      ? await this.media.save(image, MEDIA_FOLDERS.feature)
      : undefined;
    const row = await this.prisma.allFeature.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        type: dto.type as FeatureType | undefined,
        imageUrl: path,
      },
    });
    await this.translation.lookupChanged('features');
    return presentFeature(row);
  }

  /** Units keep their (now empty) link rows, like the old `update(['all_feature_id' => null])`. */
  async remove(id: string) {
    const current = await this.find(id);
    if (!current) {
      return null;
    }
    await this.prisma.$transaction([
      this.prisma.allFeatureUnitPivot.updateMany({
        where: { allFeatureId: id },
        data: { allFeatureId: null },
      }),
      this.prisma.allFeature.delete({ where: { id } }),
    ]);
    await this.media.delete(current.imageUrl);
    await this.translation.lookupChanged('features');
    return presentFeature(current);
  }

  /** Lookups of the add-property wizard (`allFeatures`), for the owner `ownerId`. */
  async wizardLookups(ownerId: string) {
    const p = this.prisma;
    const featuresOf = async (type: FeatureType) =>
      (await p.allFeature.findMany({ where: { type } })).map(presentFeature);
    const [
      features,
      exceptional,
      safetyElement,
      unitTypes,
      exceptions,
      mainDescription,
      properties,
      categories,
      reservationTypes,
      longPrices,
      hostingTypes,
      entryMethods,
      services,
    ] = await Promise.all([
      featuresOf(FeatureType.feature),
      featuresOf(FeatureType.exceptional_feature),
      featuresOf(FeatureType.safety_element),
      p.unitType.findMany({
        include: {
          allowedMainInfos: {
            include: { unitMainInfo: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      }),
      p.exception.findMany(),
      p.unitMainDescription.findMany(),
      p.property.findMany({
        where: { userId: ownerId, isComplete: true, deletedAt: null },
        select: { id: true, name: true },
      }),
      p.unitCategory.findMany({ orderBy: { sortNumber: 'asc' } }),
      p.reservationType.findMany(),
      p.longPrice.findMany({
        select: {
          id: true,
          name: true,
          description: true,
          type: true,
          longPrice: true,
        },
      }),
      p.typeHosting.findMany(),
      p.entryMethod.findMany({ orderBy: { createdAt: 'desc' } }),
      p.service.findMany({ where: { userId: ownerId } }),
    ]);
    // Names in the page's language, when the translation job (or the seed) has them.
    const [tFeatures, tTypes, tCategories, tHostings, tEntryMethods, tRooms] =
      await Promise.all(
        [
          TRANSLATION_KEYS.features,
          TRANSLATION_KEYS.types,
          TRANSLATION_KEYS.categories,
          TRANSLATION_KEYS.hostings,
          TRANSLATION_KEYS.entryMethods,
          TRANSLATION_KEYS.mainInfos,
        ].map((key) => this.extras.translatedRows(key)),
      );
    const named = (rows: Row[], translated: Row[] | null) =>
      rows.map((row) => withTranslatedNames(row, translated));

    return {
      features: named(features, tFeatures),
      exceptional: named(exceptional, tFeatures),
      safety_element: named(safetyElement, tFeatures),
      unit_types: unitTypes.map(({ allowedMainInfos, ...type }) => ({
        ...withTranslatedNames(presentType(type), tTypes),
        main_infos: allowedMainInfos.map(({ unitMainInfo }) =>
          withTranslatedNames(
            {
              id: unitMainInfo.id,
              name: unitMainInfo.name,
              image: unitMainInfo.image,
            },
            tRooms,
          ),
        ),
      })),
      exceptions: exceptions.map(presentException),
      main_description: mainDescription.map(presentMainDescription),
      property: properties,
      category: named(categories.map(presentCategory), tCategories),
      reservation_type: reservationTypes.map((row) =>
        toApiRow(row, ['createdAt', 'updatedAt']),
      ),
      long_price: longPrices.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        type: row.type,
        long_price: Number(row.longPrice),
      })),
      hosting_type: named(hostingTypes.map(presentTypeHosting), tHostings),
      entryMethods: named(
        entryMethods.map((row) => toApiRow(row)),
        tEntryMethods,
      ),
      services: services.map(presentService),
    };
  }

  private find(id: string) {
    return isUuid(id)
      ? this.prisma.allFeature.findUnique({ where: { id } })
      : Promise.resolve(null);
  }
}
