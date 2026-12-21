import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  UseInterceptors,
} from '@nestjs/common';
import { AdminAuth } from '../../auth/guards/auth.decorators';
import { ProblemOnErrorInterceptor } from '../../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import {
  AddSitePageItemDto,
  ReorderSitePageItemsDto,
  UpdateSitePageDto,
  UpdateSitePageItemDto,
} from './site-page.dto';
import { SitePagesService } from './site-pages.service';

/**
 * The terms, privacy policy and contact pages (`key` = terms | privacy | contact; anything else
 * is 404). New routes; the old `settings/page/*` routes are untouched. Every write answers the
 * whole page (`data` = the same shape as the public read).
 */
@Controller()
@UseInterceptors(ProblemOnErrorInterceptor)
export class SitePagesController {
  constructor(private readonly service: SitePagesService) {}

  /** Public read, for the website. */
  @Get('settings/site-page/:key')
  @ResponseMessage('Data displayed successfully')
  show(@Param('key') key: string) {
    return this.service.show(key);
  }

  @Get('admin/settings/site-page/:key')
  @AdminAuth()
  @ResponseMessage('Data displayed successfully')
  adminShow(@Param('key') key: string) {
    return this.service.show(key);
  }

  @Put('admin/settings/site-page/:key')
  @AdminAuth()
  @ResponseMessage('Update data successfully')
  update(@Param('key') key: string, @Body() dto: UpdateSitePageDto) {
    return this.service.update(key, dto);
  }

  @Post('admin/settings/site-page/:key/items')
  @HttpCode(200)
  @AdminAuth()
  @ResponseMessage('Data created successfully')
  addItem(@Param('key') key: string, @Body() dto: AddSitePageItemDto) {
    return this.service.addItem(key, dto);
  }

  // Before `items/:id`, so "reorder" is not read as an id.
  @Put('admin/settings/site-page/:key/items/reorder')
  @AdminAuth()
  @ResponseMessage('Update data successfully')
  reorder(@Param('key') key: string, @Body() dto: ReorderSitePageItemsDto) {
    return this.service.reorder(key, dto);
  }

  @Put('admin/settings/site-page/:key/items/:id')
  @AdminAuth()
  @ResponseMessage('Update data successfully')
  updateItem(
    @Param('key') key: string,
    @Param('id') id: string,
    @Body() dto: UpdateSitePageItemDto,
  ) {
    return this.service.updateItem(key, id, dto);
  }

  @Delete('admin/settings/site-page/:key/items/:id')
  @AdminAuth()
  @ResponseMessage('Data deleted successfully')
  removeItem(@Param('key') key: string, @Param('id') id: string) {
    return this.service.removeItem(key, id);
  }
}
