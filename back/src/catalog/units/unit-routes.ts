import {
  Body,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Put,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import type { AuthContext } from '../../auth/accounts';
import { CurrentAuth } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { callerOf, ANY_FILES, filesNamed } from '../common/uploads';
import { MSG, orNotFound, orNotFoundIfEmpty } from '../common/http';
import { References } from '../common/references.service';
import { UnitAccess } from '../common/unit-access.service';
import type { UploadedFile } from '../../infra/storage/storage.types';
import { PrismaService } from '../../prisma/prisma.service';
import { UnitManagementService } from './unit-management.service';
import { assertUnitChange } from './unit-rules';
import { UnitReadService } from './unit-read.service';
import {
  UpdateExceptionsDto,
  UpdateFeaturesDto,
  UpdateMainItemsDto,
  UpdateServicesDto,
  UpdateStatusDto,
  UpdateTypeMainInfoDto,
  UpdateUnitCategoryDto,
  UpdateUnitDto,
} from './unit.dto';

type Multipart = (UploadedFile & { fieldname: string })[];

const asList = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

/**
 * The unit routes business users and admins share (`business/unit/*` and `admin/unit/*`).
 * The two controllers extend this class and add their own routes and guard.
 */
export abstract class UnitRoutes {
  @Inject(UnitManagementService)
  protected readonly management: UnitManagementService;
  @Inject(UnitReadService) protected readonly reads: UnitReadService;
  @Inject(UnitAccess) protected readonly access: UnitAccess;
  @Inject(References) protected readonly references: References;
  @Inject(PrismaService) protected readonly prisma: PrismaService;

  @Delete(':id')
  @ResponseMessage(MSG.deleted)
  async remove(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return orNotFound(await this.management.remove(id, callerOf(auth)));
  }

  @Get('show/:id')
  @ResponseMessage(MSG.displayed)
  async show(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    await this.reads.assertShowable(id, callerOf(auth));
    return this.reads.show(id, null, false);
  }

  @Put('update/:id')
  @ResponseMessage(MSG.updated)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUnitDto,
    @CurrentAuth() auth: AuthContext,
  ) {
    const caller = callerOf(auth);
    await this.access.require(id, caller);
    await this.references.require([
      ['type_hosting_id', 'type_hostings', dto.type_hosting_id],
    ]);
    await assertUnitChange(this.prisma, id, dto);
    return orNotFound(await this.management.updateData(id, dto, caller));
  }

  @Put('updateCategory/:id')
  @ResponseMessage(MSG.updated)
  async updateCategory(
    @Param('id') id: string,
    @Body() dto: UpdateUnitCategoryDto,
    @CurrentAuth() auth: AuthContext,
  ) {
    await this.access.require(id, callerOf(auth));
    await this.references.require([
      ['unit_category_id', 'unit_categories', dto.unit_category_id],
    ]);
    return orNotFound(
      await this.management.updateCategory(id, dto.unit_category_id),
    );
  }

  @Put('updateTypewithMainInfo/:id')
  @ResponseMessage(MSG.updated)
  async updateTypeWithMainInfo(
    @Param('id') id: string,
    @Body() dto: UpdateTypeMainInfoDto,
    @CurrentAuth() auth: AuthContext,
  ) {
    await this.access.require(id, callerOf(auth));
    await this.references.require([
      ['unit_type_id', 'unit_types', dto.unit_type_id],
      ...asList(dto.mainInfo).map(
        (item, i): [string, 'unit_main_infos', unknown] => [
          `mainInfo.${i}.id`,
          'unit_main_infos',
          (item as { id?: unknown } | null)?.id,
        ],
      ),
    ]);
    return orNotFoundIfEmpty(
      await this.management.updateTypeWithMainInfo(id, dto),
    );
  }

  @Put('updateFeatures/:id')
  @ResponseMessage(MSG.updated)
  async updateFeatures(
    @Param('id') id: string,
    @Body() dto: UpdateFeaturesDto,
    @CurrentAuth() auth: AuthContext,
  ) {
    await this.access.require(id, callerOf(auth));
    await this.references.require(
      asList(dto.features).map(
        (feature, i): [string, 'all_features', unknown] => [
          `features.${i}`,
          'all_features',
          feature,
        ],
      ),
    );
    return orNotFoundIfEmpty(
      await this.management.updateFeatures(id, dto.features),
    );
  }

  @Put('updateExceptions/:id')
  @ResponseMessage(MSG.updated)
  async updateExceptions(
    @Param('id') id: string,
    @Body() dto: UpdateExceptionsDto,
    @CurrentAuth() auth: AuthContext,
  ) {
    await this.access.require(id, callerOf(auth));
    await this.references.require(
      asList(dto.exceptions).map((rule, i): [string, 'exceptions', unknown] => [
        `exceptions.${i}`,
        'exceptions',
        rule,
      ]),
    );
    return orNotFoundIfEmpty(
      await this.management.updateExceptions(id, dto.exceptions),
    );
  }

  /** No request class in the old code; ownership is checked here anyway. */
  @Put('updateServices/:id')
  @ResponseMessage(MSG.updated)
  async updateServices(
    @Param('id') id: string,
    @Body() dto: UpdateServicesDto,
    @CurrentAuth() auth: AuthContext,
  ) {
    await this.access.require(id, callerOf(auth));
    return orNotFound(await this.management.updateServices(id, dto.services));
  }

  @Put('updateMainItems/:id')
  @ResponseMessage(MSG.updated)
  async updateMainItems(
    @Param('id') id: string,
    @Body() dto: UpdateMainItemsDto,
    @CurrentAuth() auth: AuthContext,
  ) {
    await this.access.require(id, callerOf(auth));
    await this.references.require(
      asList(dto.main_items).map(
        (item, i): [string, 'unit_main_descriptions', unknown] => [
          `main_items.${i}`,
          'unit_main_descriptions',
          item,
        ],
      ),
    );
    return orNotFoundIfEmpty(
      await this.management.updateMainItems(id, dto.mainItems),
    );
  }

  /** Multipart: `main-image`, `newImages[]`, `new_video` and the text fields `deleted_images`, `deleted_video`. */
  @Put('updateImages/:id')
  @ResponseMessage(MSG.updated)
  @UseInterceptors(ANY_FILES)
  async updateImages(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @UploadedFiles() files: Multipart | undefined,
    @CurrentAuth() auth: AuthContext,
  ) {
    await this.access.require(id, callerOf(auth));
    return orNotFound(
      await this.management.updateImages(id, body, {
        mainImage: filesNamed(files, 'main-image')[0],
        newImages: filesNamed(files, 'newImages'),
        newVideo: filesNamed(files, 'new_video')[0],
      }),
    );
  }

  @Put('updateStatus/:id')
  @HttpCode(200)
  @ResponseMessage(MSG.updated)
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentAuth() auth: AuthContext,
  ) {
    const caller = callerOf(auth);
    await this.access.require(id, caller);
    return orNotFound(
      (await this.management.updateStatus(id, dto.status, caller)) || null,
    );
  }
}
