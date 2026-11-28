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
} from '@nestjs/common';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import { Authenticated } from '../http/authenticated.decorator';
import { ExchangeRateDto } from './exchange-rate.dto';
import { ExchangeRateQueryDto } from './exchange-rate-query.dto';
import { ExchangeRatesService } from './exchange-rates.service';

@Controller()
export class ExchangeRatesController {
  constructor(private readonly service: ExchangeRatesService) {}

  @Get('public/ExchangeRateService')
  @ResponseMessage('ok')
  listPublic(@Query() query: ExchangeRateQueryDto, @Page() page: PageRequest) {
    return this.service.list(query, page);
  }

  @Get('public/ExchangeRateService/:id')
  @ResponseMessage('common.ok')
  showPublic(@Param('id') id: string) {
    return this.service.find(id);
  }

  @Get('admin/ExchangeRateService')
  @Authenticated('admin')
  @ResponseMessage('ok')
  list(@Query() query: ExchangeRateQueryDto, @Page() page: PageRequest) {
    return this.service.list(query, page);
  }

  @Get('admin/ExchangeRateService/:id')
  @Authenticated('admin')
  @ResponseMessage('common.ok')
  show(@Param('id') id: string) {
    return this.service.find(id);
  }

  @Delete('admin/ExchangeRateService/:id')
  @Authenticated('admin')
  @ResponseMessage('common.ok')
  async remove(@Param('id') id: string): Promise<null> {
    await this.service.remove(id);
    return null;
  }

  @Post('admin/ExchangeRateService')
  @HttpCode(200)
  @Authenticated('admin')
  @ResponseMessage('common.ok')
  create(@Body() dto: ExchangeRateDto) {
    return this.service.create(dto);
  }

  @Put('admin/ExchangeRateService/:id')
  @Authenticated('admin')
  @ResponseMessage('common.ok')
  update(@Param('id') id: string, @Body() dto: ExchangeRateDto) {
    return this.service.update(id, dto);
  }
}
