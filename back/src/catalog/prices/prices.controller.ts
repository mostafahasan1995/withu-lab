import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { AdminAuth, BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import { filterText, MSG, orNotFound } from '../common/http';
import { UpdateUnitPriceDto } from './price.dto';
import { PriceService } from './price.service';

/** Unit price routes both actors use (`PriceInterfaceSection/showUnitPrice|updateUnitPrice`). */
abstract class PriceRoutes {
  @Inject(PriceService) protected readonly prices: PriceService;

  @Get('showUnitPrice/:id')
  @ResponseMessage(MSG.displayed)
  async show(@Param('id') id: string) {
    return orNotFound(await this.prices.show(id));
  }

  @Post('updateUnitPrice/:id')
  @HttpCode(200)
  @ResponseMessage(MSG.updated)
  async update(@Param('id') id: string, @Body() dto: UpdateUnitPriceDto) {
    return orNotFound(await this.prices.update(id, dto));
  }
}

@Controller('business/PriceInterfaceSection')
@BusinessAuth()
export class BusinessPricesController extends PriceRoutes {
  @Get('displayAllUnitsWithPrice')
  @ResponseMessage(MSG.displayed)
  list(@Page() page: PageRequest, @CurrentUser() user: User) {
    return this.prices.ownerList(page, user.id);
  }
}

@Controller('admin/PriceInterfaceSection')
@AdminAuth()
export class AdminPricesController extends PriceRoutes {
  @Get('indexUnitPrices')
  @ResponseMessage(MSG.displayed)
  list(@Page() page: PageRequest, @Query('name') name?: string) {
    return this.prices.adminList(page, filterText(name));
  }
}
