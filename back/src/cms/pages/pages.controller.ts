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
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import { AddPageDto, UpdatePageDto } from './page.dto';
import { PagesService } from './pages.service';

@Controller()
@UseInterceptors(ProblemOnErrorInterceptor)
export class PagesController {
  constructor(private readonly service: PagesService) {}

  @Get('settings/page/show/:id')
  @ResponseMessage('Data displayed successfully')
  show(@Param('id') id: string) {
    return this.service.show(id);
  }

  @Post('admin/settings/page')
  @HttpCode(200)
  @AdminAuth()
  @ResponseMessage('ok')
  add(@Body() dto: AddPageDto) {
    return this.service.add(dto);
  }

  @Put('admin/settings/page/:id')
  @AdminAuth()
  @ResponseMessage('ok')
  update(@Param('id') id: string, @Body() dto: UpdatePageDto) {
    return this.service.update(id, dto);
  }

  @Get('admin/settings/page')
  @AdminAuth()
  @ResponseMessage('ok')
  list(@Page(0) page: PageRequest) {
    return this.service.list(page);
  }

  @Delete('admin/settings/page/destroy/:id')
  @AdminAuth()
  @ResponseMessage('ok')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
