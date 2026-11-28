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
import { AdminAuth } from '../../auth/guards/auth.decorators';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import { UseValidationStyle } from '../../common/validation/validation-style.decorator';
import type { UploadedFile as Upload } from '../../infra/storage/storage.types';
import { filterText, IMAGE_UPLOAD, MSG, orNotFound } from '../common/http';
import { MainDescriptionService } from './main-description.service';
import { MainInfoService } from './main-info.service';
import {
  MainDescriptionAddDto,
  MainDescriptionUpdateDto,
  MainInfoAddDto,
  MainInfoUpdateDto,
} from './lookup.dto';

@Controller('admin/PropertySection')
@AdminAuth()
export class MainInfoController {
  constructor(
    private readonly mainInfos: MainInfoService,
    private readonly mainDescriptions: MainDescriptionService,
  ) {}

  @Get('MainDescription/index')
  @ResponseMessage(MSG.displayed)
  listDescriptions() {
    return this.mainDescriptions.list();
  }

  @Post('MainDescription/add')
  @UseValidationStyle('laravel')
  @ResponseMessage(MSG.created)
  @UseInterceptors(IMAGE_UPLOAD)
  addDescription(
    @Body() dto: MainDescriptionAddDto,
    @UploadedFile() image?: Upload,
  ) {
    return this.mainDescriptions.add(dto, image);
  }

  @Post('MainDescription/update/:id')
  @HttpCode(200)
  @UseValidationStyle('laravel')
  @ResponseMessage(MSG.updated)
  @UseInterceptors(IMAGE_UPLOAD)
  async updateDescription(
    @Param('id') id: string,
    @Body() dto: MainDescriptionUpdateDto,
    @UploadedFile() image?: Upload,
  ) {
    return orNotFound(await this.mainDescriptions.update(id, dto, image));
  }

  @Delete('MainDescription/delete/:id')
  @ResponseMessage(MSG.deleted)
  async removeDescription(@Param('id') id: string) {
    return orNotFound(await this.mainDescriptions.remove(id));
  }

  @Get('MainInfo/index')
  @ResponseMessage(MSG.displayed)
  listInfos(@Page() page: PageRequest, @Query('search') search?: string) {
    return this.mainInfos.list(page, filterText(search));
  }

  @Post('MainInfo/add')
  @ResponseMessage(MSG.created)
  @UseInterceptors(IMAGE_UPLOAD)
  addInfo(@Body() dto: MainInfoAddDto, @UploadedFile() image?: Upload) {
    return this.mainInfos.add(dto, image);
  }

  @Post('MainInfo/update/:id')
  @HttpCode(200)
  @UseValidationStyle('laravel')
  @ResponseMessage(MSG.updated)
  async updateInfo(@Param('id') id: string, @Body() dto: MainInfoUpdateDto) {
    return orNotFound(await this.mainInfos.update(id, dto));
  }

  @Delete('MainInfo/delete/:id')
  @ResponseMessage(MSG.deleted)
  async removeInfo(@Param('id') id: string) {
    return orNotFound(await this.mainInfos.remove(id));
  }
}
