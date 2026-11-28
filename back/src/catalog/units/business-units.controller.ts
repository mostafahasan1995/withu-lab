import {
  HttpCode,
  Body,
  Controller,
  Get,
  Inject,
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
import { businessCaller } from '../common/caller';
import { MSG, orNotFound } from '../common/http';
import { UnitSearchService } from '../search/unit-search.service';
import {
  SaveMediaDto,
  UpdateLongPriceDto,
  UpdateReservationStatusDto,
  UpdateTimingDto,
} from './unit.dto';
import { UnitRoutes } from './unit-routes';

/** `business/unit/*`: the owner's units. */
@Controller('business/unit')
@BusinessAuth()
export class BusinessUnitsController extends UnitRoutes {
  @Inject(UnitSearchService) private readonly search: UnitSearchService;

  @Get()
  @ResponseMessage(MSG.displayed)
  list(
    @Query() query: Record<string, unknown>,
    @Page() page: PageRequest,
    @CurrentUser() user: User,
  ) {
    return this.search.ownerList(query, page, user.id);
  }

  @Put('updateReservationStatus/:id')
  @ResponseMessage(MSG.updated)
  async updateReservationStatus(
    @Param('id') id: string,
    @Body() dto: UpdateReservationStatusDto,
    @CurrentUser() user: User,
  ) {
    await this.access.require(id, businessCaller(user.id));
    return orNotFound(
      await this.management.updateReservationStatus(id, dto.reservation_status),
    );
  }

  /** Marked unused in the old route file; kept. */
  @Get('Names')
  @ResponseMessage(MSG.displayed)
  names(@Page() page: PageRequest, @CurrentUser() user: User) {
    return this.reads.names(page, user.id);
  }

  @Get('configUnitsForOwner')
  @ResponseMessage(MSG.ok)
  configForOwner(@Page(0) page: PageRequest, @CurrentUser() user: User) {
    return this.reads.configForOwner(page, user.id);
  }

  /** Attaches paths of media uploaded earlier with `saveTempMedia`. */
  @Post('addMedia/:unit_id')
  @HttpCode(200)
  @ResponseMessage(MSG.ok)
  async addMedia(
    @Param('unit_id') unitId: string,
    @Body() dto: SaveMediaDto,
    @CurrentUser() user: User,
  ) {
    await this.access.require(unitId, businessCaller(user.id), 'unit_id');
    return orNotFound(await this.management.attachMedia(unitId, dto));
  }

  @Get('showUnitByIdWithExtraDetails/:unit_id')
  @ResponseMessage(MSG.displayed)
  async withExtraDetails(
    @Param('unit_id') unitId: string,
    @CurrentUser() user: User,
  ) {
    return orNotFound(await this.reads.withExtraDetails(unitId, user.id));
  }

  @Put('updateTimingData/:unit_id')
  @ResponseMessage(MSG.updated)
  async updateTiming(
    @Param('unit_id') unitId: string,
    @Body() dto: UpdateTimingDto,
    @CurrentUser() user: User,
  ) {
    await this.access.require(unitId, businessCaller(user.id), 'unit_id');
    return orNotFound(await this.management.updateTiming(unitId, dto));
  }

  /** Long-stay percentage of the unit: `data` is the result of the step that ran. */
  @Put('updateLongPriceUnit/:unit_id')
  @ResponseMessage(MSG.ok)
  async updateLongPrice(
    @Param('unit_id') unitId: string,
    @Body() dto: UpdateLongPriceDto,
    @CurrentUser() user: User,
  ) {
    await this.access.require(unitId, businessCaller(user.id), 'unit_id');
    await this.references.require([
      ['long_price_id', 'long_prices', dto.long_price_id],
    ]);
    return this.management.updateLongPrice(unitId, dto);
  }

  @Get('allLongPrices')
  @ResponseMessage(MSG.ok)
  allLongPrices(@Page(0) page: PageRequest) {
    return this.reads.allLongPrices(page);
  }
}
