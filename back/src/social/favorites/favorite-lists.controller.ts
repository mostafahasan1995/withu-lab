import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { OrdinaryAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ProblemOnErrorInterceptor } from '../../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { UseValidationStyle } from '../../common/validation/validation-style.decorator';
import type { UserOrdinary } from '../../generated/prisma/client';
import {
  CreateFavoriteListDto,
  FavoriteListNameDto,
  FavoriteListUnitDto,
  FavoriteNoteDto,
} from './favorite-lists.dto';
import { FavoriteListsService } from './favorite-lists.service';

/**
 * The tenant's favourite lists, their notes and the recently viewed units (new routes for the
 * web, design A08). Tenant token only; another tenant's list answers 404 "not found data".
 * Field errors are 422 `{ success, message, errors }`, translated by `lang`.
 */
@Controller('ordinaries')
@OrdinaryAuth()
@UseInterceptors(ProblemOnErrorInterceptor)
export class FavoriteListsController {
  constructor(private readonly service: FavoriteListsService) {}

  /** `unit_id` (optional): each list also says whether it holds that unit (`has_unit`). */
  @Get('favorite-lists')
  @ResponseMessage('Data displayed successfully')
  lists(
    @CurrentUser() tenant: UserOrdinary,
    @Query('unit_id') unitId?: string,
  ) {
    return this.service.lists(
      tenant.id,
      typeof unitId === 'string' ? unitId : undefined,
    );
  }

  @Post('favorite-lists')
  @UseValidationStyle('laravel')
  @ResponseMessage('Data created successfully')
  create(
    @CurrentUser() tenant: UserOrdinary,
    @Body() dto: CreateFavoriteListDto,
  ) {
    return this.service.create(tenant.id, dto);
  }

  @Get('favorite-lists/:id')
  @ResponseMessage('Data displayed successfully')
  show(@CurrentUser() tenant: UserOrdinary, @Param('id') id: string) {
    return this.service.show(tenant.id, id);
  }

  @Put('favorite-lists/:id')
  @UseValidationStyle('laravel')
  @ResponseMessage('Update data successfully')
  rename(
    @CurrentUser() tenant: UserOrdinary,
    @Param('id') id: string,
    @Body() dto: FavoriteListNameDto,
  ) {
    return this.service.rename(tenant.id, id, dto);
  }

  @Delete('favorite-lists/:id')
  @ResponseMessage('Data deleted successfully')
  remove(@CurrentUser() tenant: UserOrdinary, @Param('id') id: string) {
    return this.service.remove(tenant.id, id);
  }

  @Post('favorite-lists/:id/units')
  @UseValidationStyle('laravel')
  @ResponseMessage('Data created successfully')
  addUnit(
    @CurrentUser() tenant: UserOrdinary,
    @Param('id') id: string,
    @Body() dto: FavoriteListUnitDto,
  ) {
    return this.service.addUnit(tenant.id, id, dto.unit_id);
  }

  @Put('favorite-lists/:id/units/:unitId')
  @UseValidationStyle('laravel')
  @ResponseMessage('Update data successfully')
  setNote(
    @CurrentUser() tenant: UserOrdinary,
    @Param('id') id: string,
    @Param('unitId') unitId: string,
    @Body() dto: FavoriteNoteDto,
  ) {
    return this.service.setNote(tenant.id, id, unitId, dto);
  }

  @Delete('favorite-lists/:id/units/:unitId')
  @ResponseMessage('Data deleted successfully')
  removeUnit(
    @CurrentUser() tenant: UserOrdinary,
    @Param('id') id: string,
    @Param('unitId') unitId: string,
  ) {
    return this.service.removeUnit(tenant.id, id, unitId);
  }

  /** Ids of every unit in the tenant's lists (the filled hearts of the stay cards). */
  @Get('favorite-units')
  @ResponseMessage('Data displayed successfully')
  savedUnits(@CurrentUser() tenant: UserOrdinary) {
    return this.service.savedUnitIds(tenant.id);
  }

  /** The web's stay page was shown: the unit becomes the newest view (the newest 20 are kept). */
  @Post('recent-views')
  @UseValidationStyle('laravel')
  @ResponseMessage('Data created successfully')
  recordView(
    @CurrentUser() tenant: UserOrdinary,
    @Body() dto: FavoriteListUnitDto,
  ) {
    return this.service.recordView(tenant.id, dto.unit_id);
  }

  /** The last units the tenant opened, newest first, up to 20. */
  @Get('recent-views')
  @ResponseMessage('Data displayed successfully')
  recentViews(@CurrentUser() tenant: UserOrdinary) {
    return this.service.recentViews(tenant.id);
  }
}
