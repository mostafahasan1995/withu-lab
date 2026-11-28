import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AdminAuth } from '../../auth/guards/auth.decorators';
import { ProblemOnErrorInterceptor } from '../../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { UploadedFile as Upload } from '../../infra/storage/storage.types';
import { AddBannerDto, UpdateBannerDto } from './banner.dto';
import { BannersService } from './banners.service';

const IMAGE_FIELD = FileInterceptor('image', {
  limits: { fileSize: 10 * 1024 * 1024 },
});

@Controller()
@UseInterceptors(ProblemOnErrorInterceptor)
export class BannersController {
  constructor(private readonly service: BannersService) {}

  @Get('Banner/active')
  @ResponseMessage('Data displayed successfully')
  active() {
    return this.service.active();
  }

  @Get('admin/Banner/index')
  @AdminAuth()
  @ResponseMessage('Data displayed successfully')
  list(@Page() page: PageRequest, @Query('search') search?: string) {
    return this.service.list(page, search || undefined);
  }

  @Post('admin/Banner/add')
  @AdminAuth()
  @ResponseMessage('Data created successfully')
  @UseInterceptors(IMAGE_FIELD)
  add(@Body() dto: AddBannerDto, @UploadedFile() image?: Upload) {
    return this.service.add(dto, image);
  }

  @Put('admin/Banner/update/:idBanner')
  @AdminAuth()
  @ResponseMessage('Update data successfully')
  @UseInterceptors(IMAGE_FIELD)
  update(
    @Param('idBanner') id: string,
    @Body() dto: UpdateBannerDto,
    @UploadedFile() image?: Upload,
  ) {
    return this.service.update(id, dto, image);
  }

  @Delete('admin/Banner/delete/:idBanner')
  @AdminAuth()
  @ResponseMessage('Data deleted successfully')
  remove(@Param('idBanner') id: string) {
    return this.service.remove(id);
  }
}
