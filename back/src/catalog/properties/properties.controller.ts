import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import type { AuthContext } from '../../auth/accounts';
import { AdminAuth, BusinessAuth } from '../../auth/guards/auth.decorators';
import {
  CurrentAuth,
  CurrentUser,
} from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import { ruleFailure } from '../../common/validation/rule-failure';
import type { UploadedFile } from '../../infra/storage/storage.types';
import type { User } from '../../generated/prisma/client';
import { ADMIN_CALLER, businessCaller } from '../common/caller';
import { customFailure, notFound } from '../common/failures';
import { filterText, MSG, orNotFound, orNotFoundIfEmpty } from '../common/http';
import { ANY_FILES, callerOf, filesNamed } from '../common/uploads';
import { AddWizardDto, UpdateWizardDto } from '../units/unit.dto';
import { PropertyUpdateDto } from './property.dto';
import { PropertyService } from './property.service';
import { UnitWizardService } from './unit-wizard.service';

type Multipart = (UploadedFile & { fieldname: string })[];

interface ListQuery {
  search?: string;
  name?: string;
  status?: string;
  created_at?: string;
}

const filters = (query: ListQuery) => ({
  search: filterText(query.search),
  name: filterText(query.name),
  status: filterText(query.status),
  created_at: filterText(query.created_at),
});

/** Public list of the properties of a business user (`property/{id?}`). */
@Controller('property')
export class PublicPropertiesController {
  constructor(private readonly properties: PropertyService) {}

  @Get()
  @ResponseMessage(MSG.ok)
  async ofNobody(@Page() page: PageRequest, @Query() query: ListQuery) {
    // Without an id the old route filtered by a null owner, which matches nothing.
    return this.properties.list(page, filters(query), '', true);
  }

  @Get(':id')
  @ResponseMessage(MSG.ok)
  ofUser(
    @Param('id') id: string,
    @Page() page: PageRequest,
    @Query() query: ListQuery,
  ) {
    return this.properties.list(page, filters(query), id, true);
  }
}

/** `business/property/*`: the owner's properties and the unit wizard. */
@Controller('business/property')
@BusinessAuth()
export class BusinessPropertiesController {
  constructor(
    private readonly properties: PropertyService,
    private readonly wizard: UnitWizardService,
  ) {}

  /** Wizard step 1: creates the property and its unit (multipart `main-image` and `images[]`). */
  @Post('add')
  @ResponseMessage(MSG.created)
  @UseInterceptors(ANY_FILES)
  add(
    @Body() dto: AddWizardDto,
    @UploadedFiles() files: Multipart | undefined,
    @CurrentUser() user: User,
  ) {
    return this.wizard.add(
      dto,
      {
        mainImage: filesNamed(files, 'main-image')[0],
        images: filesNamed(files, 'images'),
      },
      user.id,
    );
  }

  @Get()
  @ResponseMessage(MSG.ok)
  list(
    @Page() page: PageRequest,
    @Query() query: ListQuery,
    @CurrentUser() user: User,
  ) {
    return this.properties.list(page, filters(query), user.id);
  }

  @Delete(':id')
  @ResponseMessage(MSG.deleted)
  async remove(@Param('id') id: string, @CurrentUser() user: User) {
    return orNotFound(
      await this.properties.remove(id, businessCaller(user.id)),
    );
  }

  @Put('update/:id')
  @ResponseMessage(MSG.updated)
  async update(
    @Param('id') id: string,
    @Body() dto: PropertyUpdateDto,
    @CurrentUser() user: User,
  ) {
    return orNotFound(
      await this.properties.update(id, dto, businessCaller(user.id)),
    );
  }

  /** Wizard steps 2..n. */
  @Put('updatePropertyUnit')
  @ResponseMessage(MSG.created)
  async updatePropertyUnit(
    @Body() dto: UpdateWizardDto,
    @CurrentUser() user: User,
  ) {
    await this.wizard.assertUpdateRules(dto, businessCaller(user.id));
    return orNotFoundIfEmpty(
      await this.properties.updateWithUnit(dto, businessCaller(user.id)),
    );
  }

  @Get('show/:id')
  @ResponseMessage(MSG.displayed)
  async show(@Param('id') id: string, @CurrentUser() user: User) {
    return orNotFound(await this.properties.show(id, user.id));
  }

  @Get('getAllPropertyDataUnits')
  @ResponseMessage(MSG.ok)
  allWithUnits(@CurrentUser() user: User) {
    return this.properties.allWithUnits(user.id);
  }

  @Get('propertyWithAnCompletedUnits')
  @ResponseMessage(MSG.ok)
  withIncompleteUnits(@Page(0) page: PageRequest, @CurrentUser() user: User) {
    return this.properties.withIncompleteUnits(page, user.id);
  }

  /** Draft to continue in the wizard. The unit must exist and still be incomplete. */
  @Get(':property_id/:unit_id')
  @ResponseMessage(MSG.ok)
  async toComplete(
    @Param('property_id') propertyId: string,
    @Param('unit_id') unitId: string,
    @CurrentUser() user: User,
  ) {
    await this.assertDraft(propertyId, unitId, user.id);
    return orNotFound(
      await this.properties.toComplete(propertyId, unitId, user.id),
    );
  }

  /** Another owner's property or unit fails like an unknown one: nothing about its state. */
  private async assertDraft(
    propertyId: string,
    unitId: string,
    ownerId: string,
  ) {
    if (!(await this.wizard.owns('properties', propertyId, ownerId))) {
      throw ruleFailure('property_id', 'exists');
    }
    if (!(await this.wizard.owns('units', unitId, ownerId))) {
      throw ruleFailure('unit_id', 'exists');
    }
    if (await this.wizard.isUnitComplete(unitId)) {
      throw customFailure('unit_id', 'The selected unit is completed.');
    }
  }
}

/** `admin/property/*`. */
@Controller('admin/property')
@AdminAuth()
export class AdminPropertiesController {
  constructor(
    private readonly properties: PropertyService,
    private readonly wizard: UnitWizardService,
  ) {}

  @Get()
  @ResponseMessage(MSG.ok)
  list(@Page() page: PageRequest, @Query() query: ListQuery) {
    return this.properties.adminList(page, filters(query));
  }

  /** Properties and units of a business user; without a known user the old route answered 404. */
  @Get('getAllPropertyDataUnits')
  @ResponseMessage(MSG.ok)
  withoutUser(): never {
    throw notFound();
  }

  @Get('getAllPropertyDataUnits/:id')
  @ResponseMessage(MSG.ok)
  async allWithUnits(@Param('id') id: string) {
    if (!(await this.properties.businessUserExists(id))) {
      throw notFound();
    }
    return this.properties.allWithUnits(id);
  }

  @Delete(':id')
  @ResponseMessage(MSG.deleted)
  async remove(@Param('id') id: string) {
    return orNotFound(await this.properties.remove(id, ADMIN_CALLER));
  }

  @Put('update/:id')
  @ResponseMessage(MSG.updated)
  async update(@Param('id') id: string, @Body() dto: PropertyUpdateDto) {
    return orNotFound(await this.properties.update(id, dto, ADMIN_CALLER));
  }

  @Put('updatePropertyUnit')
  @HttpCode(200)
  @ResponseMessage(MSG.created)
  async updatePropertyUnit(
    @Body() dto: UpdateWizardDto,
    @CurrentAuth() auth: AuthContext,
  ) {
    await this.wizard.assertUpdateRules(dto, callerOf(auth));
    return orNotFoundIfEmpty(
      await this.properties.updateWithUnit(dto, callerOf(auth)),
    );
  }
}
