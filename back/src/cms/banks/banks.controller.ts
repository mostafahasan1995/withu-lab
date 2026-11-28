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
import { AdminAuth, BusinessAuth } from '../../auth/guards/auth.decorators';
import { ProblemOnErrorInterceptor } from '../../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { UploadedFile as Upload } from '../../infra/storage/storage.types';
import { BankDto } from './bank.dto';
import { BanksService } from './banks.service';

const IMAGE_FIELD = FileInterceptor('image', {
  limits: { fileSize: 10 * 1024 * 1024 },
});

@Controller()
@UseInterceptors(ProblemOnErrorInterceptor)
export class BanksController {
  constructor(private readonly service: BanksService) {}

  @Get('business/bank')
  @BusinessAuth()
  @ResponseMessage('Data displayed successfully')
  listForBusiness(@Page() page: PageRequest, @Query('search') search?: string) {
    return this.service.list(page, search || undefined);
  }

  @Get('admin/bank')
  @AdminAuth()
  @ResponseMessage('Data displayed successfully')
  list(@Page() page: PageRequest, @Query('search') search?: string) {
    return this.service.list(page, search || undefined);
  }

  @Post('admin/bank')
  @AdminAuth()
  @ResponseMessage('Data created successfully')
  @UseInterceptors(IMAGE_FIELD)
  add(@Body() dto: BankDto, @UploadedFile() image?: Upload) {
    return this.service.add(dto, image);
  }

  @Put('admin/bank/:id')
  @AdminAuth()
  @ResponseMessage('Update data successfully')
  @UseInterceptors(IMAGE_FIELD)
  update(
    @Param('id') id: string,
    @Body() dto: BankDto,
    @UploadedFile() image?: Upload,
  ) {
    return this.service.update(id, dto, image);
  }

  @Delete('admin/bank/delete/:id')
  @AdminAuth()
  @ResponseMessage('Data deleted successfully')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
