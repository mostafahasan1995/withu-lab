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
import type { UploadedFile as Upload } from '../../infra/storage/storage.types';
import { filterText, IMAGE_UPLOAD, MSG, orNotFound } from '../common/http';
import { CategoryService } from './category.service';
import { CategoryAddDto, CategoryUpdateDto, SortDto } from './lookup.dto';

@Controller('admin/PropertySection/Category')
@AdminAuth()
export class CategoriesController {
  constructor(private readonly categories: CategoryService) {}

  @Get()
  @ResponseMessage(MSG.displayed)
  index(@Query('search') search?: string) {
    return this.categories.list(filterText(search));
  }

  @Post('add')
  @ResponseMessage(MSG.created)
  @UseInterceptors(IMAGE_UPLOAD)
  add(@Body() dto: CategoryAddDto, @UploadedFile() image?: Upload) {
    return this.categories.add(dto, image);
  }

  @Post('update/:id')
  @HttpCode(200)
  @ResponseMessage(MSG.updated)
  @UseInterceptors(IMAGE_UPLOAD)
  async update(
    @Param('id') id: string,
    @Body() dto: CategoryUpdateDto,
    @UploadedFile() image?: Upload,
  ) {
    return orNotFound(await this.categories.update(id, dto, image));
  }

  /** `{status}` is read by the old request class (true skips the "has units" check). */
  @Delete(':id/:status')
  @ResponseMessage(MSG.deleted)
  remove(@Param('id') id: string, @Param('status') status: string) {
    return this.categories.remove(id, status);
  }

  @Post('updateSort')
  @HttpCode(200)
  @ResponseMessage(MSG.updated)
  async updateSort(@Body() dto: SortDto): Promise<null> {
    await this.categories.updateSort(dto.ids, dto.sort_number);
    return null;
  }
}
