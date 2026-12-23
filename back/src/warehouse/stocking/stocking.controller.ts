import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import type { UploadedFile as Upload } from '../../infra/storage/storage.types';
import { StockingDto } from './stocking.dto';
import { StockingService } from './stocking.service';

@Controller('business/ERP/Inventory/stocking')
@BusinessAuth()
export class StockingController {
  constructor(private readonly service: StockingService) {}

  @Post()
  @ResponseMessage('Data created successfully')
  @UseInterceptors(FileInterceptor('file'))
  create(
    @CurrentUser() user: User,
    @Body() dto: StockingDto,
    @UploadedFile() file?: Upload,
  ) {
    return this.service.create(user.id, dto, file);
  }

  @Get()
  @ResponseMessage('ok')
  list(@CurrentUser() user: User, @Page(0) page: PageRequest) {
    return this.service.list(user.id, page);
  }

  @Get(':id')
  @ResponseMessage('ok')
  show(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.show(user.id, id);
  }

  @Patch(':id/approve')
  @ResponseMessage('Data updated successfully')
  approve(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.approve(user.id, id);
  }

  @Delete(':id')
  @ResponseMessage('ok')
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.remove(user.id, id);
  }
}
