import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { BusinessAuth } from '../auth/guards/auth.decorators';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { ProblemOnErrorInterceptor } from '../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { Page } from '../common/pagination/page-request.decorator';
import type { PageRequest } from '../common/pagination/paginate';
import type { User } from '../generated/prisma/client';
import { DictionariesService } from './dictionaries.service';
import { UpdateExperienceStatusDto } from './experience.dto';
import { type FieldFile, readExperienceInput } from './experience-input';
import { ExperiencesService } from './experiences.service';

/**
 * Lessor routes of exciting experiences. Not ported (dead in the old code):
 * `POST addCommentToExcitingExperience` (the method never existed, always 500) and
 * `GET configData` (shadowed by `GET {id}`, so it only ever answered 404).
 */
@Controller('business')
@BusinessAuth()
@UseInterceptors(ProblemOnErrorInterceptor)
export class ExperiencesController {
  constructor(
    private readonly experiences: ExperiencesService,
    private readonly dictionaries: DictionariesService,
  ) {}

  @Post('excitingExperience/add')
  @ResponseMessage('Data created successfully')
  @UseInterceptors(
    AnyFilesInterceptor({ limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  add(
    @CurrentUser() owner: User,
    @Body() body: Record<string, unknown>,
    @UploadedFiles() files: FieldFile[] = [],
  ) {
    return this.experiences.create(owner.id, readExperienceInput(body, files));
  }

  @Delete('excitingExperience/:id')
  @ResponseMessage('ok')
  remove(@CurrentUser() owner: User, @Param('id') id: string) {
    return this.experiences.remove(owner.id, id);
  }

  @Get('excitingExperience/:id')
  @ResponseMessage('Data displayed successfully')
  show(@Param('id') id: string) {
    return this.experiences.show(id);
  }

  @Get('excitingExperience')
  @ResponseMessage('Data displayed successfully')
  list(
    @Page() page: PageRequest,
    @Query('with_paginate') withPaginate?: string,
  ) {
    return this.experiences.list(page, withPaginate);
  }

  @Put('excitingExperience/updateStatus/:id')
  @ResponseMessage('ok')
  updateStatus(
    @CurrentUser() owner: User,
    @Param('id') id: string,
    @Body() dto: UpdateExperienceStatusDto,
  ) {
    return this.experiences.setStatus(owner.id, id, dto.status);
  }

  @Get('getCategoryWithChild')
  @ResponseMessage('Data displayed successfully')
  categoriesWithChildren() {
    return this.dictionaries.categoriesWithChildren();
  }
}
