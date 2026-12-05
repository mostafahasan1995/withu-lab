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
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import { WarehouseDto, WarehouseUpdateDto } from '../lookups/lookup.dto';
import { WarehouseInsightsService } from './warehouse-insights.service';
import { WarehousesService } from './warehouses.service';

const DONE = 'The operation was successful.';

@Controller('business/ERP/Inventory')
@BusinessAuth()
export class WarehousesController {
  constructor(
    private readonly service: WarehousesService,
    private readonly insights: WarehouseInsightsService,
  ) {}

  // Literal text without the final dot, as in the old API.
  @Get('wareHouse/config')
  @ResponseMessage('The operation was successful')
  config(@CurrentUser() user: User) {
    return this.insights.configProducts(user.id);
  }

  @Get('wareHouse')
  @ResponseMessage(DONE)
  list(
    @CurrentUser() user: User,
    @Page() page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.service.list(user.id, page, search || undefined);
  }

  @Post('wareHouse')
  @HttpCode(200)
  @ResponseMessage(DONE)
  create(@CurrentUser() user: User, @Body() dto: WarehouseDto) {
    return this.service.create(user.id, dto);
  }

  @Put('wareHouse/:id')
  @ResponseMessage(DONE)
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: WarehouseUpdateDto,
  ) {
    return this.service.update(user.id, id, dto);
  }

  @Get('wareHouse/:id')
  @ResponseMessage(DONE)
  show(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.show(user.id, id);
  }

  /**
   * Invoices with products of this warehouse (paginated): `type=sales` (default, sales
   * e-invoices) or `type=purchases` (purchase invoices).
   */
  @Get('wareHouse/:id/invoices')
  @ResponseMessage(DONE)
  invoices(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Page() page: PageRequest,
    @Query('type') type?: string,
  ) {
    return this.service.invoices(
      user.id,
      id,
      page,
      type === 'purchases' ? 'purchases' : 'sales',
    );
  }

  @Delete('wareHouse/:id')
  @ResponseMessage(DONE)
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.remove(user.id, id);
  }

  @Get('getStatistics')
  @ResponseMessage('The operation was successful')
  statistics(@CurrentUser() user: User) {
    return this.insights.statistics(user.id);
  }
}
