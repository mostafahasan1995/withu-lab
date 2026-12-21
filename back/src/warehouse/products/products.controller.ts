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
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import type { UploadedFile as Upload } from '../../infra/storage/storage.types';
import { ProductDto, ProductUpdateDto } from './product.dto';
import { ProductsService } from './products.service';

const IMAGE = FileInterceptor('image');

// `GET product/details` of the old API was shadowed by `GET product/{id}` and never ran: not ported.
@Controller('business/ERP/Inventory/product')
@BusinessAuth()
export class ProductsController {
  constructor(private readonly service: ProductsService) {}

  @Get()
  @ResponseMessage('ok')
  list(
    @CurrentUser() user: User,
    @Page(0) page: PageRequest,
    @Query('type') type?: string,
    @Query('search') search?: string,
  ) {
    return this.service.list(user.id, page, type || undefined, search);
  }

  @Post()
  @ResponseMessage('Data created successfully')
  @UseInterceptors(IMAGE)
  create(
    @CurrentUser() user: User,
    @Body() dto: ProductDto,
    @UploadedFile() image?: Upload,
  ) {
    return this.service.create(user.id, dto, image);
  }

  @Get(':id')
  @ResponseMessage('ok')
  show(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.show(user.id, id);
  }

  @Put(':id')
  @ResponseMessage('common.ok')
  @UseInterceptors(IMAGE)
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: ProductUpdateDto,
    @UploadedFile() image?: Upload,
  ) {
    return this.service.update(user.id, id, dto, image);
  }

  @Delete(':id')
  @ResponseMessage('common.ok')
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.remove(user.id, id);
  }
}
