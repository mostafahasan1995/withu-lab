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
import { UseValidationStyle } from '../../common/validation/validation-style.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { UploadedFile as Upload } from '../../infra/storage/storage.types';
import { notFound } from '../common/failures';
import { filterText, IMAGE_UPLOAD, MSG, orNotFound } from '../common/http';
import { References } from '../common/references.service';
import {
  MainInfoForTypeDto,
  SortDto,
  TypeAddDto,
  TypeUpdateDto,
} from './lookup.dto';
import { TypeService } from './type.service';

@Controller('admin/PropertySection')
@AdminAuth()
export class TypesController {
  constructor(
    private readonly types: TypeService,
    private readonly references: References,
  ) {}

  @Get('Type')
  @ResponseMessage(MSG.displayed)
  index(@Page() page: PageRequest, @Query('search') search?: string) {
    return this.types.list(page, filterText(search));
  }

  @Post('Type/add')
  @ResponseMessage(MSG.created)
  @UseInterceptors(IMAGE_UPLOAD)
  add(@Body() dto: TypeAddDto, @UploadedFile() image?: Upload) {
    return this.types.add(dto, image);
  }

  @Post('Type/update/:id')
  @HttpCode(200)
  @ResponseMessage(MSG.updated)
  @UseInterceptors(IMAGE_UPLOAD)
  async update(
    @Param('id') id: string,
    @Body() dto: TypeUpdateDto,
    @UploadedFile() image?: Upload,
  ) {
    return orNotFound(await this.types.update(id, dto, image));
  }

  @Delete('Type/:id')
  @ResponseMessage(MSG.deleted)
  remove(@Param('id') id: string) {
    return this.types.remove(id);
  }

  @Get('Type/getTypeUnitwithMainInfo/:id')
  @ResponseMessage(MSG.displayed)
  async withMainInfos(@Param('id') id: string) {
    return orNotFound(await this.types.withMainInfos(id));
  }

  @Post('Type/updateSort')
  @HttpCode(200)
  @ResponseMessage(MSG.updated)
  async updateSort(@Body() dto: SortDto) {
    await this.types.updateSort(dto.ids, dto.sort_number);
    return [];
  }

  @Get('MainInfoForType/index/:id')
  @ResponseMessage(MSG.displayed)
  async mainInfosOf(@Param('id') id: string) {
    return orNotFound(await this.types.mainInfosOf(id));
  }

  /** An unknown type answers 201 with `data: null`, like the old route. */
  @Post('MainInfoForType/add')
  @UseValidationStyle('laravel')
  @ResponseMessage(MSG.created)
  async allowMainInfos(@Body() dto: MainInfoForTypeDto) {
    await this.references.require(
      dto.mainInfo.map((item, index): [string, 'unit_main_infos', unknown] => [
        `mainInfo.${index}.id`,
        'unit_main_infos',
        item.id,
      ]),
    );
    return this.types.allowMainInfos(
      dto.id,
      dto.mainInfo.map((item) => item.id),
    );
  }

  @Delete('MainInfoForType/:mainInfoId/:typeId')
  @ResponseMessage(MSG.deleted)
  async disallowMainInfo(
    @Param('mainInfoId') mainInfoId: string,
    @Param('typeId') typeId: string,
  ) {
    const removed = await this.types.disallowMainInfo(mainInfoId, typeId);
    if (!removed) {
      throw notFound();
    }
    return removed;
  }
}
