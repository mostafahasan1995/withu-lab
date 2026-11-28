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
import { FileInterceptor } from '@nestjs/platform-express';
import { AdminAuth } from '../auth/guards/auth.decorators';
import { ProblemOnErrorInterceptor } from '../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { Page } from '../common/pagination/page-request.decorator';
import type { PageRequest } from '../common/pagination/paginate';
import { UseValidationStyle } from '../common/validation/validation-style.decorator';
import type { UploadedFile as Upload } from '../infra/storage/storage.types';
import { AddNameDto, UpdateNameDto } from './dictionary.dto';
import { DictionariesService } from './dictionaries.service';

const IMAGE_FIELD = FileInterceptor('image', {
  limits: { fileSize: 10 * 1024 * 1024 },
});

/** Admin dictionaries of exciting experiences. Every add/update uses the 422 validation style. */
@Controller('admin/ExcitingExperiencesSection')
@AdminAuth()
@UseInterceptors(ProblemOnErrorInterceptor)
export class DictionariesController {
  constructor(private readonly dictionaries: DictionariesService) {}

  // Categories

  @Get('Category/index')
  @ResponseMessage('Data displayed successfully')
  categories() {
    return this.dictionaries.categories.all();
  }

  @Post('Category/add')
  @UseValidationStyle('laravel')
  @ResponseMessage('Data created successfully')
  @UseInterceptors(IMAGE_FIELD)
  addCategory(@Body() dto: AddNameDto, @UploadedFile() image?: Upload) {
    return this.dictionaries.addCategory(dto.name, image);
  }

  @Post('Category/update/:id')
  @HttpCode(200)
  @UseValidationStyle('laravel')
  @ResponseMessage('Update data successfully')
  @UseInterceptors(IMAGE_FIELD)
  updateCategory(
    @Param('id') id: string,
    @Body() dto: UpdateNameDto,
    @UploadedFile() image?: Upload,
  ) {
    return this.dictionaries.updateCategory(id, dto.name, image);
  }

  @Delete('Category/delete/:id')
  @ResponseMessage('Data deleted successfully')
  removeCategory(@Param('id') id: string) {
    return this.dictionaries.categories.remove(id);
  }

  // Features

  @Get('Feature/index')
  @ResponseMessage('Data displayed successfully')
  features() {
    return this.dictionaries.features.all();
  }

  @Post('Feature/add')
  @UseValidationStyle('laravel')
  @ResponseMessage('Data created successfully')
  addFeature(@Body() dto: AddNameDto) {
    return this.dictionaries.features.add(dto.name);
  }

  @Post('Feature/update/:id')
  @HttpCode(200)
  @UseValidationStyle('laravel')
  @ResponseMessage('Update data successfully')
  updateFeature(@Param('id') id: string, @Body() dto: UpdateNameDto) {
    return this.dictionaries.features.update(id, dto.name);
  }

  @Delete('Feature/delete/:id')
  @ResponseMessage('Data deleted successfully')
  removeFeature(@Param('id') id: string) {
    return this.dictionaries.features.remove(id);
  }

  // Guide languages

  @Get('Language/index')
  @ResponseMessage('Data displayed successfully')
  languages(@Page() page: PageRequest, @Query('search') search?: string) {
    return this.dictionaries.languages.paged(page, search || undefined);
  }

  @Post('Language/add')
  @UseValidationStyle('laravel')
  @ResponseMessage('Data created successfully')
  addLanguage(@Body() dto: AddNameDto) {
    return this.dictionaries.languages.add(dto.name);
  }

  @Post('Language/update/:id')
  @HttpCode(200)
  @UseValidationStyle('laravel')
  @ResponseMessage('Update data successfully')
  updateLanguage(@Param('id') id: string, @Body() dto: UpdateNameDto) {
    return this.dictionaries.languages.update(id, dto.name);
  }

  @Delete('Language/delete/:id')
  @ResponseMessage('Data deleted successfully')
  removeLanguage(@Param('id') id: string) {
    return this.dictionaries.languages.remove(id);
  }

  // Exceptions

  @Get('Exception/index')
  @ResponseMessage('Data displayed successfully')
  exceptions() {
    return this.dictionaries.exceptions.all();
  }

  @Post('Exception/add')
  @UseValidationStyle('laravel')
  @ResponseMessage('Data created successfully')
  addException(@Body() dto: AddNameDto) {
    return this.dictionaries.exceptions.add(dto.name);
  }

  @Post('Exception/update/:id')
  @HttpCode(200)
  @UseValidationStyle('laravel')
  @ResponseMessage('Update data successfully')
  updateException(@Param('id') id: string, @Body() dto: UpdateNameDto) {
    return this.dictionaries.exceptions.update(id, dto.name);
  }

  @Delete('Exception/delete/:id')
  @ResponseMessage('Data deleted successfully')
  removeException(@Param('id') id: string) {
    return this.dictionaries.exceptions.remove(id);
  }
}
