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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { UploadedFile as UploadedFileData } from '../storage/storage.types';
import { Authenticated } from '../http/authenticated.decorator';
import { CitiesService } from './cities.service';
import { CityDto } from './city.dto';

type Upload = UploadedFileData;

const IMAGE_FIELD = FileInterceptor('image', {
  limits: { fileSize: 10 * 1024 * 1024 },
});

@Controller()
export class CitiesController {
  constructor(private readonly service: CitiesService) {}

  @Get('public/cities')
  @ResponseMessage('ok')
  listPublic(@Page() page: PageRequest, @Query('search') search?: string) {
    return this.service.list(page, search);
  }

  @Get('public/cities/:id')
  @ResponseMessage('common.ok')
  showPublic(@Param('id') id: string) {
    return this.service.find(id);
  }

  @Get('admin/cities')
  @Authenticated('admin')
  @ResponseMessage('ok')
  list(@Page() page: PageRequest, @Query('search') search?: string) {
    return this.service.list(page, search);
  }

  @Get('admin/cities/:id')
  @Authenticated('admin')
  @ResponseMessage('common.ok')
  show(@Param('id') id: string) {
    return this.service.find(id);
  }

  @Delete('admin/cities/:id')
  @Authenticated('admin')
  @ResponseMessage('common.ok')
  async remove(@Param('id') id: string): Promise<null> {
    await this.service.remove(id);
    return null;
  }

  @Post('admin/cities')
  @HttpCode(200)
  @Authenticated('admin')
  @ResponseMessage('common.ok')
  @UseInterceptors(IMAGE_FIELD)
  create(@Body() dto: CityDto, @UploadedFile() image?: Upload) {
    return this.service.create(dto, image);
  }

  @Put('admin/cities/:id')
  @Authenticated('admin')
  @ResponseMessage('common.ok')
  @UseInterceptors(IMAGE_FIELD)
  update(
    @Param('id') id: string,
    @Body() dto: CityDto,
    @UploadedFile() image?: Upload,
  ) {
    return this.service.update(id, dto, image);
  }
}
