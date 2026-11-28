import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import { Authenticated } from '../http/authenticated.decorator';
import { LanguageDto } from './language.dto';
import { LanguagesService } from './languages.service';

@Controller()
export class LanguagesController {
  constructor(private readonly service: LanguagesService) {}

  @Get('public/languages_translations')
  @ResponseMessage('ok')
  listPublic(@Page() page: PageRequest, @Query('search') search?: string) {
    return this.service.list(page, { search });
  }

  @Get('public/languages_translations/active')
  @ResponseMessage('common.ok')
  listActive(@Page() page: PageRequest) {
    return this.service.list(page, { activeOnly: true });
  }

  @Get('admin/languages_translations')
  @Authenticated('admin')
  @ResponseMessage('ok')
  list(@Page() page: PageRequest, @Query('search') search?: string) {
    return this.service.list(page, { search });
  }

  @Delete('admin/languages_translations/:id')
  @Authenticated('admin')
  @ResponseMessage('common.ok')
  async remove(@Param('id') id: string): Promise<null> {
    await this.service.remove(id);
    return null;
  }

  @Put('admin/languages_translations/:id')
  @Authenticated('admin')
  @ResponseMessage('common.ok')
  update(@Param('id') id: string, @Body() dto: LanguageDto) {
    return this.service.update(id, dto);
  }
}
