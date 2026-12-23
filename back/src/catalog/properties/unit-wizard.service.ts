import { Injectable } from '@nestjs/common';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { RentType, ReservationMode } from '../../generated/prisma/client';
import type { Prisma } from '../../generated/prisma/client';
import { notOwned } from '../../hr/hr-support';
import type { UploadedFile } from '../../infra/storage/storage.types';
import { PrismaService } from '../../prisma/prisma.service';
import { CatalogTranslation } from '../common/catalog-translation';
import type { Caller } from '../common/caller';
import { customFailure, problem, ruleKeyFailure } from '../common/failures';
import { MEDIA_FOLDERS, MediaService } from '../common/media.service';
import { UNIT_MORPH_TYPE } from '../common/morph';
import { ExistsRule, References } from '../common/references.service';
import { UnitAccess } from '../common/unit-access.service';
import { UnitPresenter } from '../common/unit.presenter';
import { isOne, toText } from '../common/values';
import { AddWizardDto, UpdateWizardDto } from '../units/unit.dto';
import { DEFAULT_RATING_DETAILS, toUnitData } from '../units/unit-data';
import {
  assertCompleteTimes,
  assertLetters,
  assertUnitChange,
  assertUnitNumberFree,
  locationTexts,
} from '../units/unit-rules';
import {
  LastWeekPriceInput,
  LongPriceInput,
  MainInfoInput,
  NewServiceInput,
  UnitParts,
} from '../units/unit-parts.service';
import { toLocationData } from './location-data';

export interface WizardFiles {
  mainImage?: UploadedFile;
  images: UploadedFile[];
}

const list = <T>(value: unknown): T[] =>
  Array.isArray(value) ? (value as T[]) : [];
const isSet = (value: unknown) => value !== undefined && value !== null;
const asText = (value: unknown): string | null =>
  value === undefined || value === null ? null : toText(value);

/** `POST business/property/add`: step by step creation of a property and its unit in one transaction. */
@Injectable()
export class UnitWizardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: UnitPresenter,
    private readonly parts: UnitParts,
    private readonly references: References,
    private readonly access: UnitAccess,
    private readonly media: MediaService,
    private readonly translation: CatalogTranslation,
  ) {}

  async add(dto: AddWizardDto, files: WizardFiles, ownerId: string) {
    await this.validate(dto, files, ownerId);

    const uploaded: string[] = [];
    try {
      const mainImage = files.mainImage
        ? await this.media.save(files.mainImage, MEDIA_FOLDERS.unit)
        : null;
      if (mainImage) {
        uploaded.push(mainImage);
      }
      const imagePaths: string[] = [];
      for (const image of files.images) {
        const path = await this.media.save(image, MEDIA_FOLDERS.unit);
        uploaded.push(path);
        imagePaths.push(path);
      }
      const created = await this.prisma.$transaction((db) =>
        this.create(db, dto, ownerId, mainImage, imagePaths),
      );
      await this.queueTranslations(created);
      return {
        ...(created.property && {
          property: await this.presenter.property(created.property),
        }),
        ...(created.unitId && { unit_id: created.unitId }),
      };
    } catch (error) {
      await Promise.all(uploaded.map((path) => this.media.delete(path)));
      throw error;
    }
  }

  private async create(
    db: Prisma.TransactionClient,
    dto: AddWizardDto,
    ownerId: string,
    mainImage: string | null,
    imagePaths: string[],
  ) {
    let propertyId = dto.property_id;
    let property: Awaited<ReturnType<typeof db.property.create>> | null = null;
    let locationId: string | null = null;

    if (
      dto.descriptionProperty !== undefined ||
      dto.nameProperty !== undefined
    ) {
      property = await db.property.create({
        data: {
          description: asText(dto.descriptionProperty),
          name: asText(dto.nameProperty),
          userId: ownerId,
          isComplete: isOne(dto.is_complete_property),
        },
      });
      propertyId = property.id;
      if (dto.location !== undefined) {
        const location = await db.propertyLocation.create({
          data: { ...toLocationData(dto.location), propertyId: property.id },
        });
        locationId = location.id;
      }
    }

    let unitId: string | null = null;
    if (isSet(dto.nameUnit) || isSet(dto.descriptionUnit)) {
      if (!propertyId) {
        throw problem();
      }
      const unit = await db.unit.create({
        data: {
          ...(toUnitData(dto) as Prisma.UnitUncheckedCreateInput),
          propertyId,
          reservationType:
            ReservationMode[
              dto.reservation_type as keyof typeof ReservationMode
            ] ?? ReservationMode.auto,
          description: asText(dto.descriptionUnit),
          title: asText(dto.nameUnit),
          isComplete: isOne(dto.is_complete_unit),
          numStep: dto.num_step,
          mainImage,
          ratingDetails: DEFAULT_RATING_DETAILS,
        },
      });
      unitId = unit.id;
    }

    const needUnit = (): string => {
      if (!unitId) {
        throw problem();
      }
      return unitId;
    };

    if (isSet(dto.features)) {
      await this.parts.addFeatures(db, needUnit(), list(dto.features));
    }
    for (const url of imagePaths) {
      await db.image.create({
        data: { url, imageableType: UNIT_MORPH_TYPE, imageableId: needUnit() },
      });
    }
    if (isSet(dto.mainInfo)) {
      if (!dto.unit_type_id) {
        throw problem();
      }
      await this.parts.addMainInfos(
        db,
        needUnit(),
        dto.unit_type_id,
        list<MainInfoInput>(dto.mainInfo),
      );
    }
    if (isSet(dto.main_items)) {
      await this.parts.addMainItems(db, needUnit(), list(dto.main_items));
    }
    if (dto.price !== undefined && dto.type !== undefined) {
      await this.parts.upsertPrice(
        db,
        needUnit(),
        dto.price,
        RentType[dto.type as keyof typeof RentType],
        dto.hour_price,
      );
    }
    if (dto.last_week_price !== undefined) {
      await this.parts.upsertLastWeekPrices(
        db,
        needUnit(),
        list<LastWeekPriceInput>(dto.last_week_price),
      );
    }
    if (dto.services !== undefined) {
      await this.parts.addNewServices(
        db,
        ownerId,
        needUnit(),
        list<NewServiceInput>(dto.services),
      );
    }
    if (dto.selected_services !== undefined) {
      await this.parts.addSelectedServices(
        db,
        needUnit(),
        list<string>(dto.selected_services),
      );
    }
    if (dto.long_time_prices !== undefined) {
      await this.parts.upsertLongPrices(
        db,
        needUnit(),
        list<LongPriceInput>(dto.long_time_prices),
      );
    }
    if (dto.exception !== undefined) {
      await this.parts.addExceptions(db, needUnit(), list(dto.exception));
    }
    return { property, unitId, locationId };
  }

  /** Old observers: unit, property and location texts are translated after they are saved. */
  private async queueTranslations(created: {
    property: { id: string } | null;
    unitId: string | null;
    locationId: string | null;
  }): Promise<void> {
    if (created.property) {
      await this.translation.propertyChanged(created.property.id);
    }
    if (created.locationId) {
      await this.translation.locationChanged(created.locationId);
    }
    if (created.unitId) {
      await this.translation.unitChanged(created.unitId);
    }
  }

  /** The database rules of `updatePropertyAndUnitRequest`, and ownership of the unit for business callers. */
  async assertUpdateRules(dto: UpdateWizardDto, caller: Caller): Promise<void> {
    const mainInfo = list<{ id?: unknown }>(dto.mainInfo);
    await this.references.require([
      ['unit_type_id', 'unit_types', dto.unit_type_id],
      ['unit_category_id', 'unit_categories', dto.unit_category_id],
      ['type_hosting_id', 'type_hostings', dto.type_hosting_id],
      ['entry_method_id', 'entry_methods', dto.entry_method_id],
      ['property_id', 'properties', dto.property_id],
      ['unit_id', 'units', dto.unit_id],
      ...list(dto.features).map((id, i): ExistsRule => [
        `features.${i}`,
        'all_features',
        id,
      ]),
      ...mainInfo.map((item, i): ExistsRule => [
        `mainInfo.${i}.id`,
        'unit_main_infos',
        item?.id,
      ]),
      ...list(dto.mainItems).map((id, i): ExistsRule => [
        `mainItems.${i}`,
        'unit_main_descriptions',
        id,
      ]),
      ...list<{ id?: unknown }>(dto.long_time_prices).map(
        (item, i): ExistsRule => [
          `long_time_prices.${i}.id`,
          'long_prices',
          item?.id,
        ],
      ),
    ]);
    if (!dto.unit_type_id && mainInfo.some((item) => isSet(item?.id))) {
      throw ruleKeyFailure(
        'unit_type_id',
        'required_with',
        'The unit type id field is required when mainInfo.*.id is present.',
        { values: 'mainInfo.*.id' },
      );
    }
    if (caller.kind === 'business') {
      await this.assertOwnProperty(dto.property_id, caller.userId);
    }
    assertLetters([
      ['nameProperty', dto.nameProperty],
      ...locationTexts(dto.location),
    ]);
    if (dto.unit_id) {
      await this.access.require(dto.unit_id, caller, 'unit_id');
      await assertUnitChange(this.prisma, dto.unit_id, dto);
    }
  }

  /** `exists` limited to the owner: their property, or a unit of one of their properties. */
  async owns(
    table: 'properties' | 'units',
    id: string,
    ownerId: string,
  ): Promise<boolean> {
    if (!isUuid(id)) {
      return false;
    }
    const count =
      table === 'properties'
        ? await this.prisma.property.count({ where: { id, userId: ownerId } })
        : await this.prisma.unit.count({
            where: { id, property: { userId: ownerId } },
          });
    return count > 0;
  }

  async isUnitComplete(unitId: string): Promise<boolean> {
    const unit = await this.prisma.unit.findUnique({
      where: { id: unitId },
      select: { isComplete: true },
    });
    return unit?.isComplete ?? false;
  }

  /** The database rules of `addUnitRequest` and its file rules. */
  private async validate(
    dto: AddWizardDto,
    files: WizardFiles,
    ownerId: string,
  ) {
    const rules: ExistsRule[] = [
      ['unit_type_id', 'unit_types', dto.unit_type_id],
      ['unit_category_id', 'unit_categories', dto.unit_category_id],
      ['type_hosting_id', 'type_hostings', dto.type_hosting_id],
      ['entry_method_id', 'entry_methods', dto.entry_method_id],
      ['property_id', 'properties', dto.property_id],
      ...list(dto.features).map((id, i): ExistsRule => [
        `features.${i}`,
        'all_features',
        id,
      ]),
      ...list<{ id?: unknown }>(dto.mainInfo).map((item, i): ExistsRule => [
        `mainInfo.${i}.id`,
        'unit_main_infos',
        item?.id,
      ]),
      ...list(dto.main_items).map((id, i): ExistsRule => [
        `main_items.${i}`,
        'unit_main_descriptions',
        id,
      ]),
      ...list<{ id?: unknown }>(dto.long_time_prices).map(
        (item, i): ExistsRule => [
          `long_time_prices.${i}.id`,
          'long_prices',
          item?.id,
        ],
      ),
    ];
    await this.references.require(rules);
    await this.assertOwnProperty(dto.property_id, ownerId);
    await this.assertOwnServices(dto, ownerId);
    await this.assertUniqueServiceNumbers(dto, ownerId);
    await this.assertNewUnitRules(dto);

    if (files.mainImage) {
      this.media.assertUnitImage(files.mainImage, 'main-image');
    }
    this.media.assertUnitImages(files.images, 'images');
  }

  /**
   * Names, city and street with a letter; for a new unit of an existing property a free unit
   * number; for a unit created complete its check-in and check-out times.
   */
  private async assertNewUnitRules(dto: AddWizardDto) {
    const newProperty =
      dto.descriptionProperty !== undefined || dto.nameProperty !== undefined;
    const newUnit = isSet(dto.nameUnit) || isSet(dto.descriptionUnit);
    assertLetters([
      ...(newProperty
        ? ([
            ['nameProperty', dto.nameProperty],
            ...locationTexts(dto.location),
          ] as [string, unknown][])
        : []),
      ...(newUnit ? ([['nameUnit', dto.nameUnit]] as [string, unknown][]) : []),
    ]);
    if (!newUnit) {
      return;
    }
    assertCompleteTimes(dto);
    if (!newProperty && typeof dto.property_id === 'string') {
      await assertUnitNumberFree(this.prisma, dto.property_id, dto.num_unit);
    }
  }

  /** `property_id`: a property of the caller (`UserOwnsModel`); its existence is checked before. */
  private async assertOwnProperty(propertyId: unknown, ownerId: string) {
    if (typeof propertyId !== 'string' || propertyId === '') {
      return;
    }
    const owned = await this.prisma.property.count({
      where: { id: propertyId, userId: ownerId },
    });
    if (owned === 0) {
      throw notOwned('property_id');
    }
  }

  /** `selected_services.*`: existing services of the caller (`UserOwnsModel`). */
  private async assertOwnServices(dto: AddWizardDto, ownerId: string) {
    const ids = list<unknown>(dto.selected_services);
    for (const [index, id] of ids.entries()) {
      const service =
        typeof id === 'string' && isUuid(id)
          ? await this.prisma.service.findUnique({ where: { id } })
          : null;
      if (!service) {
        throw ruleFailure(`selected_services.${index}`, 'exists');
      }
      if (service.userId !== ownerId) {
        throw customFailure(
          `selected_services.${index}`,
          'The selected record does not belong to the authenticated user.',
        );
      }
    }
  }

  /** `services.*.ide` is unique per owner. */
  private async assertUniqueServiceNumbers(dto: AddWizardDto, ownerId: string) {
    const services = list<NewServiceInput>(dto.services);
    const numbers = services.flatMap((service) =>
      Number.isInteger(Number(service.ide)) &&
      service.ide !== undefined &&
      service.ide !== null
        ? [Number(service.ide)]
        : [],
    );
    if (numbers.length === 0) {
      return;
    }
    const taken = new Set(
      (
        await this.prisma.service.findMany({
          where: { userId: ownerId, ide: { in: numbers } },
          select: { ide: true },
        })
      ).map((row) => row.ide),
    );
    services.forEach((service, index) => {
      if (taken.has(Number(service.ide))) {
        throw customFailure(
          `services.${index}.ide`,
          'The service number already exists',
        );
      }
    });
  }
}
