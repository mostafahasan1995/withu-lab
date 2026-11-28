import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { AdminAuth, BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { UseValidationStyle } from '../../common/validation/validation-style.decorator';
import type { Admin, User } from '../../generated/prisma/client';
import type { UploadedFile as Upload } from '../../infra/storage/storage.types';
import { filterText, IMAGE_UPLOAD, MSG, orNotFound } from '../common/http';
import { FeatureService } from './feature.service';
import { FeatureAddDto, FeatureUpdateDto } from './lookup.dto';

@Controller('admin/PropertySection/Feature')
@AdminAuth()
export class FeaturesController {
  constructor(private readonly features: FeatureService) {}

  @Get('index')
  @ResponseMessage(MSG.displayed)
  index(@Query('search') search?: string, @Query('type') type?: string) {
    return this.features.list(filterText(search), filterText(type));
  }

  @Post('add')
  @ResponseMessage(MSG.created)
  @UseInterceptors(IMAGE_UPLOAD)
  add(@Body() dto: FeatureAddDto, @UploadedFile() image?: Upload) {
    return this.features.add(dto, image);
  }

  @Post('update/:id')
  @HttpCode(200)
  @UseValidationStyle('laravel')
  @ResponseMessage(MSG.updated)
  @UseInterceptors(IMAGE_UPLOAD)
  async update(
    @Param('id') id: string,
    @Body() dto: FeatureUpdateDto,
    @UploadedFile() image?: Upload,
  ) {
    return orNotFound(await this.features.update(id, dto, image));
  }

  @Delete('delete/:id')
  @ResponseMessage(MSG.deleted)
  async remove(@Param('id') id: string) {
    return orNotFound(await this.features.remove(id));
  }
}

/** Lookups of the add-property wizard, for the owner (business) and for admins. */
@Controller()
export class WizardLookupsController {
  constructor(private readonly features: FeatureService) {}

  @Get('business/allFeatures')
  @BusinessAuth()
  @ResponseMessage(MSG.displayed)
  forBusiness(@CurrentUser() user: User) {
    return this.features.wizardLookups(user.id);
  }

  @Get('admin/allFeatures')
  @AdminAuth()
  @ResponseMessage(MSG.displayed)
  forAdmin(@CurrentUser() admin: Admin) {
    return this.features.wizardLookups(admin.id);
  }
}
