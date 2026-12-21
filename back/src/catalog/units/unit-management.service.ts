import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import Decimal from 'decimal.js';
import { toApiRow } from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import {
  UnitAdminDecision,
  UnitReservationStatus,
  UnitStatus,
} from '../../generated/prisma/client';
import type { Prisma, Unit } from '../../generated/prisma/client';
import type { UploadedFile } from '../../infra/storage/storage.types';
import { NotificationsService } from '../../notifications/notifications.service';
import { PrismaService } from '../../prisma/prisma.service';
import type { Caller } from '../common/caller';
import { CatalogTranslation } from '../common/catalog-translation';
import { problem } from '../common/failures';
import { MEDIA_FOLDERS, MediaService } from '../common/media.service';
import { UNIT_MORPH_TYPE } from '../common/morph';
import { presentService } from '../common/row-presenters';
import { UnitPresenter } from '../common/unit.presenter';
import { trimDecimal, toText } from '../common/values';
import {
  AcceptUnitDto,
  SaveMediaDto,
  UpdateLongPriceDto,
  UpdateTimingDto,
} from './unit.dto';
import { completeFlag, toUnitData } from './unit-data';
import {
  Db,
  MainInfoInput,
  NewServiceInput,
  UnitParts,
} from './unit-parts.service';

/** What `updateTypewithMainInfo` reads; the wizard passes the same fields. */
export interface TypeMainInfoInput {
  unit_type_id?: string;
  mainInfo?: unknown;
  num_person_guest?: unknown;
}

const asArray = <T>(value: unknown): T[] =>
  Array.isArray(value) ? (value as T[]) : [];

/** Old `UnitService` writes: the per-part update routes and the media of a unit. */
@Injectable()
export class UnitManagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: UnitPresenter,
    private readonly parts: UnitParts,
    private readonly media: MediaService,
    private readonly translation: CatalogTranslation,
    private readonly notifications: NotificationsService,
  ) {}

  /** The unit with its owner, or null (soft-deleted units do not exist for Eloquent). */
  private find(unitId: string) {
    return isUuid(unitId)
      ? this.prisma.unit.findFirst({
          where: { id: unitId, deletedAt: null },
          include: { property: { select: { userId: true } } },
        })
      : Promise.resolve(null);
  }

  /** Writes unit columns and queues the translation (old `UnitObserver::updated`). */
  async applyUpdate(unit: Unit, body: object): Promise<Unit> {
    const row = await this.prisma.unit.update({
      where: { id: unit.id },
      data: {
        ...toUnitData(body),
        // A unit does not move to another property here.
        propertyId: undefined,
        isComplete: completeFlag(body, unit.isComplete),
      },
    });
    await this.translation.unitChanged(unit.id);
    return row;
  }

  /** Old `updateDataUnit`: owners update their own units, admins any. `null` when it is not allowed (404). */
  async updateData(unitId: string, body: object, caller: Caller) {
    const unit = await this.find(unitId);
    if (!unit) {
      throw problem();
    }
    if (caller.kind === 'business' && unit.property?.userId !== caller.userId) {
      return null;
    }
    return this.presenter.unit(await this.applyUpdate(unit, body));
  }

  async updateCategory(unitId: string, categoryId: string | undefined) {
    const unit = await this.find(unitId);
    if (!unit) {
      return null;
    }
    if (categoryId === undefined) {
      throw problem();
    }
    const row = await this.prisma.unit.update({
      where: { id: unitId },
      data: { unitCategoryId: categoryId },
    });
    await this.translation.unitChanged(unitId);
    return this.presenter.unit(row);
  }

  /**
   * `mainInfo` replaces the main infos of the unit (it needs `unit_type_id`), no `mainInfo` clears them.
   * The unit row itself changes only when `num_person_guest` is sent, like before.
   */
  async updateTypeWithMainInfo(unitId: string, dto: TypeMainInfoInput) {
    const unit = await this.find(unitId);
    if (!unit) {
      return null;
    }
    const response: Record<string, unknown> = {};
    if (dto.mainInfo !== undefined) {
      if (!dto.unit_type_id || !Array.isArray(dto.mainInfo)) {
        throw problem();
      }
      const typeId = dto.unit_type_id;
      response.mainInfo = await this.prisma.$transaction((db) =>
        this.parts.replaceMainInfos(
          db,
          unit.id,
          typeId,
          dto.mainInfo as MainInfoInput[],
        ),
      );
    } else {
      await this.parts.clearMainInfos(this.prisma, unitId);
    }
    if (dto.num_person_guest !== undefined) {
      response.unit = await this.presenter.unit(
        await this.applyUpdate(unit, dto),
      );
    }
    // The old `[]` counts as empty, so the route answers 404.
    return Object.keys(response).length === 0 ? [] : response;
  }

  /** Answers the new links, or null when `features` is not sent. */
  async updateFeatures(unitId: string, features: unknown) {
    const unit = await this.find(unitId);
    if (!unit) {
      await this.parts.clearFeatures(this.prisma, unitId);
      return null;
    }
    if (features === undefined) {
      return null;
    }
    return this.prisma.$transaction((db) =>
      this.parts.replaceFeatures(db, unit.id, asArray(features)),
    );
  }

  /** `exceptions` replaces the rules; without it they are cleared and the answer is null (404). */
  async updateExceptions(unitId: string, exceptions: unknown) {
    const unit = await this.find(unitId);
    if (!unit) {
      return null;
    }
    if (exceptions === undefined) {
      await this.parts.clearExceptions(this.prisma, unitId);
      return null;
    }
    return this.prisma.$transaction((db) =>
      this.parts.replaceExceptions(db, unit.id, asArray(exceptions)),
    );
  }

  /**
   * Replaces the additional services of the unit. The old route saved them but always
   * answered 404 (it returned null); this one answers with the unit's services.
   */
  async updateServices(unitId: string, services: unknown) {
    const unit = await this.find(unitId);
    if (!unit) {
      return null;
    }
    if (services !== undefined) {
      const ownerId = unit.property?.userId;
      if (!ownerId) {
        throw problem();
      }
      await this.prisma.$transaction((db) =>
        this.parts.replaceServices(
          db,
          ownerId,
          unit.id,
          asArray<NewServiceInput>(services),
        ),
      );
    }
    const links = await this.prisma.unitServicePivot.findMany({
      where: { unitId },
      include: { service: true },
      orderBy: { createdAt: 'asc' },
    });
    return links.flatMap((link) =>
      link.service ? [presentService(link.service)] : [],
    );
  }

  /** `mainItems` replaces the main descriptions; without it they are cleared and the unit is answered. */
  async updateMainItems(unitId: string, mainItems: unknown) {
    const unit = await this.find(unitId);
    if (!unit) {
      return null;
    }
    if (mainItems === undefined) {
      await this.parts.clearMainItems(this.prisma, unitId);
      return this.presenter.unit(
        await this.prisma.unit.findUniqueOrThrow({ where: { id: unit.id } }),
      );
    }
    return this.prisma.$transaction((db) =>
      this.parts.replaceMainItems(db, unit.id, asArray(mainItems)),
    );
  }

  /** Images of the unit: delete by id, replace the main image, add images, delete and replace the video. */
  async updateImages(
    unitId: string,
    body: Record<string, unknown>,
    files: {
      mainImage?: UploadedFile;
      newImages: UploadedFile[];
      newVideo?: UploadedFile;
    },
  ) {
    const unit = await this.find(unitId);
    if (!unit) {
      return null;
    }
    // Checked before anything is deleted or stored, so a bad file changes nothing.
    if (files.mainImage) {
      this.media.assertUnitImage(files.mainImage, 'main-image');
    }
    this.media.assertUnitImages(files.newImages, 'newImages');
    if (body.deleted_images !== undefined) {
      await this.deleteImages(unitId, asArray<string>(body.deleted_images));
    }
    if (files.mainImage) {
      await this.media.delete(unit.mainImage);
      const path = await this.media.save(files.mainImage, MEDIA_FOLDERS.unit);
      await this.prisma.unit.update({
        where: { id: unitId },
        data: { mainImage: path },
      });
    }
    await this.addImages(unitId, files.newImages);
    if (typeof body.deleted_video === 'string') {
      await this.media.delete(body.deleted_video);
    }
    if (files.newVideo) {
      const path = await this.media.save(
        files.newVideo,
        MEDIA_FOLDERS.unitVideos,
      );
      await this.prisma.image.updateMany({
        where: { imageableType: UNIT_MORPH_TYPE, imageableId: unitId },
        data: { video: path },
      });
    }
    const row = await this.prisma.unit.findUniqueOrThrow({
      where: { id: unitId },
    });
    return this.presenter.unit(row);
  }

  /** Deletes unit images by id (scoped to the unit) and their files. */
  private async deleteImages(unitId: string, ids: string[]): Promise<void> {
    const images = await this.prisma.image.findMany({
      where: {
        id: { in: ids.filter(isUuid) },
        imageableType: UNIT_MORPH_TYPE,
        imageableId: unitId,
      },
    });
    await this.prisma.image.deleteMany({
      where: { id: { in: images.map((image) => image.id) } },
    });
    await Promise.all(images.map((image) => this.media.delete(image.url)));
  }

  async addImages(
    unitId: string,
    files: UploadedFile[],
    db: Db = this.prisma,
  ): Promise<void> {
    for (const file of files) {
      const url = await this.media.save(file, MEDIA_FOLDERS.unit);
      await db.image.create({
        data: { url, imageableType: UNIT_MORPH_TYPE, imageableId: unitId },
      });
    }
  }

  /** Old `storeVideoUnit`: stores paths of media uploaded earlier through `saveTempMedia`. */
  async attachMedia(unitId: string, dto: SaveMediaDto) {
    const unit = await this.find(unitId);
    if (!unit) {
      return null;
    }
    if (dto.video !== undefined) {
      const video = toText(dto.video);
      const existing = await this.prisma.image.findFirst({
        where: { imageableType: UNIT_MORPH_TYPE, imageableId: unitId },
        orderBy: { createdAt: 'asc' },
      });
      if (existing) {
        await this.prisma.image.update({
          where: { id: existing.id },
          data: { video },
        });
      } else {
        await this.prisma.image.create({
          data: { video, imageableType: UNIT_MORPH_TYPE, imageableId: unitId },
        });
      }
    }
    if (dto['main-image'] !== undefined) {
      await this.prisma.unit.update({
        where: { id: unitId },
        data: { mainImage: toText(dto['main-image']) },
      });
    }
    for (const path of asArray<string>(dto.images)) {
      await this.prisma.image.create({
        data: {
          url: String(path),
          imageableType: UNIT_MORPH_TYPE,
          imageableId: unitId,
        },
      });
    }
    return true;
  }

  /**
   * `true` when the unit exists (the old query returned the number of changed rows).
   * An owner can turn a unit on only after an admin accepted it (422); admins can always.
   */
  async updateStatus(
    unitId: string,
    status: string,
    caller: Caller,
  ): Promise<boolean> {
    if (!isUuid(unitId)) {
      return false;
    }
    const next = UnitStatus[status as keyof typeof UnitStatus];
    const needsAcceptance =
      caller.kind === 'business' && next === UnitStatus.active;
    // The acceptance is part of the update, so an admin's refusal at the same moment cannot slip through.
    const { count } = await this.prisma.unit.updateMany({
      where: {
        id: unitId,
        deletedAt: null,
        ...(needsAcceptance && { acceptByAdmin: UnitAdminDecision.accepted }),
      },
      data: { status: next },
    });
    if (count === 0 && needsAcceptance && (await this.find(unitId))) {
      throw new UnprocessableEntityException('catalog.unit_not_accepted');
    }
    return count > 0;
  }

  /** Only a unit that is available or in maintenance can change (else the old code answered 500). */
  async updateReservationStatus(unitId: string, status: string) {
    const unit = await this.find(unitId);
    if (!unit) {
      return null;
    }
    if (
      unit.reservationStatus !== UnitReservationStatus.available &&
      unit.reservationStatus !== UnitReservationStatus.maintenance
    ) {
      throw problem();
    }
    const row = await this.prisma.unit.update({
      where: { id: unitId },
      data: {
        reservationStatus:
          UnitReservationStatus[status as keyof typeof UnitReservationStatus],
      },
    });
    await this.translation.unitChanged(unitId);
    return this.presenter.unit(row);
  }

  async updateTiming(unitId: string, dto: UpdateTimingDto) {
    const unit = await this.find(unitId);
    if (!unit) {
      return null;
    }
    const row = await this.prisma.unit.update({
      where: { id: unitId },
      data: {
        availabilityWindow:
          dto.availability_window === undefined
            ? undefined
            : toText(dto.availability_window),
        lessTimeReservation: dto.less_time_reservation,
        moreTimeReservation: dto.more_time_reservation,
      },
    });
    return this.presenter.unit(row);
  }

  /**
   * Long-stay percentage of one unit: `price` adds it (when missing), `updated_price` changes it,
   * `deleted_price` removes it. The answer is the result of the last step that ran.
   */
  async updateLongPrice(unitId: string, dto: UpdateLongPriceDto) {
    const key = { unitId, longPriceId: dto.long_price_id };
    let result: unknown = null;
    if (dto.price !== undefined) {
      const existing = await this.prisma.longPriceUnitPivot.findFirst({
        where: key,
      });
      if (!existing) {
        const row = await this.prisma.longPriceUnitPivot.create({
          data: { ...key, price: new Decimal(dto.price) },
        });
        result = { ...toApiRow(row), price: trimDecimal(row.price) };
      }
    }
    if (dto.updated_price !== undefined) {
      const { count } = await this.prisma.longPriceUnitPivot.updateMany({
        where: key,
        data: { price: new Decimal(dto.updated_price) },
      });
      result = count;
    }
    if (dto.deleted_price !== undefined) {
      const { count } = await this.prisma.longPriceUnitPivot.deleteMany({
        where: key,
      });
      result = count;
    }
    return result;
  }

  /** Soft-deletes a unit with its images (old `Unit::deleting` hook). */
  async remove(unitId: string, caller: Caller): Promise<true | null> {
    const unit = await this.find(unitId);
    if (!unit) {
      return null;
    }
    if (caller.kind === 'business' && unit.property?.userId !== caller.userId) {
      return null;
    }
    await this.media.delete(unit.mainImage);
    await this.prisma.$transaction((db) => this.softDelete(db, [unitId]));
    return true;
  }

  /** Removes the image rows and files of the units, then soft-deletes them. */
  async softDelete(db: Db, unitIds: string[]): Promise<void> {
    const images = await db.image.findMany({
      where: { imageableType: UNIT_MORPH_TYPE, imageableId: { in: unitIds } },
    });
    await db.image.deleteMany({
      where: { id: { in: images.map((image) => image.id) } },
    });
    await db.unit.updateMany({
      where: { id: { in: unitIds } },
      data: { deletedAt: new Date() },
    });
    await Promise.all(images.map((image) => this.media.delete(image.url)));
  }

  /**
   * Admin decision on a waiting unit: sets the decision and the unit status, then tells the owner.
   * The old code read `message` without checking it, so a missing message was a 500.
   */
  async accept(unitId: string, dto: AcceptUnitDto) {
    if (dto.message === undefined) {
      throw problem();
    }
    const accepted = dto.status === 'accepted';
    const data: Prisma.UnitUncheckedUpdateInput = {
      acceptByAdmin:
        UnitAdminDecision[dto.status as keyof typeof UnitAdminDecision],
      messageOfAdmin: dto.message,
      status: accepted ? UnitStatus.active : UnitStatus.refuse,
    };
    await this.prisma.unit.updateMany({ where: { id: unitId }, data });
    const unit = await this.prisma.unit.findFirst({ where: { id: unitId } });
    if (!unit) {
      return null;
    }
    const owner = unit.propertyId
      ? await this.prisma.property.findUnique({
          where: { id: unit.propertyId },
          select: { userId: true },
        })
      : null;
    const ownerId = owner?.userId;
    if (ownerId) {
      await this.notifications.notify({
        actor: 'business',
        userId: ownerId,
        title: accepted ? 'وحدة مقبولة' : 'وحدة مرفوضة',
        body: `${accepted ? 'تم قبول الوحدة' : 'تم رفض الوحدة'}${unit.title ?? ''}`,
        targetId: unitId,
        type: 'Unit',
      });
    }
    return this.presenter.unit(unit);
  }
}
